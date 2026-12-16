import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { cronEarlyMinutes } from "@/lib/whatsapp/schedule";
import type { ClaimedReminder, ReminderStore } from "@/lib/whatsapp/runner";

export function createReminderStore(): ReminderStore {
  const supabase = createServiceClient();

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
      let shopIds = shopId ? [shopId] : [];
      if (!shopId) {
        const { data, error } = await supabase
          .from("whatsapp_settings")
          .select("shop_id")
          .eq("mode", "auto");
        if (error) throw error;
        shopIds = data.map((row) => row.shop_id as string);
      }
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
      // Başarılı gönderim hesabın çalıştığını gösterir: hesap arızası bütün dükkânlarda kapanır.
      const { error } = await supabase
        .from("whatsapp_failures")
        .delete()
        .or(`shop_id.eq.${shopId},kind.in.(account,rate)`);
      if (error) throw error;
    },
  };
}
