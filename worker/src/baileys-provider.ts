import type { SendResult, TextProvider } from "@/lib/whatsapp/provider";

/** Sağlayıcının soketten kullandığı kısım (shop-session.ts Baileys'e bağlar). */
export interface TextSocket {
  isOpen(): boolean;
  lookup(phone: string): Promise<{ jid: string; exists: boolean } | null>;
  newMessageId(): string;
  sendText(jid: string, text: string, messageId: string): Promise<void>;
  /** WhatsApp sunucusunun mesaj onayları; error doluysa mesaj reddedilmiştir. */
  onAck(listener: (messageId: string, error: string | null) => void): () => void;
}

const ACK_TIMEOUT_MS = 30_000;

/** 463: WhatsApp hesabın yeni kişilere yazmasını kısıtlamış. */
const ACCOUNT_RESTRICTED = "463";

function rejected(code: string): SendResult {
  return code === ACCOUNT_RESTRICTED
    ? {
        status: "failed",
        kind: "account",
        code,
        message: "WhatsApp bu numaranın yeni kişilere mesaj göndermesini kısıtladı.",
      }
    : { status: "failed", kind: "transient", code, message: "WhatsApp mesajı kabul etmedi." };
}

/**
 * Serbest metni dükkânın kendi numarasından gönderir.
 * Baileys mesajı sokete yazınca döner; "sent" yalnızca WhatsApp sunucusu onaylayınca yazılır.
 */
export function createBaileysProvider(
  socket: TextSocket,
  ackTimeoutMs: number = ACK_TIMEOUT_MS,
): TextProvider {
  return {
    async send({ to, text, confirm }) {
      const notSent = (code: string, message: string): SendResult => ({
        status: "failed",
        kind: "transient",
        code,
        message,
      });
      if (!socket.isOpen()) return notSent("NOT_CONNECTED", "WhatsApp bağlantısı yok.");

      let contact: Awaited<ReturnType<TextSocket["lookup"]>>;
      try {
        contact = await socket.lookup(to);
      } catch {
        contact = null;
      }
      if (!contact) return notSent("LOOKUP_FAILED", "Numara WhatsApp'ta sorgulanamadı.");
      if (!contact.exists) {
        return {
          status: "failed",
          kind: "recipient",
          code: "NOT_ON_WHATSAPP",
          message: "Bu numara WhatsApp kullanmıyor.",
        };
      }

      const messageId = socket.newMessageId();
      if (!(await confirm(messageId))) return { status: "cancelled" };

      let off = () => {};
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ack = new Promise<SendResult>((resolve) => {
        off = socket.onAck((id, error) => {
          if (id === messageId) resolve(error ? rejected(error) : { status: "sent", messageId });
        });
        timer = setTimeout(
          () =>
            resolve({
              status: "unknown",
              code: "NO_ACK",
              message: "WhatsApp mesajı onaylamadı; gitmiş olabilir.",
            }),
          ackTimeoutMs,
        );
      });
      try {
        await socket.sendText(contact.jid, text, messageId);
        return await ack;
      } catch {
        // Hata sokete yazıldıktan sonra da oluşabilir.
        return {
          status: "unknown",
          code: "SEND_INTERRUPTED",
          message: "Gönderim yarıda kesildi; mesaj gitmiş olabilir.",
        };
      } finally {
        clearTimeout(timer);
        off();
      }
    },
  };
}
