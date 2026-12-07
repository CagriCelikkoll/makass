import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export type SlotWorkingHours = {
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  break_start: string | null;
  break_end: string | null;
};

export type SlotBusyRange = {
  starts_at: Date | string;
  ends_at: Date | string;
};

export type AvailableSlotsInput = {
  date: Date;
  timezone: string;
  workingHours: SlotWorkingHours | null;
  busyRanges: SlotBusyRange[];
  serviceDurationMinutes: number;
  slotStepMinutes: number;
  minNoticeMinutes: number;
  now: Date;
};

/** JS getDay() (0 = Pazar … 6 = Cumartesi) → dükkân günü (0 = Pazartesi … 6 = Pazar). */
export function shopWeekdayFromJsDay(jsDay: number): number {
  if (!Number.isInteger(jsDay) || jsDay < 0 || jsDay > 6) {
    throw new RangeError("jsDay 0 ile 6 arasında olmalı.");
  }

  return jsDay === 0 ? 6 : jsDay - 1;
}

/** Takvim gününün dükkân hafta günü. 0 = Pazartesi … 6 = Pazar. */
export function shopWeekday(date: Date, timeZone: string): number {
  const day = formatInTimeZone(date, timeZone, "yyyy-MM-dd");
  return shopWeekdayFromDateString(day);
}

export function shopWeekdayFromDateString(day: string): number {
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  return shopWeekdayFromJsDay(utc.getUTCDay());
}

function parseClock(value: string | null): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function atMinutes(day: string, minutes: number, timeZone: string): Date {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const clock = `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:00`;
  return fromZonedTime(`${day}T${clock}`, timeZone);
}

function asDate(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function overlaps(start: Date, end: Date, otherStart: Date, otherEnd: Date): boolean {
  return start < otherEnd && otherStart < end;
}

export function getAvailableSlots({
  date,
  timezone,
  workingHours,
  busyRanges,
  serviceDurationMinutes,
  slotStepMinutes,
  minNoticeMinutes,
  now,
}: AvailableSlotsInput): Date[] {
  if (
    !workingHours ||
    workingHours.is_closed ||
    serviceDurationMinutes <= 0 ||
    slotStepMinutes <= 0
  ) {
    return [];
  }

  const open = parseClock(workingHours.open_time);
  const close = parseClock(workingHours.close_time);
  if (open === null || close === null || open >= close) return [];

  const day = formatInTimeZone(date, timezone, "yyyy-MM-dd");
  const breakStartMinutes = parseClock(workingHours.break_start);
  const breakEndMinutes = parseClock(workingHours.break_end);
  const breakRange =
    breakStartMinutes !== null &&
    breakEndMinutes !== null &&
    breakStartMinutes < breakEndMinutes
      ? {
          start: atMinutes(day, breakStartMinutes, timezone),
          end: atMinutes(day, breakEndMinutes, timezone),
        }
      : null;

  const busy = busyRanges.flatMap((range) => {
    const start = asDate(range.starts_at);
    const end = asDate(range.ends_at);
    if (!start || !end || end <= start) return [];
    return [{ start, end }];
  });

  const earliest = now.getTime() + minNoticeMinutes * 60_000;
  const slots: Date[] = [];

  for (
    let cursor = open;
    cursor + serviceDurationMinutes <= close;
    cursor += slotStepMinutes
  ) {
    const start = atMinutes(day, cursor, timezone);
    const end = atMinutes(day, cursor + serviceDurationMinutes, timezone);

    if (start.getTime() < earliest) continue;
    if (breakRange && overlaps(start, end, breakRange.start, breakRange.end)) {
      continue;
    }
    if (busy.some((range) => overlaps(start, end, range.start, range.end))) {
      continue;
    }

    slots.push(start);
  }

  return slots;
}
