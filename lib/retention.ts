import { fromZonedTime } from "date-fns-tz";

/** Otomatik silme seçenekleri (gün). null = kapalı. Veritabanı kısıtıyla aynı. */
export const RETENTION_OPTIONS = [1, 7, 30, 90] as const;
export type RetentionDays = (typeof RETENTION_OPTIONS)[number] | null;

export const DEFAULT_RETENTION_DAYS = 30;

export function isRetentionDays(value: unknown): value is RetentionDays {
  return (
    value === null ||
    (typeof value === "number" &&
      (RETENTION_OPTIONS as readonly number[]).includes(value))
  );
}

/** Veritabanından gelen değeri güvenli seçeneğe çevirir; bilinmeyen değer kapalı sayılmaz, varsayılan olur. */
export function parseRetentionDays(value: unknown): RetentionDays {
  if (value === null) return null;
  const days = typeof value === "string" ? Number(value) : value;
  return isRetentionDays(days) ? days : DEFAULT_RETENTION_DAYS;
}

export function retentionOptionLabel(days: RetentionDays): string {
  return days === null ? "Kapalı" : `${days} gün sonra`;
}

/** Bu andan önce biten randevular otomatik silinir. Kapalıysa null. */
export function retentionCutoff(now: Date, days: RetentionDays): Date | null {
  if (days === null) return null;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

/** Bitmiş randevu: bitiş saati geçmiş (iptal edilmiş olsa da). */
export function isAppointmentEnded(endsAt: string | Date, now: Date): boolean {
  const end = typeof endsAt === "string" ? Date.parse(endsAt) : endsAt.getTime();
  return Number.isFinite(end) && end <= now.getTime();
}

/** "Geçmişi şimdi temizle": dükkân saat diliminde bugünün başlangıcı; bundan önce biten randevular silinir. */
export function startOfShopDay(today: string, timeZone: string): Date {
  return fromZonedTime(`${today}T00:00:00`, timeZone);
}

/** /kvkk sayfasındaki saklama süresi cümlesi. */
export function retentionSentence(days: RetentionDays): string {
  if (days === null) {
    return "Randevu bilgileri otomatik silinmez; dükkân geçmiş randevuları panelden elle siler. Silinmesini dükkândan isteyebilirsiniz.";
  }
  return `Randevu bilgileri randevu tarihinden ${days} gün sonra kalıcı olarak silinir.`;
}
