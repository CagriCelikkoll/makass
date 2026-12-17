import { formatInTimeZone } from "date-fns-tz";
import { tr } from "date-fns/locale";

import { shopToday } from "@/lib/booking-days";
import { requirePanelShop } from "@/lib/panel-auth";
import { dayBounds, serviceName, type PanelAppointment } from "@/lib/panel-data";
import { toWhatsAppHref } from "@/lib/phone";
import type {
  WhatsAppMessageStatus,
  WhatsAppMode,
  WhatsAppProviderName,
  WhatsAppSettings,
} from "@/lib/types";
import { whatsAppConfig } from "@/lib/whatsapp/config";
import {
  connectionView,
  type ConnectionView,
  type WhatsAppConnectionRow,
} from "@/lib/whatsapp/connection";
import {
  DEFAULT_MANUAL_TEMPLATE,
  messageValues,
  parseTemplateVariables,
  renderManualTemplate,
  type TemplateVariable,
} from "@/lib/whatsapp/message";
import {
  reminderState,
  type ReminderMessage,
  type ReminderState,
} from "@/lib/whatsapp/reminder-state";
import { dailyRunWindow } from "@/lib/whatsapp/schedule";

const SETTINGS_COLUMNS =
  "shop_id, mode, provider, daily_limit, send_from, send_until, remind_before_minutes, manual_template, template_name, template_language, template_variables, updated_at";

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
  provider: WhatsAppProviderName;
  dailyLimit: number;
  sendFrom: string;
  sendUntil: string;
  remindBeforeMinutes: number;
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

export async function loadConnection(access: Access): Promise<ConnectionView> {
  const { data } = await access.supabase
    .from("whatsapp_connections")
    .select("desired, status, phone, reason, requested_at, lease_until")
    .eq("shop_id", access.shop.id)
    .maybeSingle();
  return connectionView(data as WhatsAppConnectionRow | null, new Date());
}

/** Otomatik mod seçiliyken gönderimi durduran sorun; yoksa null. */
async function autoProblem(access: Access, settings: WhatsAppSettings) {
  if (settings.mode !== "auto") return null;
  const baileys = settings.provider === "baileys";
  if (baileys) {
    const { problem } = await loadConnection(access);
    if (problem) return { reason: problem, detail: null };
  } else if (!whatsAppConfig()) {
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
    reason: baileys
      ? "WhatsApp son mesajları kabul etmedi; gönderime bir saat ara verildi."
      : (FAILURE_REASONS[failure.kind] ?? FAILURE_REASONS.account),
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

export type WhatsAppListItem = {
  id: string;
  name: string;
  startLabel: string;
  serviceName: string | null;
  status: ReminderState["status"];
  reason: string | null;
  /** Hatırlatma zamanı: "14:30", başka gündeyse "16 Ara 14:30"; günlük cron'da "12:00–13:00". */
  plannedLabel: string;
  /** Mesajın gittiği ya da WhatsApp'ın açıldığı zaman. */
  doneLabel: string | null;
  canRemind: boolean;
  href: string | null;
  message: string;
};

/** "Bugünün WhatsApp listesi": dükkân gününün iptal edilmemiş randevuları ve hatırlatma durumları. */
export async function loadWhatsAppList() {
  const access = await requirePanelShop();
  if (!access.ok) return access;

  const { name: shopName, timezone: timeZone } = access.shop;
  const now = new Date();
  const today = shopToday(now, timeZone);
  const base = {
    ok: true as const,
    role: access.role,
    heading: formatInTimeZone(now, timeZone, "d MMMM EEEE", { locale: tr }),
  };

  const { settings, error: settingsError } = await loadSettings(access);
  if (settingsError) return { ...base, state: "error" as const };
  if (!settings || settings.mode === "off") return { ...base, state: "off" as const };
  const mode = settings.mode;

  const { from, to } = dayBounds(today, timeZone);
  const [problem, usage, appointments] = await Promise.all([
    autoProblem(access, settings),
    access.supabase
      .from("whatsapp_daily_usage")
      .select("sent_count")
      .eq("shop_id", access.shop.id)
      .eq("day", today)
      .maybeSingle(),
    access.supabase
      .from("appointments")
      .select("id, first_name, last_name, phone, starts_at, created_at, status, services(name)")
      .eq("shop_id", access.shop.id)
      .neq("status", "cancelled")
      .gte("starts_at", from.toISOString())
      .lt("starts_at", to.toISOString())
      .order("starts_at"),
  ]);
  const ids = (appointments.data ?? []).map((row) => row.id as string);
  const messages =
    ids.length > 0
      ? await access.supabase
          .from("whatsapp_messages")
          .select("appointment_id, channel, status, error_message, created_at")
          .in("appointment_id", ids)
          .order("created_at")
      : null;
  // Kayıtlar okunamadan "bekliyor" yazmak ikinci kez hatırlatmaya yol açar.
  if (appointments.error || messages?.error) return { ...base, state: "error" as const };
  const rows = (messages?.data ?? []) as (ReminderMessage & { appointment_id: string })[];

  const sentCount = usage.data?.sent_count ?? 0;
  const limitReached = mode === "auto" && sentCount >= settings.daily_limit;
  const daily =
    mode === "auto" && settings.provider === "cloud" ? dailyRunWindow(timeZone, now) : null;
  const label = (at: string | Date) =>
    formatInTimeZone(at, timeZone, shopToday(new Date(at), timeZone) === today ? "HH:mm" : "d MMM HH:mm", {
      locale: tr,
    });

  const items = (appointments.data ?? []).map((row): WhatsAppListItem => {
    const service = serviceName(row.services);
    const state = reminderState({
      appointment: {
        startsAt: row.starts_at,
        createdAt: row.created_at,
        phone: row.phone,
        status: row.status,
      },
      messages: rows.filter((message) => message.appointment_id === row.id),
      settings: {
        mode,
        remindBeforeMinutes: settings.remind_before_minutes,
        sendFrom: settings.send_from.slice(0, 5),
        sendUntil: settings.send_until.slice(0, 5),
      },
      autoStopped: problem !== null || limitReached,
      timeZone,
      daily,
      now,
    });
    const message = renderManualTemplate(
      settings.manual_template,
      messageValues({
        customerName: row.first_name,
        shopName,
        serviceName: service,
        startsAt: row.starts_at,
        timeZone,
      }),
    );
    return {
      id: row.id,
      name: [row.first_name, row.last_name].filter(Boolean).join(" "),
      startLabel: formatInTimeZone(row.starts_at, timeZone, "HH:mm"),
      serviceName: service,
      status: state.status,
      reason: state.reason,
      plannedLabel:
        daily && state.status !== "skipped"
          ? `${label(state.plannedAt)}–${daily.until}`
          : label(state.plannedAt),
      doneLabel: state.doneAt ? label(state.doneAt) : null,
      canRemind: state.canRemind,
      href: state.canRemind && row.phone ? toWhatsAppHref(row.phone, message) : null,
      message,
    };
  });

  return {
    ...base,
    state: "ready" as const,
    mode,
    sentCount,
    dailyLimit: settings.daily_limit,
    warning: problem
      ? `Otomatik gönderim çalışmıyor: ${problem.reason} Müşterilere listeden elle hatırlatın.`
      : limitReached
        ? "Bugünkü otomatik mesaj limiti doldu. Kalan müşterilere listeden elle hatırlatın."
        : null,
    items,
  };
}

export async function loadWhatsAppSettings() {
  const access = await requirePanelShop();
  if (!access.ok) return access;

  const { settings, error } = await loadSettings(access);
  const form: WhatsAppSettingsForm = {
    mode: settings?.mode ?? "off",
    provider: settings?.provider ?? "baileys",
    dailyLimit: settings?.daily_limit ?? 30,
    sendFrom: settings?.send_from.slice(0, 5) ?? "10:00",
    sendUntil: settings?.send_until.slice(0, 5) ?? "20:00",
    remindBeforeMinutes: settings?.remind_before_minutes ?? 24 * 60,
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
    connection: await loadConnection(access),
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
