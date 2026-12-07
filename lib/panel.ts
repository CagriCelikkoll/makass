import { formatInTimeZone } from "date-fns-tz";

import { addCalendarDays } from "@/lib/booking-days";

export const WEEKDAY_NAMES = [
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
  "Pazar",
] as const;

export type WorkingDayInput = {
  weekday: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  break_start: string | null;
  break_end: string | null;
};

export type BlockingAppointment = {
  startsAt: Date;
  endsAt: Date;
  status: string;
};

function clockToMinutes(value: string | null): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function validateWorkingDay(day: WorkingDayInput): string | null {
  const name = WEEKDAY_NAMES[day.weekday] ?? "Gün";
  if (day.is_closed) return null;

  const open = clockToMinutes(day.open_time);
  const close = clockToMinutes(day.close_time);
  if (open === null || close === null) {
    return `${name}: açılış ve kapanış saati gerekli.`;
  }
  if (close <= open) {
    return `${name}: kapanış, açılıştan sonra olmalı.`;
  }

  const breakStart = clockToMinutes(day.break_start);
  const breakEnd = clockToMinutes(day.break_end);
  const hasBreak = day.break_start?.trim() || day.break_end?.trim();
  if (!hasBreak) return null;
  if (breakStart === null || breakEnd === null) {
    return `${name}: mola için başlangıç ve bitiş birlikte girilmeli.`;
  }
  if (breakEnd <= breakStart) {
    return `${name}: mola bitişi, başlangıcından sonra olmalı.`;
  }
  if (breakStart < open || breakEnd > close) {
    return `${name}: mola çalışma saatinin içinde olmalı.`;
  }

  return null;
}

export function validateWorkingWeek(days: WorkingDayInput[]): string | null {
  if (days.length !== 7) return "Yedi günün tamamı gerekli.";
  const weekdays = new Set(days.map((day) => day.weekday));
  if (weekdays.size !== 7 || [...weekdays].some((day) => day < 0 || day > 6)) {
    return "Günler eksik veya hatalı.";
  }
  for (const day of days) {
    const message = validateWorkingDay(day);
    if (message) return message;
  }
  return null;
}

/** Şu andan sonraki ilk tam saat ile ondan bir saat sonrası. Gece yarısını aşan aralık ertesi güne alınır. */
export function nextFullHourRange(now: Date, timeZone: string) {
  const hour = Number(formatInTimeZone(now, timeZone, "H"));
  const today = formatInTimeZone(now, timeZone, "yyyy-MM-dd");
  const startHour = hour + 1;

  if (startHour >= 24) {
    return {
      date: addCalendarDays(today, 1),
      startTime: "00:00",
      endTime: "01:00",
    };
  }

  if (startHour === 23) {
    return { date: today, startTime: "23:00", endTime: "23:30" };
  }

  const start = String(startHour).padStart(2, "0");
  const end = String(startHour + 1).padStart(2, "0");
  return { date: today, startTime: `${start}:00`, endTime: `${end}:00` };
}

/** İptal edilmemiş randevulardan [start, end) aralığıyla çakışanları sayar. */
export function countBlockingAppointments(
  appointments: BlockingAppointment[],
  start: Date,
  end: Date,
): number {
  if (!(end > start)) return 0;
  return appointments.filter(
    (appointment) =>
      appointment.status !== "cancelled" &&
      appointment.startsAt < end &&
      start < appointment.endsAt,
  ).length;
}
