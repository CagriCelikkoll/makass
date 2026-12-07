import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

export type OwnedShop = {
  id: string;
  slug: string;
  name: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  slot_step_minutes: number;
  booking_window_days: number;
  min_notice_minutes: number;
  is_active: boolean;
};

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function requireOwnedShop(): Promise<
  | {
      ok: true;
      supabase: SupabaseServerClient;
      userId: string;
      shop: OwnedShop;
    }
  | { ok: false; reason: "auth" | "shop" }
> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) return { ok: false, reason: "auth" };

  const { data: shops, error: shopError } = await supabase
    .from("shops")
    .select(
      "id, slug, name, phone, address, timezone, slot_step_minutes, booking_window_days, min_notice_minutes, is_active",
    )
    .eq("owner_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);

  const shop = shops?.[0];
  if (shopError || !shop) return { ok: false, reason: "shop" };

  return { ok: true, supabase, userId, shop };
}
