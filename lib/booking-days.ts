import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { tr } from "date-fns/locale";

import { shopWeekday, type SlotWorkingHours } from "@/lib/availability";

export type HoursForDay = SlotWorkingHours & { weekday: number };

export type BookingDay = {
  date: string;
  label: string;
  closed: boolean;
};

export function addCalendarDays(day: string, amount: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date + amount));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isCalendarDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === date
  );
}

export function shopToday(now: Date, timeZone: string): string {
  return formatInTimeZone(now, timeZone, "yyyy-MM-dd");
}

export function noonOn(day: string, timeZone: string): Date {
  return fromZonedTime(`${day}T12:00:00`, timeZone);
}

export function isClosedDay(
  day: string,
  timeZone: string,
  workingHours: HoursForDay[],
): boolean {
  const weekday = shopWeekday(noonOn(day, timeZone), timeZone);
  const row = workingHours.find((hours) => hours.weekday === weekday);
  if (!row || row.is_closed) return true;
  return !row.open_time || !row.close_time;
}

export function dayLabel(day: string, today: string, timeZone: string): string {
  if (day === today) return "Bugün";
  if (day === addCalendarDays(today, 1)) return "Yarın";
  return formatInTimeZone(noonOn(day, timeZone), timeZone, "EEE d MMM", {
    locale: tr,
  });
}

export function formatAppointmentDate(day: string, timeZone: string): string {
  return formatInTimeZone(noonOn(day, timeZone), timeZone, "d MMMM", {
    locale: tr,
  });
}

export function buildBookingDays({
  now,
  timeZone,
  bookingWindowDays,
  workingHours,
}: {
  now: Date;
  timeZone: string;
  bookingWindowDays: number;
  workingHours: HoursForDay[];
}): BookingDay[] {
  const today = shopToday(now, timeZone);
  const count = Math.max(0, bookingWindowDays);

  return Array.from({ length: count }, (_, index) => {
    const date = addCalendarDays(today, index);
    return {
      date,
      label: dayLabel(date, today, timeZone),
      closed: isClosedDay(date, timeZone, workingHours),
    };
  });
}
