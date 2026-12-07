import type { ReactNode } from "react";
import { connection } from "next/server";
import { Suspense } from "react";

import { PanelShell } from "@/components/panel/panel-shell";
import { Toaster } from "@/components/ui/sonner";
import { requireOwnedShop } from "@/lib/panel-auth";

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
  const access = await requireOwnedShop();

  return (
    <>
      <PanelShell
        shopName={access.ok ? access.shop.name : null}
        slug={access.ok ? access.shop.slug : null}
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
    </>
  );
}
