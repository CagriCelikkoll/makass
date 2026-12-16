"use server";

import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAvailableSlots, shopWeekday } from "@/lib/availability";
import { addCalendarDays, isCalendarDay, shopToday } from "@/lib/booking-days";
import { normalizeTrMobile } from "@/lib/phone";
import {
  choosePanelShop,
  countBlockingAppointments,
  PANEL_SHOP_COOKIE,
  validateNewPassword,
  validateWorkingWeek,
  type WorkingDayInput,
} from "@/lib/panel";
import { requirePanelShop, requireShopOwner } from "@/lib/panel-auth";
import { isAppointmentEnded, isRetentionDays, startOfShopDay } from "@/lib/retention";
import { createClient } from "@/lib/supabase/server";

const GENERIC = "İşlem tamamlanamadı. Lütfen tekrar deneyin.";

function refreshPanel() {
  revalidatePath("/panel");
  revalidatePath("/panel/kapat");
  revalidatePath("/panel/ayarlar");
}

/** Randevu ve kapatma işleri: dükkânın her üyesi (owner veya staff). */
async function member() {
  const access = await requirePanelShop();
  if (!access.ok) return null;
  return access;
}

/** Ayarlar: yalnızca owner. Veritabanı da (RLS) aynı kuralı uygular. */
const ownerOnly = requireShopOwner;

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/giris");
}

export async function getManualSlots(date: string, serviceId: string) {
  const access = await member();
  if (!access || !isCalendarDay(date)) {
    return { ok: false as const, message: GENERIC };
  }

  const { data: service } = await access.supabase
    .from("services")
    .select("id, shop_id, duration_minutes, is_active")
    .eq("id", serviceId)
    .maybeSingle();

  if (!service || service.shop_id !== access.shop.id) {
    return { ok: false as const, message: GENERIC };
  }

  const timeZone = access.shop.timezone;
  const from = fromZonedTime(`${date}T00:00:00`, timeZone);
  const to = fromZonedTime(`${addCalendarDays(date, 1)}T00:00:00`, timeZone);
  const weekday = shopWeekday(fromZonedTime(`${date}T12:00:00`, timeZone), timeZone);

  const [appointments, closures, hours] = await Promise.all([
    access.supabase
      .from("appointments")
      .select("starts_at, ends_at, status")
      .eq("shop_id", access.shop.id)
      .neq("status", "cancelled")
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
    access.supabase
      .from("time_off")
      .select("starts_at, ends_at")
      .eq("shop_id", access.shop.id)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
    access.supabase
      .from("working_hours")
      .select("is_closed, open_time, close_time, break_start, break_end")
      .eq("shop_id", access.shop.id)
      .eq("weekday", weekday)
      .maybeSingle(),
  ]);

  const slots = getAvailableSlots({
    date: fromZonedTime(`${date}T12:00:00`, timeZone),
    timezone: timeZone,
    workingHours: hours.data,
    busyRanges: [
      ...(appointments.data ?? []).map((row) => ({
        starts_at: row.starts_at,
        ends_at: row.ends_at,
      })),
      ...(closures.data ?? []).map((row) => ({
        starts_at: row.starts_at,
        ends_at: row.ends_at,
      })),
    ],
    serviceDurationMinutes: service.duration_minutes,
    slotStepMinutes: access.shop.slot_step_minutes,
    minNoticeMinutes: 0,
    now: new Date(from.getTime() - 1),
  });

  return {
    ok: true as const,
    slots: slots.map((slot) => ({
      startsAt: slot.toISOString(),
      label: formatInTimeZone(slot, timeZone, "HH:mm"),
    })),
  };
}

const manualSchema = z.object({
  serviceId: z.uuid(),
  date: z.string(),
  startsAt: z.string().optional(),
  time: z.string().optional(),
  outsideHours: z.boolean(),
  firstName: z.string().trim().min(1, "Ad gerekli.").max(80, "Ad çok uzun."),
  lastName: z.string().trim().max(80, "Soyad çok uzun."),
  phone: z.string().trim().max(30),
});

export async function createManualAppointment(input: {
  serviceId: string;
  date: string;
  startsAt?: string;
  time?: string;
  outsideHours: boolean;
  firstName: string;
  lastName: string;
  phone: string;
}) {
  const access = await member();
  const parsed = manualSchema.safeParse(input);
  if (!access || !parsed.success || !isCalendarDay(parsed.data.date)) {
    return {
      ok: false as const,
      message: parsed.success ? GENERIC : (parsed.error.issues[0]?.message ?? GENERIC),
    };
  }

  const { data: service } = await access.supabase
    .from("services")
    .select("id, shop_id, duration_minutes")
    .eq("id", parsed.data.serviceId)
    .maybeSingle();

  if (!service || service.shop_id !== access.shop.id) {
    return { ok: false as const, message: GENERIC };
  }

  let startsAt: Date | null = null;
  if (parsed.data.outsideHours) {
    const clock = parsed.data.time?.slice(0, 5) ?? "";
    if (!/^\d{2}:\d{2}$/.test(clock)) {
      return { ok: false as const, message: "Saat seçin." };
    }
    startsAt = fromZonedTime(
      `${parsed.data.date}T${clock}:00`,
      access.shop.timezone,
    );
  } else if (parsed.data.startsAt) {
    const available = await getManualSlots(
      parsed.data.date,
      parsed.data.serviceId,
    );
    if (!available.ok || !available.slots.some((slot) => slot.startsAt === parsed.data.startsAt)) {
      return { ok: false as const, message: "Bu saat artık uygun değil." };
    }
    startsAt = new Date(parsed.data.startsAt);
  }

  if (!startsAt || Number.isNaN(startsAt.getTime())) {
    return { ok: false as const, message: "Saat seçin." };
  }

  const phone = parsed.data.phone
    ? normalizeTrMobile(parsed.data.phone)
    : null;
  if (parsed.data.phone && !phone) {
    return { ok: false as const, message: "Geçerli bir cep telefonu girin." };
  }

  const endsAt = new Date(
    startsAt.getTime() + service.duration_minutes * 60_000,
  );
  const lastName = parsed.data.lastName || null;

  const { error } = await access.supabase.from("appointments").insert({
    shop_id: access.shop.id,
    service_id: service.id,
    first_name: parsed.data.firstName,
    last_name: lastName,
    phone,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status: "confirmed",
    source: "manual",
  });

  if (error) {
    if (error.code === "23P01") {
      return { ok: false as const, message: "Bu saatte başka bir randevu var." };
    }
    return { ok: false as const, message: GENERIC };
  }

  refreshPanel();
  return { ok: true as const };
}

const statusSchema = z.enum([
  "confirmed",
  "completed",
  "no_show",
  "cancelled",
]);

export async function updateAppointmentStatus(
  appointmentId: string,
  status: "confirmed" | "completed" | "no_show" | "cancelled",
) {
  const access = await member();
  if (!access || !statusSchema.safeParse(status).success) {
    return { ok: false as const, message: "Durum güncellenemedi." };
  }

  const { data: row, error: readError } = await access.supabase
    .from("appointments")
    .select("id, shop_id")
    .eq("id", appointmentId)
    .maybeSingle();

  if (readError || !row || row.shop_id !== access.shop.id) {
    return { ok: false as const, message: "Bu kayıt bulunamadı." };
  }

  const { data: updated, error } = await access.supabase
    .from("appointments")
    .update({ status })
    .eq("id", row.id)
    .eq("shop_id", access.shop.id)
    .select("id, status")
    .maybeSingle();

  if (error || !updated || updated.status !== status) {
    return { ok: false as const, message: "Durum güncellenemedi." };
  }

  refreshPanel();
  return { ok: true as const };
}

const closureSchema = z.object({
  mode: z.enum(["day", "range"]),
  date: z.string(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  reason: z.string().trim().max(200).optional(),
  confirm: z.boolean().optional(),
});

export async function createClosure(input: {
  mode: "day" | "range";
  date: string;
  startTime?: string;
  endTime?: string;
  reason?: string;
  confirm?: boolean;
}) {
  const access = await member();
  const parsed = closureSchema.safeParse(input);
  if (!access || !parsed.success || !isCalendarDay(parsed.data.date)) {
    return { ok: false as const, message: GENERIC };
  }

  const timeZone = access.shop.timezone;
  let start: Date;
  let end: Date;

  if (parsed.data.mode === "day") {
    start = fromZonedTime(`${parsed.data.date}T00:00:00`, timeZone);
    end = fromZonedTime(
      `${addCalendarDays(parsed.data.date, 1)}T00:00:00`,
      timeZone,
    );
  } else {
    if (
      !parsed.data.startTime ||
      !parsed.data.endTime ||
      !/^\d{2}:\d{2}$/.test(parsed.data.startTime) ||
      !/^\d{2}:\d{2}$/.test(parsed.data.endTime) ||
      parsed.data.endTime <= parsed.data.startTime
    ) {
      return { ok: false as const, message: "Bitiş saati başlangıçtan sonra olmalı." };
    }
    start = fromZonedTime(
      `${parsed.data.date}T${parsed.data.startTime}:00`,
      timeZone,
    );
    end = fromZonedTime(
      `${parsed.data.date}T${parsed.data.endTime}:00`,
      timeZone,
    );
  }

  const { data: existing } = await access.supabase
    .from("appointments")
    .select("starts_at, ends_at, status")
    .eq("shop_id", access.shop.id)
    .neq("status", "cancelled")
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString());

  const count = countBlockingAppointments(
    (existing ?? []).map((row) => ({
      startsAt: new Date(row.starts_at),
      endsAt: new Date(row.ends_at),
      status: row.status,
    })),
    start,
    end,
  );

  if (count > 0 && !parsed.data.confirm) {
    return {
      ok: false as const,
      needsConfirm: true as const,
      count,
      message: `Bu aralıkta ${count} randevu var, önce onları iptal edin veya müşterileri arayın.`,
    };
  }

  const { error } = await access.supabase.from("time_off").insert({
    shop_id: access.shop.id,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    reason: parsed.data.reason?.trim() || null,
  });

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const };
}

export async function removeClosure(id: string) {
  const access = await member();
  if (!access) return { ok: false as const, message: GENERIC };

  const { data: row } = await access.supabase
    .from("time_off")
    .select("id, shop_id")
    .eq("id", id)
    .maybeSingle();

  if (!row || row.shop_id !== access.shop.id) {
    return { ok: false as const, message: "Bu kayıt bulunamadı." };
  }

  const { error } = await access.supabase
    .from("time_off")
    .delete()
    .eq("id", row.id)
    .eq("shop_id", access.shop.id);

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const };
}

const profileSchema = z.object({
  name: z.string().trim().min(1, "Dükkân adı gerekli.").max(80),
  phone: z.string().trim().max(30),
  address: z.string().trim().max(200),
});

export async function updateShopProfile(input: {
  name: string;
  phone: string;
  address: string;
}) {
  const access = await ownerOnly();
  const parsed = profileSchema.safeParse(input);
  if (!access || !parsed.success) {
    return {
      ok: false as const,
      message: parsed.success ? GENERIC : (parsed.error.issues[0]?.message ?? GENERIC),
    };
  }

  const { error } = await access.supabase
    .from("shops")
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      address: parsed.data.address || null,
    })
    .eq("id", access.shop.id);

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const };
}

const hoursSchema = z.array(
  z.object({
    weekday: z.number().int().min(0).max(6),
    is_closed: z.boolean(),
    open_time: z.string().nullable(),
    close_time: z.string().nullable(),
    break_start: z.string().nullable(),
    break_end: z.string().nullable(),
  }),
);

export async function updateWorkingHours(input: WorkingDayInput[]) {
  const access = await ownerOnly();
  const parsed = hoursSchema.safeParse(input);
  if (!access || !parsed.success) {
    return { ok: false as const, message: GENERIC };
  }

  const message = validateWorkingWeek(parsed.data);
  if (message) return { ok: false as const, message };

  const rows = parsed.data.map((day) => ({
    shop_id: access.shop.id,
    weekday: day.weekday,
    is_closed: day.is_closed,
    open_time: day.is_closed ? null : day.open_time,
    close_time: day.is_closed ? null : day.close_time,
    break_start: day.is_closed ? null : emptyToNull(day.break_start),
    break_end: day.is_closed ? null : emptyToNull(day.break_end),
  }));

  const { error } = await access.supabase
    .from("working_hours")
    .upsert(rows, { onConflict: "shop_id,weekday" });

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const };
}

function emptyToNull(value: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

const servicesSchema = z.array(
  z.object({
    id: z.uuid().nullable(),
    name: z.string().trim().min(1, "Hizmet adı gerekli.").max(80),
    duration_minutes: z.number().int().min(5).max(480),
    price: z.number().min(0).nullable(),
    is_active: z.boolean(),
    sort_order: z.number().int(),
  }),
);

export async function saveServices(
  input: {
    id: string | null;
    name: string;
    duration_minutes: number;
    price: number | null;
    is_active: boolean;
    sort_order: number;
  }[],
) {
  const access = await ownerOnly();
  const parsed = servicesSchema.safeParse(input);
  if (!access || !parsed.success) {
    return {
      ok: false as const,
      message: parsed.success ? GENERIC : (parsed.error.issues[0]?.message ?? GENERIC),
    };
  }

  const existingIds = parsed.data.flatMap((service) =>
    service.id ? [service.id] : [],
  );
  if (existingIds.length > 0) {
    const { data: rows } = await access.supabase
      .from("services")
      .select("id, shop_id")
      .in("id", existingIds);

    const foreign = (rows ?? []).some((row) => row.shop_id !== access.shop.id);
    if (!rows || rows.length !== existingIds.length || foreign) {
      return { ok: false as const, message: "Bu kayıt bulunamadı." };
    }
  }

  // Yeni satırların id'si istemciye döner; yoksa ikinci "Kaydet" aynı hizmeti yeniden ekler.
  const ids = parsed.data.map((service) => service.id);
  for (const [index, service] of parsed.data.entries()) {
    const payload = {
      name: service.name,
      duration_minutes: service.duration_minutes,
      price: service.price,
      is_active: service.is_active,
      sort_order: service.sort_order,
    };

    if (service.id) {
      const { error } = await access.supabase
        .from("services")
        .update(payload)
        .eq("id", service.id)
        .eq("shop_id", access.shop.id);
      if (error) return { ok: false as const, message: GENERIC, ids };
    } else {
      const { data: created, error } = await access.supabase
        .from("services")
        .insert({ ...payload, shop_id: access.shop.id })
        .select("id")
        .single();
      if (error) return { ok: false as const, message: GENERIC, ids };
      ids[index] = created.id;
    }
  }

  refreshPanel();
  return { ok: true as const, ids };
}

const rulesSchema = z.object({
  slot_step_minutes: z.union([
    z.literal(10),
    z.literal(15),
    z.literal(20),
    z.literal(30),
  ]),
  booking_window_days: z.number().int().min(7).max(60),
  min_notice_minutes: z.number().int().min(0).max(1440),
});

export async function updateBookingRules(input: {
  slot_step_minutes: 10 | 15 | 20 | 30;
  booking_window_days: number;
  min_notice_minutes: number;
}) {
  const access = await ownerOnly();
  const parsed = rulesSchema.safeParse(input);
  if (!access || !parsed.success) {
    return { ok: false as const, message: "Randevu ayarlarını kontrol edin." };
  }

  const { error } = await access.supabase
    .from("shops")
    .update(parsed.data)
    .eq("id", access.shop.id);

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const };
}

/** Dükkân seçici. Yalnızca kullanıcının üyesi olduğu dükkân seçilebilir. */
export async function selectPanelShop(shopId: string) {
  const access = await requirePanelShop();
  if (!access.ok) return { ok: false as const, message: GENERIC };

  const target = choosePanelShop(access.memberships, shopId);
  if (!target || target.shop.id !== shopId) {
    return { ok: false as const, message: "Bu dükkâna erişiminiz yok." };
  }

  const cookieStore = await cookies();
  cookieStore.set(PANEL_SHOP_COOKIE, shopId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/panel", "layout");
  return { ok: true as const };
}

const PASSWORD_ERRORS: Record<string, string> = {
  same_password: "Yeni şifre eskisiyle aynı olamaz.",
  weak_password: "Bu şifre yeterince güçlü değil. Daha uzun ya da farklı bir şifre seçin.",
  reauthentication_needed:
    "Güvenlik için çıkış yapıp tekrar giriş yapın, sonra yeniden deneyin.",
};

/** Giriş yapmış her panel kullanıcısı kendi şifresini değiştirebilir. */
export async function changePassword(input: { password: string; repeat: string }) {
  const password = typeof input?.password === "string" ? input.password : "";
  const repeat = typeof input?.repeat === "string" ? input.repeat : "";
  const message = validateNewPassword(password, repeat);
  if (message) return { ok: false as const, message };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { ok: false as const, message: GENERIC };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      ok: false as const,
      message: (error.code && PASSWORD_ERRORS[error.code]) || GENERIC,
    };
  }
  return { ok: true as const };
}

/** Otomatik silme süresi (yalnızca owner). null = kapalı. */
export async function updateRetention(days: number | null) {
  const access = await ownerOnly();
  if (!access || !isRetentionDays(days)) {
    return { ok: false as const, message: GENERIC };
  }

  const { error } = await access.supabase
    .from("shops")
    .update({ retention_days: days })
    .eq("id", access.shop.id);

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const };
}

/** "Geçmişi şimdi temizle" (yalnızca owner): bugünden önce biten bütün randevular kalıcı silinir. */
export async function clearPastAppointments() {
  const access = await ownerOnly();
  if (!access) return { ok: false as const, message: GENERIC };

  const today = shopToday(new Date(), access.shop.timezone);
  const cutoff = startOfShopDay(today, access.shop.timezone);

  const { data, error } = await access.supabase
    .from("appointments")
    .delete()
    .eq("shop_id", access.shop.id)
    .lte("ends_at", cutoff.toISOString())
    .select("id");

  if (error) return { ok: false as const, message: GENERIC };
  refreshPanel();
  return { ok: true as const, count: data?.length ?? 0 };
}

/** Bitmiş tek randevuyu kalıcı siler (owner ve staff). Gelecekteki randevu silinmez, iptal edilir. */
export async function deletePastAppointment(appointmentId: string) {
  const access = await member();
  if (!access || !z.uuid().safeParse(appointmentId).success) {
    return { ok: false as const, message: GENERIC };
  }

  const { data: row } = await access.supabase
    .from("appointments")
    .select("id, shop_id, ends_at")
    .eq("id", appointmentId)
    .maybeSingle();

  if (!row || row.shop_id !== access.shop.id) {
    return { ok: false as const, message: "Bu kayıt bulunamadı." };
  }

  const now = new Date();
  if (!isAppointmentEnded(row.ends_at, now)) {
    return { ok: false as const, message: "Yalnızca bitmiş randevular silinebilir." };
  }

  const { data: deleted, error } = await access.supabase
    .from("appointments")
    .delete()
    .eq("id", row.id)
    .eq("shop_id", access.shop.id)
    .lte("ends_at", now.toISOString())
    .select("id");

  if (error || !deleted?.length) {
    return { ok: false as const, message: GENERIC };
  }

  refreshPanel();
  return { ok: true as const };
}
