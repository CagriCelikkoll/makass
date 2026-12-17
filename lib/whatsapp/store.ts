import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { cronEarlyMinutes } from "@/lib/whatsapp/schedule";
import type { ClaimedReminder, ReminderStore } from "@/lib/whatsapp/runner";

/** Cloud API'nin (Vercel Cron) kayıtları; Baileys kullanan dükkânlara dokunmaz. */
export function createReminderStore(): ReminderStore {
  const supabase = createServiceClient();

  async function cloudShopIds() {
    const { data, error } = await supabase
      .from("whatsapp_settings")
      .select("shop_id")
      .eq("mode", "auto")
      .eq("provider", "cloud");
    if (error) throw error;
    return data.map((row) => row.shop_id as string);
  }

  return {
    async claim() {
      const { data, error } = await supabase.rpc("claim_whatsapp_reminder", {
        p_early_minutes: cronEarlyMinutes(),
      });
      if (error) throw error;
      return (data as ClaimedReminder[] | null)?.[0] ?? null;
    },

    async finish(messageId, result) {
      const { error } = await supabase.rpc("finish_whatsapp_reminder", {
        p_message_id: messageId,
        p_status: result.status,
        p_provider_message_id: result.status === "sent" ? result.messageId : null,
        p_error_code: result.status === "sent" ? null : result.code,
        p_error_message: result.status === "sent" ? null : result.message,
        p_retryable: result.status === "failed" && result.kind !== "recipient",
      });
      if (error) throw error;
    },

    async reportFailure(shopId, failure) {
      const shopIds = shopId ? [shopId] : await cloudShopIds();
      const { error } = await supabase.from("whatsapp_failures").upsert(
        shopIds.map((id) => ({
          shop_id: id,
          kind: failure.kind,
          error_code: failure.code,
          error_message: failure.message.slice(0, 500),
          occurred_at: new Date().toISOString(),
        })),
      );
      if (error) throw error;
    },

    async clearFailures(shopId) {
      const own = await supabase.from("whatsapp_failures").delete().eq("shop_id", shopId);
      if (own.error) throw own.error;
      // Başarılı gönderim ortak hesabın çalıştığını gösterir: hesap arızası öteki dükkânlarda da kapanır.
      const shared = await supabase
        .from("whatsapp_failures")
        .delete()
        .in("shop_id", await cloudShopIds())
        .in("kind", ["account", "rate"]);
      if (shared.error) throw shared.error;
    },
  };
}
