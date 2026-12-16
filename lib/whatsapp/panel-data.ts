import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";

import { requirePanelShop } from "@/lib/panel-auth";
import type { PanelAppointment } from "@/lib/panel-data";
import { toWhatsAppHref } from "@/lib/phone";
import type { WhatsAppMessageStatus, WhatsAppMode, WhatsAppSettings } from "@/lib/types";
import { whatsAppConfig } from "@/lib/whatsapp/config";
import {
  DEFAULT_MANUAL_TEMPLATE,
  messageValues,
  parseTemplateVariables,
  renderManualTemplate,
  type TemplateVariable,
} from "@/lib/whatsapp/message";
import { dailyRunWindow } from "@/lib/whatsapp/schedule";

const SETTINGS_COLUMNS =
  "shop_id, mode, daily_limit, send_from, send_until, remind_before_hours, manual_template, template_name, template_language, template_variables, updated_at";

export type AppointmentReminder = {
  /** wa.me bağlantısı; hatırlatılamayan (geçmiş, iptal, telefonsuz) randevuda null. */
  href: string | null;
  note: string | null;
  failed: boolean;
};

export type WhatsAppDay = {
  warning: string | null;
  reminders: Record<string, AppointmentReminder>;
};

export type WhatsAppSettingsForm = {
  mode: WhatsAppMode;
  dailyLimit: number;
  sendFrom: string;
  sendUntil: string;
  remindBeforeHours: number;
  manualTemplate: string;
  templateName: string;
  templateLanguage: string;
  templateVariables: TemplateVariable[];
};

type Access = Extract<Awaited<ReturnType<typeof requirePanelShop>>, { ok: true }>;

type Failure = {
  kind: string;
  error_code: string | null;
  error_message: string | null;
  occurred_at: string;
};

const FAILURE_REASONS: Record<string, string> = {
  account: "WhatsApp bağlantısı kurulamadı.",
  rate: "WhatsApp gönderim limiti doldu.",
  template: "Mesaj şablonu ayarları hatalı.",
};

async function loadSettings(access: Access) {
  const { data, error } = await access.supabase
    .from("whatsapp_settings")
    .select(SETTINGS_COLUMNS)
    .eq("shop_id", access.shop.id)
    .maybeSingle();
  return { settings: data as WhatsAppSettings | null, error };
}

/** Otomatik mod seçiliyken gönderimi durduran sorun; yoksa null. */
async function autoProblem(access: Access, settings: WhatsAppSettings) {
  if (settings.mode !== "auto") return null;
  if (!whatsAppConfig()) {
    return { reason: "Sunucuda WhatsApp API bilgileri eksik.", detail: null };
  }

  const { data } = await access.supabase
    .from("whatsapp_failures")
    .select("kind, error_code, error_message, occurred_at")
    .eq("shop_id", access.shop.id)
    .maybeSingle();
  const failure = data as Failure | null;
  // Arızadan sonra ayar değiştiyse sonraki denemeye kadar uyarı gösterilmez.
  if (!failure || Date.parse(failure.occurred_at) < Date.parse(settings.updated_at)) return null;
  return {
    reason: FAILURE_REASONS[failure.kind] ?? FAILURE_REASONS.account,
    detail: [failure.error_code, failure.error_message].filter(Boolean).join(": ") || null,
  };
}

type MessageRow = {
  appointment_id: string;
  channel: "manual" | "auto";
  status: WhatsAppMessageStatus;
  created_at: string;
};

function reminderNote(rows: MessageRow[], timeZone: string) {
  const done = rows.filter((row) => row.status === "opened" || row.status === "sent").at(-1);
  if (done) {
    const at = formatInTimeZone(done.created_at, timeZone, "d MMM HH:mm", { locale: tr });
    return {
      note:
        done.channel === "manual"
          ? `WhatsApp'tan hatırlatıldı · ${at}`
          : `Otomatik hatırlatma gönderildi · ${at}`,
      failed: false,
    };
  }
  const last = rows.at(-1);
  if (last?.status === "failed") {
    return { note: "Otomatik hatırlatma gönderilemedi.", failed: true };
  }
  if (last?.status === "unknown") {
    return { note: "Otomatik hatırlatmanın gidip gitmediği bilinmiyor.", failed: true };
  }
  return { note: null, failed: false };
}

/** Günün randevuları için hatırlatma bağlantıları ve kayıtları. 0008 çalışmadıysa mod kapalı sayılır. */
export async function loadWhatsAppDay(appointments: PanelAppointment[]): Promise<WhatsAppDay> {
  const off: WhatsAppDay = { warning: null, reminders: {} };
  const access = await requirePanelShop();
  if (!access.ok) return off;

  const { settings } = await loadSettings(access);
  if (!settings || settings.mode === "off") return off;

  const ids = appointments.map((appointment) => appointment.id);
  const [problem, messages] = await Promise.all([
    autoProblem(access, settings),
    ids.length > 0
      ? access.supabase
          .from("whatsapp_messages")
          .select("appointment_id, channel, status, created_at")
          .in("appointment_id", ids)
          .order("created_at")
      : null,
  ]);
  const rows = (messages?.data ?? []) as MessageRow[];
  const now = Date.now();
  const { name: shopName, timezone: timeZone } = access.shop;

  const reminders = Object.fromEntries(
    appointments.map((appointment): [string, AppointmentReminder] => {
      const remindable =
        appointment.status === "confirmed" && Date.parse(appointment.startsAt) > now;
      const text = renderManualTemplate(
        settings.manual_template,
        messageValues({
          customerName: appointment.firstName,
          shopName,
          serviceName: appointment.serviceName,
          startsAt: appointment.startsAt,
          timeZone,
        }),
      );
      return [
        appointment.id,
        {
          href: remindable && appointment.phone ? toWhatsAppHref(appointment.phone, text) : null,
          ...reminderNote(
            rows.filter((row) => row.appointment_id === appointment.id),
            timeZone,
          ),
        },
      ];
    }),
  );

  return {
    warning: problem
      ? `Otomatik WhatsApp hatırlatması çalışmıyor: ${problem.reason} Müşterilere elle hatırlatın.`
      : null,
    reminders,
  };
}

export async function loadWhatsAppSettings() {
  const access = await requirePanelShop();
  if (!access.ok) return access;

  const { settings, error } = await loadSettings(access);
  const form: WhatsAppSettingsForm = {
    mode: settings?.mode ?? "off",
    dailyLimit: settings?.daily_limit ?? 30,
    sendFrom: settings?.send_from.slice(0, 5) ?? "10:00",
    sendUntil: settings?.send_until.slice(0, 5) ?? "20:00",
    remindBeforeHours: settings?.remind_before_hours ?? 24,
    manualTemplate: settings?.manual_template ?? DEFAULT_MANUAL_TEMPLATE,
    templateName: settings?.template_name ?? "",
    templateLanguage: settings?.template_language ?? "tr",
    templateVariables: parseTemplateVariables(settings?.template_variables),
  };

  return {
    ok: true as const,
    role: access.role,
    available: !error,
    form,
    configured: whatsAppConfig() !== null,
    problem: settings ? await autoProblem(access, settings) : null,
    daily: dailyRunWindow(access.shop.timezone, new Date()),
    preview: messageValues({
      customerName: "Ahmet",
      shopName: access.shop.name,
      serviceName: "Saç",
      // Yarın, tam saat.
      startsAt: new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 24 * 3_600_000),
      timeZone: access.shop.timezone,
    }),
  };
}
