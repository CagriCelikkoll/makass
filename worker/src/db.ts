import { createClient } from "@supabase/supabase-js";

import type { SendResult } from "@/lib/whatsapp/provider";

export type Claimed = {
  message_id: string;
  to_phone: string;
  customer_name: string;
  shop_name: string;
  shop_timezone: string;
  service_name: string | null;
  appointment_starts_at: string;
  free_text_template: string;
};

export type ConnectionStatus =
  | "connecting"
  | "pairing"
  | "connected"
  | "reconnecting"
  | "stopped";

export type SessionRow = { t: string; i: string; v: string | null };

/** Servisin bütün veritabanı erişimi: 0010'daki, numara kilidini denetleyen fonksiyonlar. */
export function createDb({ url, key, worker }: { url: string; key: string; worker: string }) {
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      // Yanıtsız istek kilit yenilemeyi durdurmasın.
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15_000) }),
    },
  });

  async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw new Error(`${name}: ${error.message}`);
    return data as T;
  }

  return {
    lease: () =>
      rpc<{ leased_shop_id: string; wanted: "connected" | "removed" }[]>(
        "lease_whatsapp_connections",
        { p_worker: worker },
      ),
    releaseAll: () => rpc<void>("release_whatsapp_leases", { p_worker: worker }),

    shop: (shopId: string) => ({
      setStatus: (
        status: ConnectionStatus,
        { phone = null, reason = null }: { phone?: string | null; reason?: string | null } = {},
      ) =>
        rpc<boolean>("set_whatsapp_connection", {
          p_shop_id: shopId,
          p_worker: worker,
          p_status: status,
          p_phone: phone,
          p_reason: reason,
          p_stop: status === "stopped",
        }),
      setQr: (qr: string, seconds: number) =>
        rpc<boolean>("set_whatsapp_qr", {
          p_shop_id: shopId,
          p_worker: worker,
          p_qr: qr,
          p_seconds: seconds,
        }),

      loadKeys: (type: string, ids: string[]) =>
        rpc<Record<string, string>>("load_whatsapp_session", {
          p_shop_id: shopId,
          p_type: type,
          p_ids: ids,
        }),
      listKeyIds: (type: string) =>
        rpc<string[]>("list_whatsapp_session_ids", { p_shop_id: shopId, p_type: type }),
      saveKeys: (rows: SessionRow[]) =>
        rpc<void>("save_whatsapp_session", { p_shop_id: shopId, p_worker: worker, p_rows: rows }),
      removeSession: (reason: string | null) =>
        rpc<boolean>("remove_whatsapp_session", {
          p_shop_id: shopId,
          p_worker: worker,
          p_reason: reason,
        }),

      claim: async () =>
        (
          await rpc<(Claimed | undefined)[]>("claim_whatsapp_reminder", {
            p_early_minutes: 0,
            p_shop_id: shopId,
            p_worker: worker,
          })
        )[0] ?? null,
      confirm: (messageId: string, providerMessageId: string, body: string) =>
        rpc<boolean>("confirm_whatsapp_reminder", {
          p_message_id: messageId,
          p_worker: worker,
          p_provider_message_id: providerMessageId,
          p_body: body,
        }),
      finish: (messageId: string, result: SendResult) =>
        rpc<void>("finish_whatsapp_reminder", {
          p_message_id: messageId,
          p_status: result.status,
          p_provider_message_id: result.status === "sent" ? result.messageId : null,
          p_error_code: result.status === "sent" ? null : result.code,
          p_error_message: result.status === "sent" ? null : result.message,
          p_retryable: result.status === "failed" && result.kind !== "recipient",
        }),
      setFailure: (failure: { kind: "account" | "rate"; code: string; message: string } | null) =>
        rpc<void>("set_whatsapp_failure", {
          p_shop_id: shopId,
          p_kind: failure?.kind ?? null,
          p_code: failure?.code ?? null,
          p_message: failure?.message ?? null,
        }),
      messageBody: (providerMessageId: string) =>
        rpc<string | null>("get_whatsapp_message_body", {
          p_shop_id: shopId,
          p_provider_message_id: providerMessageId,
        }),
    }),
  };
}

export type Db = ReturnType<typeof createDb>;
export type ShopDb = ReturnType<Db["shop"]>;
