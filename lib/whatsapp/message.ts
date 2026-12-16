import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";

/** Mesajda kullanılabilen alanlar; hem elle metinde ({ad}) hem Meta şablonunun eşlemesinde. */
export const MESSAGE_FIELDS = [
  { key: "ad", label: "Müşteri adı" },
  { key: "dukkan", label: "Dükkân adı" },
  { key: "tarih", label: "Randevu günü" },
  { key: "saat", label: "Randevu saati" },
  { key: "hizmet", label: "Hizmet" },
] as const;

export type MessageField = (typeof MESSAGE_FIELDS)[number]["key"];
export type MessageValues = Record<MessageField, string>;

const FIELD_KEYS = MESSAGE_FIELDS.map((field) => field.key) as readonly string[];

export const MANUAL_TEMPLATE_MAX = 1000;
export const DEFAULT_MANUAL_TEMPLATE =
  "Merhaba {ad}, {dukkan} randevunuzu hatırlatmak isteriz: {tarih}, saat {saat} ({hizmet}). Gelemeyecekseniz lütfen bize haber verin.";

export function isMessageField(value: unknown): value is MessageField {
  return typeof value === "string" && FIELD_KEYS.includes(value);
}

export function messageValues(input: {
  customerName: string;
  shopName: string;
  serviceName: string | null;
  startsAt: string | Date;
  timeZone: string;
}): MessageValues {
  return {
    ad: input.customerName.trim(),
    dukkan: input.shopName.trim(),
    tarih: formatInTimeZone(input.startsAt, input.timeZone, "d MMMM EEEE", { locale: tr }),
    saat: formatInTimeZone(input.startsAt, input.timeZone, "HH:mm"),
    hizmet: input.serviceName?.trim() || "Randevu",
  };
}

/** Bilinmeyen {alan} olduğu gibi kalır; kaydetmeden önce validateManualTemplate reddeder. */
export function renderManualTemplate(template: string, values: MessageValues): string {
  return template.replace(/\{([^{}]*)\}/g, (match, key: string) =>
    isMessageField(key) ? values[key] : match,
  );
}

export function validateManualTemplate(template: string): string | null {
  const text = template.trim();
  if (!text) return "Mesaj metni gerekli.";
  if (text.length > MANUAL_TEMPLATE_MAX) {
    return `Mesaj en fazla ${MANUAL_TEMPLATE_MAX} karakter olabilir.`;
  }
  const unknown = [...text.matchAll(/\{([^{}]*)\}/g)].find((match) => !isMessageField(match[1]));
  return unknown ? `Bilinmeyen alan: ${unknown[0]}` : null;
}

/** Meta şablonundaki bir değişken: adı ("1" ya da "musteri_adi") ve yerine yazılacak alan. */
export type TemplateVariable = { name: string; field: MessageField };

/** Veritabanındaki jsonb değeri; tanınmayan satırlar atılır. */
export function parseTemplateVariables(value: unknown): TemplateVariable[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): TemplateVariable[] => {
    if (!item || typeof item !== "object") return [];
    const { name, field } = item as { name?: unknown; field?: unknown };
    return typeof name === "string" && isMessageField(field) ? [{ name, field }] : [];
  });
}

/** Meta kuralı: değişkenler ya 1'den başlayan sıralı sayılar ya da adlardır; ikisi karışmaz. */
export function validateTemplateVariables(variables: TemplateVariable[]): string | null {
  const names = variables.map((variable) => variable.name);
  if (new Set(names).size !== names.length) return "Aynı şablon değişkeni iki kez eklenmiş.";

  const numeric = names.filter((name) => /^[1-9]\d*$/.test(name));
  if (numeric.length === 0) {
    return names.every((name) => /^[a-z][a-z0-9_]*$/.test(name))
      ? null
      : "Değişken adı 1, 2, 3 gibi bir sayı ya da küçük harf ve alt çizgiden oluşan bir ad olmalı.";
  }
  if (numeric.length !== names.length) {
    return "Sayılı ve adlı değişkenler birlikte kullanılamaz.";
  }
  return names.every((_, index) => names.includes(String(index + 1)))
    ? null
    : "Sayılı değişkenler 1'den başlamalı ve atlamadan sıralanmalı.";
}

export function validateTemplateName(name: string): string | null {
  if (!name) return "Meta onaylı şablon adı gerekli.";
  return /^[a-z0-9_]{1,512}$/.test(name)
    ? null
    : "Şablon adı yalnızca küçük harf, rakam ve alt çizgi içerebilir.";
}

export function isTemplateLanguage(value: string): boolean {
  return /^[a-z]{2,3}(_[A-Z]{2})?$/.test(value);
}
