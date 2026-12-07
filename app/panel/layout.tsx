import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { PanelShell } from "@/components/panel/panel-shell";
import { requireOwnedShop } from "@/lib/panel-auth";

export const instant = false;

export default async function PanelLayout({
  children,
}: {
  children: ReactNode;
}) {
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
