import { messageValues, renderManualTemplate } from "@/lib/whatsapp/message";
import type { TextProvider } from "@/lib/whatsapp/provider";

import type { ShopDb } from "./db";

const PACE_MIN_MS = 45_000;
const PACE_MAX_MS = 180_000;
const IDLE_MS = 60_000;
const CANCELLED_MS = 5_000;

/** Art arda bu kadar mesaj onaysız kalırsa gönderim bir saat durur. */
const UNKNOWN_LIMIT = 2;

/** İki mesaj arası 45–180 saniye. */
export function paceMs(random: () => number = Math.random): number {
  return PACE_MIN_MS + Math.floor(random() * (PACE_MAX_MS - PACE_MIN_MS + 1));
}

type SenderDb = Pick<ShopDb, "claim" | "confirm" | "finish" | "setFailure">;

/**
 * Sıradaki randevuyu kilitler, gönderir ve sonucu yazar.
 * next() bir sonraki denemeden önce beklenecek süreyi döner.
 */
export function createSender(
  db: SenderDb,
  provider: TextProvider,
  random: () => number = Math.random,
) {
  let unknownStreak = 0;

  return {
    async next(): Promise<number> {
      const reminder = await db.claim();
      if (!reminder) return IDLE_MS;

      const text = renderManualTemplate(
        reminder.free_text_template,
        messageValues({
          customerName: reminder.customer_name,
          shopName: reminder.shop_name,
          serviceName: reminder.service_name,
          startsAt: reminder.appointment_starts_at,
          timeZone: reminder.shop_timezone,
        }),
      );
      const result = await provider.send({
        to: reminder.to_phone,
        text,
        confirm: (messageId) => db.confirm(reminder.message_id, messageId, text),
      });
      if (result.status === "cancelled") return CANCELLED_MS;

      await db.finish(reminder.message_id, result);

      unknownStreak = result.status === "unknown" ? unknownStreak + 1 : 0;
      if (result.status === "sent") {
        await db.setFailure(null);
      } else if (
        result.status === "failed" &&
        (result.kind === "account" || result.kind === "rate")
      ) {
        await db.setFailure({ kind: result.kind, code: result.code, message: result.message });
      } else if (result.status === "unknown" && unknownStreak >= UNKNOWN_LIMIT) {
        unknownStreak = 0;
        await db.setFailure({ kind: "account", code: result.code, message: result.message });
      }
      return paceMs(random);
    },
  };
}
