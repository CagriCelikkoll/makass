import { formatInTimeZone } from "date-fns-tz";

import vercelConfig from "@/vercel.json";

export const REMIND_BEFORE_OPTIONS = [3, 6, 12, 24, 48] as const;

/**
 * Cron günde bir kez çalışıyorsa (Vercel Hobby sınırı) çalıştığı UTC saati, daha sık çalışıyorsa null.
 * Hobby'de iş seçilen saatin içinde herhangi bir dakikada başlar.
 */
export function dailyCronHour(schedule: string): number | null {
  const match = /^\d{1,2} (\d{1,2}) \* \* \*$/.exec(schedule.trim());
  return match ? Number(match[1]) : null;
}

/** Günlük çalışmanın dükkân saatiyle aralığı (ör. 12:00–13:00); cron daha sık çalışıyorsa null. */
export function dailyRunWindow(
  timeZone: string,
  now: Date,
  schedule: string = vercelConfig.crons[0].schedule,
): { from: string; until: string } | null {
  const hour = dailyCronHour(schedule);
  if (hour === null) return null;
  const start = new Date(now);
  start.setUTCHours(hour, 0, 0, 0);
  return {
    from: formatInTimeZone(start, timeZone, "HH:mm"),
    until: formatInTimeZone(new Date(start.getTime() + 60 * 60_000), timeZone, "HH:mm"),
  };
}

/** Otomatik modun ayarları cron'un çalışma sıklığıyla uyuşmuyorsa açıklaması, uyuşuyorsa null. */
export function scheduleProblem(
  settings: { sendFrom: string; sendUntil: string; remindBeforeHours: number },
  daily: { from: string; until: string } | null,
): string | null {
  if (!daily) return null;
  const until = daily.until === "00:00" ? "24:00" : daily.until;
  if (settings.sendFrom > daily.from || settings.sendUntil < until) {
    return `Otomatik gönderim her gün ${daily.from}–${daily.until} arasında çalışır; gönderim saatleri bu aralığı içermeli.`;
  }
  if (settings.remindBeforeHours < 24) {
    return "Otomatik gönderim günde bir kez çalışır; hatırlatma süresi en az 24 saat olmalı.";
  }
  return null;
}
