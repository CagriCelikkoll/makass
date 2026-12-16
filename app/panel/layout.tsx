import type { ReactNode } from "react";
import { connection } from "next/server";
import { Suspense } from "react";

import { PanelShell } from "@/components/panel/panel-shell";
import { PanelTheme } from "@/components/panel/panel-theme";
import { Toaster } from "@/components/ui/sonner";
import { configuredMainUrl } from "@/lib/custom-domain";
import { requirePanelShop } from "@/lib/panel-auth";
import { shopPublicUrls } from "@/lib/shop-urls";
import { DEFAULT_THEME, parseSiteContent, parseTheme, type SiteTheme } from "@/lib/site-schema";

export const instant = false;

export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <p className="px-4 py-6 text-sm text-muted-foreground">Yükleniyor…</p>
      }
    >
      <PanelFrame>{children}</PanelFrame>
    </Suspense>
  );
}

async function PanelFrame({ children }: { children: ReactNode }) {
  await connection();
  const access = await requirePanelShop();
  let theme: SiteTheme = { ...DEFAULT_THEME };
  let markUrl: string | undefined;
  let shareUrl: string | null = null;
  let whatsApp = false;
  if (access.ok) {
    const [{ data }, domainResult, whatsAppResult] = await Promise.all([
      access.supabase
        .from("shop_sites")
        .select("theme, content")
        .eq("shop_id", access.shop.id)
        .maybeSingle(),
      // Ayrı sorgu: 0007 çalışmadıysa sütun yoktur, panel yine açılır.
      access.supabase
        .from("shops")
        .select("custom_domain")
        .eq("id", access.shop.id)
        .maybeSingle(),
      // 0008 çalışmadıysa tablo yoktur; sekme görünmez.
      access.supabase
        .from("whatsapp_settings")
        .select("mode")
        .eq("shop_id", access.shop.id)
        .maybeSingle(),
    ]);
    theme = parseTheme(data?.theme);
    markUrl = parseSiteContent(data?.content).brand?.markUrl;
    whatsApp = (whatsAppResult.data?.mode ?? "off") !== "off";
    const customDomain = domainResult.error
      ? null
      : ((domainResult.data as { custom_domain: string | null } | null)?.custom_domain ?? null);
    const mainUrl = configuredMainUrl();
    if (customDomain) {
      shareUrl = shopPublicUrls(access.shop.slug, customDomain, "").booking;
    } else if (mainUrl) {
      shareUrl = shopPublicUrls(access.shop.slug, null, mainUrl).home;
    }
  }

  return (
    <PanelTheme theme={theme}>
      <PanelShell
        shopName={access.ok ? access.shop.name : null}
        slug={access.ok ? access.shop.slug : null}
        shareUrl={shareUrl}
        markUrl={markUrl}
        role={access.ok ? access.role : "staff"}
        shops={
          access.ok
            ? access.memberships.map(({ shop }) => ({ id: shop.id, name: shop.name }))
            : []
        }
        currentShopId={access.ok ? access.shop.id : null}
        whatsApp={whatsApp}
      >
        {access.ok ? (
          children
        ) : (
          <p className="text-sm">
            {access.reason === "auth"
              ? "Oturum bulunamadı."
              : "Hesabınıza bağlı dükkân bulunamadı"}
          </p>
        )}
      </PanelShell>
      <Toaster />
    </PanelTheme>
  );
}
