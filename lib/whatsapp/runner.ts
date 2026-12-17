import { messageValues, parseTemplateVariables } from "@/lib/whatsapp/message";
import type { SendResult, TemplateProvider } from "@/lib/whatsapp/provider";

/** claim_whatsapp_reminder() satırının Cloud API'nin kullandığı alanları. */
export type ClaimedReminder = {
  message_id: string;
  claimed_shop_id: string;
  to_phone: string;
  customer_name: string;
  shop_name: string;
  shop_timezone: string;
  service_name: string | null;
  appointment_starts_at: string;
  meta_template_name: string;
  meta_template_language: string;
  meta_template_variables: unknown;
};

export type ShopFailure = {
  kind: "account" | "rate" | "template";
  code: string;
  message: string;
};

export interface ReminderStore {
  claim(): Promise<ClaimedReminder | null>;
  finish(messageId: string, result: SendResult): Promise<void>;
  /** Tek dükkânın (şablon hatası) ya da shopId null ise Cloud API kullanan bütün dükkânların arızası. */
  reportFailure(shopId: string | null, failure: ShopFailure): Promise<void>;
  clearFailures(shopId: string): Promise<void>;
}

/** Arıza kaydı açılacak sonuç; tek mesajı ilgilendiren hatalarda null. */
function shopFailure(result: SendResult): ShopFailure | null {
  if (result.status === "sent") return null;
  if (result.status === "unknown") {
    return { kind: "account", code: result.code, message: result.message };
  }
  const { kind, code, message } = result;
  return kind === "account" || kind === "rate" || kind === "template" ? { kind, code, message } : null;
}

/**
 * Gönderilecek randevu kalmayana ya da süre dolana kadar tek tek gönderir.
 * Bekleme, randevu alınmadan önce yapılır: son anda iptal edilen randevuya mesaj gitmez.
 */
export async function runReminders({
  store,
  provider,
  budgetMs,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random = Math.random,
  now = Date.now,
}: {
  store: ReminderStore;
  provider: TemplateProvider;
  budgetMs: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  now?: () => number;
}) {
  const deadline = now() + budgetMs;
  const summary = { sent: 0, failed: 0, unknown: 0, stopped: null as string | null };
  const healthyShops = new Set<string>();

  for (let first = true; ; first = false) {
    if (!first) await sleep(1000 + Math.floor(random() * 2000));
    if (now() >= deadline) {
      summary.stopped = "time";
      return summary;
    }

    const reminder = await store.claim();
    if (!reminder) return summary;

    const result = await provider.send({
      to: reminder.to_phone,
      templateName: reminder.meta_template_name,
      language: reminder.meta_template_language,
      variables: parseTemplateVariables(reminder.meta_template_variables),
      values: messageValues({
        customerName: reminder.customer_name,
        shopName: reminder.shop_name,
        serviceName: reminder.service_name,
        startsAt: reminder.appointment_starts_at,
        timeZone: reminder.shop_timezone,
      }),
    });
    await store.finish(reminder.message_id, result);
    summary[result.status] += 1;

    if (result.status === "sent" && !healthyShops.has(reminder.claimed_shop_id)) {
      healthyShops.add(reminder.claimed_shop_id);
      await store.clearFailures(reminder.claimed_shop_id);
    }

    const failure = shopFailure(result);
    if (!failure) continue;
    if (failure.kind === "template") {
      // Yalnızca bu dükkân durur; veritabanı bir saat boyunca ondan randevu vermez.
      await store.reportFailure(reminder.claimed_shop_id, failure);
      continue;
    }
    await store.reportFailure(null, failure);
    summary.stopped = failure.kind;
    return summary;
  }
}
