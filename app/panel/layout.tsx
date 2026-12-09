import type { ReactNode } from "react";
import { connection } from "next/server";
import { Suspense } from "react";

import { PanelShell } from "@/components/panel/panel-shell";
import { PanelTheme } from "@/components/panel/panel-theme";
import { Toaster } from "@/components/ui/sonner";
import { requirePanelShop } from "@/lib/panel-auth";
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
  if (access.ok) {
    const { data } = await access.supabase
      .from("shop_sites")
      .select("theme, content")
      .eq("shop_id", access.shop.id)
      .maybeSingle();
    theme = parseTheme(data?.theme);
    markUrl = parseSiteContent(data?.content).brand?.markUrl;
  }

  return (
    <PanelTheme theme={theme}>
      <PanelShell
        shopName={access.ok ? access.shop.name : null}
        slug={access.ok ? access.shop.slug : null}
        markUrl={markUrl}
        role={access.ok ? access.role : "staff"}
        shops={
          access.ok
            ? access.memberships.map(({ shop }) => ({ id: shop.id, name: shop.name }))
            : []
        }
        currentShopId={access.ok ? access.shop.id : null}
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
