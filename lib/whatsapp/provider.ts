import type { MessageValues, TemplateVariable } from "@/lib/whatsapp/message";

/** Onaylı şablonla gönderilecek tek mesaj. */
export type TemplateMessage = {
  /** E.164 (+905…) */
  to: string;
  templateName: string;
  language: string;
  variables: TemplateVariable[];
  values: MessageValues;
};

/**
 * recipient: bu alıcıya gönderilemedi, yeniden denenmez
 * transient: geçici sunucu hatası, sonra yeniden denenir
 * template:  dükkânın şablon ayarı hatalı
 * rate:      gönderim limiti doldu
 * account:   anahtar, izin, hesap ya da ödeme sorunu
 */
export type FailureKind = "recipient" | "transient" | "template" | "rate" | "account";

export type SendResult =
  | { status: "sent"; messageId: string | null }
  | { status: "failed"; kind: FailureKind; code: string; message: string }
  /** Yanıt alınamadı: mesaj gitmiş olabilir. */
  | { status: "unknown"; code: string; message: string };

/** Otomatik gönderim yalnızca bu arayüzü bilir; başka bir sağlayıcı aynı arayüzle eklenir. */
export interface WhatsAppProvider {
  sendTemplate(message: TemplateMessage): Promise<SendResult>;
}
