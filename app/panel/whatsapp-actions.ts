"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requirePanelShop, requireShopOwner } from "@/lib/panel-auth";
import { whatsAppConfig } from "@/lib/whatsapp/config";
import {
  isMessageField,
  isTemplateLanguage,
  validateManualTemplate,
  validateTemplateName,
  validateTemplateVariables,
  type MessageField,
} from "@/lib/whatsapp/message";
import type { WhatsAppSettingsForm } from "@/lib/whatsapp/panel-data";
import {
  dailyRunWindow,
  REMIND_BEFORE_MAX,
  REMIND_BEFORE_MIN,
  scheduleProblem,
} from "@/lib/whatsapp/schedule";

const GENERIC = "İşlem tamamlanamadı. Lütfen tekrar deneyin.";
const LIMIT = "Günlük limit 1 ile 200 arasında olmalı.";
const REMIND_BEFORE = "Hatırlatma zamanı randevudan 30 dakika ile 3 gün önce arasında olmalı.";
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Saat seçin.");

const settingsSchema = z.object({
  mode: z.enum(["off", "manual", "auto"]),
  dailyLimit: z.number(LIMIT).int(LIMIT).min(1, LIMIT).max(200, LIMIT),
  sendFrom: clock,
  sendUntil: clock,
  remindBeforeMinutes: z
    .number(REMIND_BEFORE)
    .int(REMIND_BEFORE)
    .min(REMIND_BEFORE_MIN, REMIND_BEFORE)
    .max(REMIND_BEFORE_MAX, REMIND_BEFORE),
  manualTemplate: z.string().trim(),
  templateName: z.string().trim(),
  templateLanguage: z.string().trim(),
  templateVariables: z
    .array(
      z.object({
        name: z.string().trim(),
        field: z.custom<MessageField>(isMessageField, "Değişken için bir alan seçin."),
      }),
    )
    .max(20, "En fazla 20 değişken eklenebilir."),
});

/** WhatsApp ayarları (yalnızca owner). Otomatik mod, sunucuda API bilgileri yoksa kabul edilmez. */
export async function updateWhatsAppSettings(input: WhatsAppSettingsForm) {
  const access = await requireShopOwner();
  const parsed = settingsSchema.safeParse(input);
  if (!access || !parsed.success) {
    return {
      ok: false as const,
      message: parsed.success ? GENERIC : (parsed.error.issues[0]?.message ?? GENERIC),
    };
  }

  const data = parsed.data;
  const auto = data.mode === "auto";
  if (auto && !whatsAppConfig()) {
    return {
      ok: false as const,
      message: "Sunucuda WhatsApp API bilgileri eksik; otomatik mod seçilemez.",
    };
  }

  const problem =
    validateManualTemplate(data.manualTemplate) ??
    (data.sendUntil <= data.sendFrom ? "Gönderim bitişi başlangıçtan sonra olmalı." : null) ??
    (auto || data.templateName ? validateTemplateName(data.templateName) : null) ??
    (isTemplateLanguage(data.templateLanguage) ? null : "Şablon dili tr ya da en_US biçiminde olmalı.") ??
    validateTemplateVariables(data.templateVariables) ??
    (auto ? scheduleProblem(data, dailyRunWindow(access.shop.timezone, new Date())) : null);
  if (problem) return { ok: false as const, message: problem };

  const { error } = await access.supabase.from("whatsapp_settings").upsert({
    shop_id: access.shop.id,
    mode: data.mode,
    daily_limit: data.dailyLimit,
    send_from: data.sendFrom,
    send_until: data.sendUntil,
    remind_before_minutes: data.remindBeforeMinutes,
    manual_template: data.manualTemplate,
    template_name: data.templateName || null,
    template_language: data.templateLanguage,
    template_variables: data.templateVariables,
  });
  if (error) return { ok: false as const, message: GENERIC };

  // Menüdeki WhatsApp sekmesi de moda bağlıdır.
  revalidatePath("/panel", "layout");
  return { ok: true as const };
}

/** "WhatsApp'tan hatırlat": WhatsApp'ın açıldığını kaydeder (owner ve staff). */
export async function recordManualReminder(appointmentId: string) {
  const access = await requirePanelShop();
  if (!access.ok || !z.uuid().safeParse(appointmentId).success) {
    return { ok: false as const, message: GENERIC };
  }

  const { data: row } = await access.supabase
    .from("appointments")
    .select("id, phone")
    .eq("id", appointmentId)
    .eq("shop_id", access.shop.id)
    .maybeSingle();
  if (!row?.phone) return { ok: false as const, message: "Bu kayıt bulunamadı." };

  const { error } = await access.supabase.from("whatsapp_messages").insert({
    shop_id: access.shop.id,
    appointment_id: row.id,
    phone: row.phone,
    channel: "manual",
    status: "opened",
    created_by: access.userId,
  });
  if (error) return { ok: false as const, message: "Hatırlatma kaydedilemedi." };

  revalidatePath("/panel");
  revalidatePath("/panel/whatsapp");
  return { ok: true as const };
}
