import { connection } from "next/server";
import { cookies } from "next/headers";

import { choosePanelShop, PANEL_SHOP_COOKIE, type ShopRole } from "@/lib/panel";
import { createClient } from "@/lib/supabase/server";

export type PanelShop = {
  id: string;
  slug: string;
  name: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  slot_step_minutes: number;
  booking_window_days: number;
  min_notice_minutes: number;
  /** Bitmiş randevunun kaç gün sonra silineceği; null = otomatik silme kapalı. */
  retention_days: number | null;
  is_active: boolean;
};

export type PanelMembership = {
  role: ShopRole;
  shop: PanelShop;
};

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type PanelAccess = {
  ok: true;
  supabase: SupabaseServerClient;
  userId: string;
  shop: PanelShop;
  role: ShopRole;
  /** Kullanıcının üyesi olduğu bütün dükkânlar (seçici için). */
  memberships: PanelMembership[];
};

/**
 * Giriş yapan kullanıcının seçili dükkânı ve oradaki rolü.
 * Dükkânlar shop_members'tan gelir; çerezdeki seçim yalnızca bu listede varsa geçerlidir.
 */
export async function requirePanelShop(): Promise<
  PanelAccess | { ok: false; reason: "auth" | "shop" }
> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) return { ok: false, reason: "auth" };

  const { data: rows, error: memberError } = await supabase
    .from("shop_members")
    .select(
      "role, shops(id, slug, name, phone, address, timezone, slot_step_minutes, booking_window_days, min_notice_minutes, retention_days, is_active)",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (memberError) return { ok: false, reason: "shop" };

  const memberships = (rows ?? []).flatMap((row): PanelMembership[] => {
    const shop = (Array.isArray(row.shops) ? row.shops[0] : row.shops) as
      | PanelShop
      | null
      | undefined;
    if (!shop || (row.role !== "owner" && row.role !== "staff")) return [];
    return [{ role: row.role, shop }];
  });

  const cookieStore = await cookies();
  const selected = choosePanelShop(
    memberships,
    cookieStore.get(PANEL_SHOP_COOKIE)?.value,
  );
  if (!selected) return { ok: false, reason: "shop" };

  return {
    ok: true,
    supabase,
    userId,
    shop: selected.shop,
    role: selected.role,
    memberships,
  };
}

/** Ayarlar gibi yalnızca owner'ın yapabileceği işler için. */
export async function requireShopOwner() {
  const access = await requirePanelShop();
  if (!access.ok || access.role !== "owner") return null;
  return access;
}
