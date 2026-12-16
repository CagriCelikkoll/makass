import "server-only";

import type { CloudApiConfig } from "@/lib/whatsapp/cloud-api";

/** Otomatik gönderimin ortam değişkenleri. Biri eksikse otomatik mod kapalıdır (null). */
export function whatsAppConfig(): CloudApiConfig | null {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!accessToken || !phoneNumberId || !/^\d+$/.test(phoneNumberId)) return null;
  if (!process.env.CRON_SECRET || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return { accessToken, phoneNumberId };
}
