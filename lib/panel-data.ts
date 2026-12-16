import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { tr } from "date-fns/locale";
import { connection } from "next/server";

import { addCalendarDays, isCalendarDay, shopToday } from "@/lib/booking-days";
import { requirePanelShop, type PanelShop } from "@/lib/panel-auth";

export type PanelAppointment = {
  id: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  startsAt: string;
  endsAt: string;
  startLabel: string;
  endLabel: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  source: "online" | "manual";
  serviceName: string | null;
};

export type PanelClosure = {
  id: string;
  startsAt: string;
  endsAt: string;
  startLabel: string;
  endLabel: string;
  reason: string | null;
};

export type PanelService = {
  id: string;
  name: string;
  duration_minutes: number;
  price: number | null;
  is_active: boolean;
  sort_order: number;
};

export type PanelHours = {
  weekday: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  break_start: string | null;
  break_end: string | null;
};

export function dayBounds(day: string, timeZone: string) {
  return {
    from: fromZonedTime(`${day}T00:00:00`, timeZone),
    to: fromZonedTime(`${addCalendarDays(day, 1)}T00:00:00`, timeZone),
  };
}

export function panelDayHeading(day: string, today: string, timeZone: string) {
  if (day === today) return "Bugün";
  if (day === addCalendarDays(today, 1)) return "Yarın";
  return formatInTimeZone(
    fromZonedTime(`${day}T12:00:00`, timeZone),
    timeZone,
    "d MMMM EEEE",
    { locale: tr },
  );
}

export function serviceName(value: unknown): string | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const first = value[0] as { name?: string } | undefined;
    return first?.name ?? null;
  }
  if (typeof value === "object" && value && "name" in value) {
    const name = (value as { name?: unknown }).name;
    return typeof name === "string" ? name : null;
  }
  return null;
}

export async function loadPanelDay(requestedDay: string | undefined) {
  await connection();
  const access = await requirePanelShop();
  if (!access.ok) return access;

  const today = shopToday(new Date(), access.shop.timezone);
  const day =
    requestedDay && isCalendarDay(requestedDay) ? requestedDay : today;
  const { from, to } = dayBounds(day, access.shop.timezone);

  const [appointmentsResult, closuresResult] = await Promise.all([
    access.supabase
      .from("appointments")
      .select(
        "id, first_name, last_name, phone, starts_at, ends_at, status, source, services(name)",
      )
      .eq("shop_id", access.shop.id)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString())
      .order("starts_at"),
    access.supabase
      .from("time_off")
      .select("id, starts_at, ends_at, reason")
      .eq("shop_id", access.shop.id)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString())
      .order("starts_at"),
  ]);

  const timeZone = access.shop.timezone;
  const clock = (iso: string) => formatInTimeZone(iso, timeZone, "HH:mm");

  const appointments: PanelAppointment[] = (appointmentsResult.data ?? []).map(
    (row) => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      startLabel: clock(row.starts_at),
      endLabel: clock(row.ends_at),
      status: row.status,
      source: row.source,
      serviceName: serviceName(row.services),
    }),
  );

  const closures: PanelClosure[] = (closuresResult.data ?? []).map((row) => ({
    id: row.id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    startLabel: clock(row.starts_at),
    endLabel: clock(row.ends_at),
    reason: row.reason,
  }));

  const activeCount = appointments.filter(
    (item) => item.status !== "cancelled",
  ).length;

  return {
    ok: true as const,
    shop: access.shop,
    day,
    today,
    heading: panelDayHeading(day, today, access.shop.timezone),
    appointments,
    closures,
    activeCount,
  };
}

export async function loadPanelSettings() {
  await connection();
  const access = await requirePanelShop();
  if (!access.ok) return access;

  const [hoursResult, servicesResult] = await Promise.all([
    access.supabase
      .from("working_hours")
      .select(
        "weekday, is_closed, open_time, close_time, break_start, break_end",
      )
      .eq("shop_id", access.shop.id)
      .order("weekday"),
    access.supabase
      .from("services")
      .select("id, name, duration_minutes, price, is_active, sort_order")
      .eq("shop_id", access.shop.id)
      .order("sort_order"),
  ]);

  return {
    ok: true as const,
    shop: access.shop satisfies PanelShop,
    role: access.role,
    hours: (hoursResult.data ?? []) as PanelHours[],
    services: (servicesResult.data ?? []).map((service) => ({
      ...service,
      price:
        service.price == null
          ? null
          : typeof service.price === "number"
            ? service.price
            : Number(service.price),
    })) as PanelService[],
  };
}

export async function loadFutureClosures() {
  await connection();
  const access = await requirePanelShop();
  if (!access.ok) return access;

  const now = new Date().toISOString();
  const { data } = await access.supabase
    .from("time_off")
    .select("id, starts_at, ends_at, reason")
    .eq("shop_id", access.shop.id)
    .gt("ends_at", now)
    .order("starts_at");

  return {
    ok: true as const,
    shop: access.shop,
    closures: (data ?? []).map((row) => ({
      id: row.id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      startLabel: formatInTimeZone(
        row.starts_at,
        access.shop.timezone,
        "d MMMM yyyy HH:mm",
        { locale: tr },
      ),
      endLabel: formatInTimeZone(
        row.ends_at,
        access.shop.timezone,
        "d MMMM yyyy HH:mm",
        { locale: tr },
      ),
      reason: row.reason,
    })) satisfies PanelClosure[],
  };
}
