"use server";

import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { z } from "zod";

import {
  getAvailableSlots,
  shopWeekday,
  type SlotBusyRange,
} from "@/lib/availability";
import {
  addCalendarDays,
  isCalendarDay,
  isClosedDay,
  noonOn,
  shopToday,
} from "@/lib/booking-days";
import { normalizeTrMobile } from "@/lib/phone";
import { getBookableShop, type PublicHours } from "@/lib/public-shop";
import { createClient } from "@/lib/supabase/server";

const GENERIC_ERROR = "Randevu alınamadı. Lütfen tekrar deneyin.";
const STALE_SLOT = "Bu saat artık uygun değil.";

export type OpenSlot = {
  startsAt: string;
  label: string;
};

export type OpenSlotsResult =
  | { ok: true; slots: OpenSlot[]; nextDate: string | null }
  | { ok: false; message: string };

export type BookResult =
  | { ok: true }
  | { ok: false; message: string; refreshSlots: boolean };

const slotsSchema = z.object({
  slug: z.string().trim().min(1),
  date: z.string().trim(),
  serviceId: z.uuid(),
});

const bookSchema = z.object({
  slug: z.string().trim().min(1),
  serviceId: z.uuid(),
  startsAt: z.string().trim().min(1),
  firstName: z.string().trim().min(1, "Ad gerekli.").max(80, "Ad çok uzun."),
  lastName: z
    .string()
    .trim()
    .min(1, "Soyad gerekli.")
    .max(80, "Soyad çok uzun."),
  phone: z.string().trim().min(1, "Telefon gerekli."),
  kvkk: z.boolean().refine((value) => value, {
    message: "Aydınlatma metnini onaylamanız gerekiyor.",
  }),
  website: z.string().optional(),
});

function failureMessage(code: string | undefined): {
  message: string;
  refreshSlots: boolean;
} {
  if (code === "SLOT_TAKEN") {
    return {
      message: "Bu saat az önce doldu, lütfen başka bir saat seçin.",
      refreshSlots: true,
    };
  }

  if (code === "DUPLICATE_PHONE") {
    return {
      message: "Bu numarayla o gün için zaten bir randevunuz var.",
      refreshSlots: false,
    };
  }

  if (
    code === "OUTSIDE_HOURS" ||
    code === "TOO_LATE" ||
    code === "OUT_OF_WINDOW"
  ) {
    return { message: STALE_SLOT, refreshSlots: true };
  }

  return { message: GENERIC_ERROR, refreshSlots: false };
}

function hoursForDay(
  day: string,
  timeZone: string,
  workingHours: PublicHours[],
): PublicHours | null {
  const weekday = shopWeekday(noonOn(day, timeZone), timeZone);
  return workingHours.find((hours) => hours.weekday === weekday) ?? null;
}

function dayBounds(day: string, timeZone: string): { from: string; to: string } {
  return {
    from: fromZonedTime(`${day}T00:00:00`, timeZone).toISOString(),
    to: fromZonedTime(
      `${addCalendarDays(day, 1)}T00:00:00`,
      timeZone,
    ).toISOString(),
  };
}

async function slotsForDay(
  slug: string,
  day: string,
  timeZone: string,
  workingHours: PublicHours[],
  durationMinutes: number,
  slotStepMinutes: number,
  minNoticeMinutes: number,
): Promise<OpenSlot[] | null> {
  const hours = hoursForDay(day, timeZone, workingHours);
  if (!hours || isClosedDay(day, timeZone, workingHours)) return [];

  const supabase = await createClient();
  const bounds = dayBounds(day, timeZone);
  const { data, error } = await supabase.rpc("get_busy_ranges", {
    p_slug: slug,
    p_from: bounds.from,
    p_to: bounds.to,
  });

  if (error) return null;

  const busyRanges = (data ?? []) as SlotBusyRange[];
  const slots = getAvailableSlots({
    date: noonOn(day, timeZone),
    timezone: timeZone,
    workingHours: hours,
    busyRanges,
    serviceDurationMinutes: durationMinutes,
    slotStepMinutes,
    minNoticeMinutes,
    now: new Date(),
  });

  return slots.map((slot) => ({
    startsAt: slot.toISOString(),
    label: formatInTimeZone(slot, timeZone, "HH:mm"),
  }));
}

export async function getOpenSlots(input: {
  slug: string;
  date: string;
  serviceId: string;
}): Promise<OpenSlotsResult> {
  const parsed = slotsSchema.safeParse(input);
  if (!parsed.success || !isCalendarDay(parsed.data.date)) {
    return { ok: false, message: GENERIC_ERROR };
  }

  const data = await getBookableShop(parsed.data.slug);
  if (!data) return { ok: false, message: GENERIC_ERROR };

  const service = data.services.find(
    (item) => item.id === parsed.data.serviceId,
  );
  if (!service) return { ok: false, message: GENERIC_ERROR };

  const today = shopToday(new Date(), data.shop.timezone);
  const lastDay = addCalendarDays(today, data.shop.booking_window_days - 1);
  if (parsed.data.date < today || parsed.data.date > lastDay) {
    return { ok: true, slots: [], nextDate: null };
  }

  const slots = await slotsForDay(
    data.shop.slug,
    parsed.data.date,
    data.shop.timezone,
    data.workingHours,
    service.duration_minutes,
    data.shop.slot_step_minutes,
    data.shop.min_notice_minutes,
  );

  if (!slots) return { ok: false, message: GENERIC_ERROR };
  if (slots.length > 0) return { ok: true, slots, nextDate: null };

  let cursor = addCalendarDays(parsed.data.date, 1);
  while (cursor <= lastDay) {
    if (!isClosedDay(cursor, data.shop.timezone, data.workingHours)) {
      const later = await slotsForDay(
        data.shop.slug,
        cursor,
        data.shop.timezone,
        data.workingHours,
        service.duration_minutes,
        data.shop.slot_step_minutes,
        data.shop.min_notice_minutes,
      );
      if (!later) return { ok: false, message: GENERIC_ERROR };
      if (later.length > 0) {
        return { ok: true, slots: [], nextDate: cursor };
      }
    }
    cursor = addCalendarDays(cursor, 1);
  }

  return { ok: true, slots: [], nextDate: null };
}

export async function bookAppointment(input: {
  slug: string;
  serviceId: string;
  startsAt: string;
  firstName: string;
  lastName: string;
  phone: string;
  kvkk: boolean;
  website?: string;
}): Promise<BookResult> {
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Bilgilerinizi kontrol edin.",
      refreshSlots: false,
    };
  }

  if (parsed.data.website?.trim()) {
    return { ok: true };
  }

  const phone = normalizeTrMobile(parsed.data.phone);
  if (!phone) {
    return {
      ok: false,
      message: "Geçerli bir cep telefonu girin.",
      refreshSlots: false,
    };
  }

  if (Number.isNaN(Date.parse(parsed.data.startsAt))) {
    return { ok: false, message: STALE_SLOT, refreshSlots: true };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("book_appointment", {
    p_slug: parsed.data.slug,
    p_service_id: parsed.data.serviceId,
    p_starts_at: parsed.data.startsAt,
    p_first_name: parsed.data.firstName,
    p_last_name: parsed.data.lastName,
    p_phone: phone,
  });

  if (error) {
    const code = error.message?.trim();
    return { ok: false, ...failureMessage(code) };
  }

  return { ok: true };
}
