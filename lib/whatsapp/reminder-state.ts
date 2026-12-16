import type { WhatsAppMessageStatus } from "@/lib/types";
import {
  MIN_LEAD_MINUTES,
  plannedSendAt,
  reminderDueAt,
  type DailyWindow,
} from "@/lib/whatsapp/schedule";

export type ReminderMessage = {
  channel: "manual" | "auto";
  status: WhatsAppMessageStatus;
  error_message: string | null;
  created_at: string;
};

/** claim_whatsapp_reminder bundan eski 'sending' kaydını yarıda kalmış ('unknown') sayar. */
const SENDING_TIMEOUT_MS = 10 * 60_000;

/** Günün listesindeki durum. skipped: otomatik mesaj gitmeyecek, nedeni `reason`. */
export type ReminderState = {
  status: "waiting" | "sending" | "sent" | "failed" | "manual" | "skipped";
  /** Mesajın gittiği ya da WhatsApp'ın açıldığı an. */
  doneAt: string | null;
  reason: string | null;
  /** Hatırlatma zamanı; otomatik mesaj için uygun zaman yoksa ayardaki zaman. */
  plannedAt: Date;
  /** Satırda "Elle hatırlat" butonu çıkar. */
  canRemind: boolean;
};

export function reminderState({
  appointment,
  messages,
  settings,
  autoStopped,
  timeZone,
  daily,
  now,
}: {
  appointment: {
    startsAt: string;
    createdAt: string;
    phone: string | null;
    status: "confirmed" | "cancelled" | "completed" | "no_show";
  };
  /** Eskiden yeniye. */
  messages: ReminderMessage[];
  settings: {
    mode: "manual" | "auto";
    remindBeforeMinutes: number;
    sendFrom: string;
    sendUntil: string;
  };
  /** Otomatik gönderim arıza ya da dolan limit yüzünden duruyor. */
  autoStopped: boolean;
  timeZone: string;
  daily: DailyWindow | null;
  now: Date;
}): ReminderState {
  const auto = settings.mode === "auto";
  const startsAt = Date.parse(appointment.startsAt);
  const due = reminderDueAt(appointment.startsAt, settings.remindBeforeMinutes);
  const planned = auto
    ? plannedSendAt({ ...settings, startsAt: appointment.startsAt, timeZone, daily })
    : due;
  const remindable =
    appointment.status === "confirmed" && appointment.phone !== null && startsAt > now.getTime();
  const base = { doneAt: null, reason: null, plannedAt: planned ?? due, canRemind: false };

  const done = messages.filter((row) => row.status === "sent" || row.status === "opened").at(-1);
  if (done) {
    return {
      ...base,
      status: done.status === "sent" ? "sent" : "manual",
      doneAt: done.created_at,
    };
  }

  const last = messages.at(-1);
  const interrupted =
    last?.status === "sending" &&
    Date.parse(last.created_at) < now.getTime() - SENDING_TIMEOUT_MS;
  if (last?.status === "sending" && !interrupted) return { ...base, status: "sending" };
  if (last) {
    return {
      ...base,
      status: "failed",
      reason:
        last.status === "unknown" || interrupted
          ? "Mesajın gidip gitmediği bilinmiyor."
          : (last.error_message ?? "Mesaj gönderilemedi."),
      canRemind: remindable,
    };
  }

  const skipped = (reason: string): ReminderState => ({
    ...base,
    status: "skipped",
    reason,
    canRemind: remindable,
  });
  if (!appointment.phone) return skipped("Telefon numarası yok.");
  if (!remindable) return skipped("Hatırlatılmadan randevu saati geçti.");
  if (!auto) return { ...base, status: "waiting", canRemind: true };

  if (Date.parse(appointment.createdAt) > due.getTime()) {
    return skipped("Randevu, hatırlatma zamanından sonra alındı.");
  }
  if (!planned) return skipped("Hatırlatma zamanı gönderim saatlerinin dışında.");
  if (startsAt <= now.getTime() + MIN_LEAD_MINUTES * 60_000) {
    return skipped("Otomatik mesaj için geç kalındı.");
  }
  return { ...base, status: "waiting", canRemind: autoStopped };
}
