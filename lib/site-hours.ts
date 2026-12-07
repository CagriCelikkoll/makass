export const PUBLIC_WEEKDAYS = [
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
  "Pazar",
] as const;

export type PublicHourRow = {
  weekday: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
};

export type PublicHourLine = {
  weekday: number;
  name: string;
  isToday: boolean;
  closed: boolean;
  label: string;
};

export function formatDayClock(value: string | null): string | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/** Pazartesi'den Pazar'a. Kapanış, çalışma saatinin close_time değeridir. */
export function buildPublicHours(
  hours: PublicHourRow[],
  todayWeekday: number,
): PublicHourLine[] {
  return Array.from({ length: 7 }, (_, weekday) => {
    const row = hours.find((item) => item.weekday === weekday);
    const open = formatDayClock(row?.open_time ?? null);
    const close = formatDayClock(row?.close_time ?? null);
    const closed = !row || row.is_closed || !open || !close;

    return {
      weekday,
      name: PUBLIC_WEEKDAYS[weekday],
      isToday: weekday === todayWeekday,
      closed,
      label: closed ? "Kapalı" : `${open}–${close}`,
    };
  });
}
