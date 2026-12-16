import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

import { addCalendarDays, shopToday } from "@/lib/booking-days";
import vercelConfig from "@/vercel.json";

const MINUTE = 60_000;
const DAY_MINUTES = 24 * 60;

/** whatsapp_settings.remind_before_minutes sınırları (0009). */
export const REMIND_BEFORE_MIN = 30;
export const REMIND_BEFORE_MAX = 3 * DAY_MINUTES;
export const REMIND_BEFORE_PRESETS = [
  { minutes: 30, label: "30 dakika önce" },
  { minutes: 60, label: "1 saat önce" },
  { minutes: 120, label: "2 saat önce" },
  { minutes: DAY_MINUTES, label: "1 gün önce" },
] as const;

/** Randevuya bundan az kaldıysa otomatik mesaj gitmez (claim_whatsapp_reminder ile aynı). */
export const MIN_LEAD_MINUTES = 15;

/** Günlük cron'un iki çalışması arası en fazla 25 saattir; buna MIN_LEAD_MINUTES eklenir. */
const DAILY_EARLY_MINUTES = 60 + MIN_LEAD_MINUTES;

export type DailyWindow = { from: string; until: string };

/**
 * Cron günde bir kez çalışıyorsa (Vercel Hobby sınırı) çalıştığı UTC saati, daha sık çalışıyorsa null.
 * Hobby'de iş seçilen saatin içinde herhangi bir dakikada başlar.
 */
export function dailyCronHour(schedule: string): number | null {
  const match = /^\d{1,2} (\d{1,2}) \* \* \*$/.exec(schedule.trim());
  return match ? Number(match[1]) : null;
}

/** Günlük cron'da hatırlatmanın en fazla kaç dakika erken gönderilebileceği; sık çalışan cron'da 0. */
export function cronEarlyMinutes(schedule: string = vercelConfig.crons[0].schedule): number {
  return dailyCronHour(schedule) === null ? 0 : DAILY_EARLY_MINUTES;
}

/** Günlük çalışmanın dükkân saatiyle aralığı (ör. 12:00–13:00); cron daha sık çalışıyorsa null. */
export function dailyRunWindow(
  timeZone: string,
  now: Date,
  schedule: string = vercelConfig.crons[0].schedule,
): DailyWindow | null {
  const hour = dailyCronHour(schedule);
  if (hour === null) return null;
  const start = new Date(now);
  start.setUTCHours(hour, 0, 0, 0);
  return {
    from: formatInTimeZone(start, timeZone, "HH:mm"),
    until: formatInTimeZone(new Date(start.getTime() + 60 * MINUTE), timeZone, "HH:mm"),
  };
}

/** Otomatik modun ayarları cron'un çalışma sıklığıyla uyuşmuyorsa açıklaması, uyuşuyorsa null. */
export function scheduleProblem(
  settings: { sendFrom: string; sendUntil: string; remindBeforeMinutes: number },
  daily: DailyWindow | null,
): string | null {
  if (!daily) return null;
  const until = daily.until === "00:00" ? "24:00" : daily.until;
  if (settings.sendFrom > daily.from || settings.sendUntil < until) {
    return `Otomatik gönderim her gün ${daily.from}–${daily.until} arasında çalışır; gönderim saatleri bu aralığı içermeli.`;
  }
  if (settings.remindBeforeMinutes < DAY_MINUTES) {
    return "Otomatik gönderim günde bir kez çalışır; hatırlatma zamanı en az 1 gün önce olmalı.";
  }
  return null;
}

/** Ayardaki hatırlatma zamanı; saat aralığı hesaba katılmaz. */
export function reminderDueAt(startsAt: string | Date, remindBeforeMinutes: number): Date {
  return new Date(new Date(startsAt).getTime() - remindBeforeMinutes * MINUTE);
}

/**
 * Otomatik mesajın gönderileceği an. Hatırlatma zamanı saat aralığının dışına düşerse aralık açılınca gönderilir.
 * O ana kadar randevuya 15 dakika ya da daha az kalıyorsa null: gönderilmez.
 */
export function plannedSendAt({
  startsAt,
  remindBeforeMinutes,
  sendFrom,
  sendUntil,
  timeZone,
  daily,
}: {
  startsAt: string | Date;
  remindBeforeMinutes: number;
  sendFrom: string;
  sendUntil: string;
  timeZone: string;
  daily: DailyWindow | null;
}): Date | null {
  const due = reminderDueAt(startsAt, remindBeforeMinutes);
  let planned = due;

  if (daily) {
    // Randevuyu kesin alan ilk günlük çalışma.
    const earliest = new Date(due.getTime() - DAILY_EARLY_MINUTES * MINUTE);
    const day = shopToday(earliest, timeZone);
    planned = fromZonedTime(`${day}T${daily.from}:00`, timeZone);
    if (planned < earliest) {
      planned = fromZonedTime(`${addCalendarDays(day, 1)}T${daily.from}:00`, timeZone);
    }
  } else {
    const day = shopToday(due, timeZone);
    const clock = formatInTimeZone(due, timeZone, "HH:mm");
    if (clock < sendFrom) planned = fromZonedTime(`${day}T${sendFrom}:00`, timeZone);
    if (clock >= sendUntil) {
      planned = fromZonedTime(`${addCalendarDays(day, 1)}T${sendFrom}:00`, timeZone);
    }
  }

  const latest = new Date(startsAt).getTime() - MIN_LEAD_MINUTES * MINUTE;
  return planned.getTime() < latest ? planned : null;
}
