import type { MessageValues, TemplateVariable } from "@/lib/whatsapp/message";

/** Meta onaylı şablonla gönderilecek tek mesaj (Cloud API). */
export type TemplateMessage = {
  /** E.164 (+905…) */
  to: string;
  templateName: string;
  language: string;
  variables: TemplateVariable[];
  values: MessageValues;
};

/** Serbest metinle gönderilecek tek mesaj (Baileys, dükkânın kendi numarası). */
export type TextMessage = {
  /** E.164 (+905…) */
  to: string;
  text: string;
  /** Göndermeden hemen önce çağrılır; false dönerse (ör. randevu iptal edildi) mesaj gönderilmez. */
  confirm(messageId: string): Promise<boolean>;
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
export interface WhatsAppProvider<Message, Result = SendResult> {
  send(message: Message): Promise<Result>;
}

/** Cloud API: Vercel Cron gönderir (lib/whatsapp/cloud-api.ts). */
export type TemplateProvider = WhatsAppProvider<TemplateMessage>;

/** Baileys: sürekli çalışan servis gönderir (worker/src/baileys-provider.ts). */
export type TextProvider = WhatsAppProvider<TextMessage, SendResult | { status: "cancelled" }>;
