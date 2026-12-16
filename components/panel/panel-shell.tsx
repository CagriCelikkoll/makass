"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { signOut } from "@/app/panel/actions";
import { ShopSwitcher, type SwitcherShop } from "@/components/panel/shop-switcher";
import { ShopMark } from "@/components/site/shop-logo";
import { panelTabs, type ShopRole } from "@/lib/panel";
import { cn } from "@/lib/utils";

const subscribeNever = () => () => {};

export function PanelShell({
  shopName,
  slug,
  shareUrl,
  markUrl,
  role,
  shops,
  currentShopId,
  whatsApp,
  children,
}: {
  shopName: string | null;
  slug: string | null;
  /** Sunucunun bildiği tam randevu adresi (özel domain ya da ana adres); yoksa tarayıcının adresi kullanılır. */
  shareUrl: string | null;
  markUrl?: string;
  role: ShopRole;
  shops: SwitcherShop[];
  currentShopId: string | null;
  /** WhatsApp hatırlatması açık: menüde günün listesi görünür. */
  whatsApp: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const origin = useSyncExternalStore(
    subscribeNever,
    () => window.location.origin,
    () => "",
  );
  const [copied, setCopied] = useState(false);

  const bookingUrl = shareUrl ?? (slug && origin ? `${origin}/${slug}` : null);

  async function copyLink() {
    if (!bookingUrl) return;
    await navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[220px_1fr]">
      <aside
        className="hidden border-r md:flex md:flex-col md:gap-8 md:p-5"
        style={{ background: "var(--site-bg)", borderColor: "var(--site-border)" }}
      >
        {currentShopId ? (
          <ShopSwitcher id="shop-switcher-side" shops={shops} currentId={currentShopId} />
        ) : null}
        <div className="flex items-center gap-3">
          <ShopMark name={shopName ?? "M"} markUrl={markUrl} />
          <p className="font-medium">{shopName ?? "Panel"}</p>
        </div>
        <PanelNav
          pathname={pathname}
          role={role}
          whatsApp={whatsApp}
          className="flex flex-col gap-1"
        />
      </aside>
      <div className="flex min-h-dvh flex-col">
        <header
          className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: "var(--site-border)" }}
        >
          <div className="flex w-full min-w-0 items-center gap-3 md:hidden">
            <ShopMark name={shopName ?? "M"} markUrl={markUrl} />
            <p className="truncate font-medium">{shopName ?? "Panel"}</p>
          </div>
          {currentShopId ? (
            <ShopSwitcher
              id="shop-switcher-top"
              shops={shops}
              currentId={currentShopId}
              className="w-full md:hidden"
            />
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {bookingUrl ? (
              <>
                <button type="button" className="site-btn site-btn-secondary h-11 px-3" onClick={copyLink}>
                  {copied ? "Kopyalandı" : "Randevu linkim"}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Randevu almak için: ${bookingUrl}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="site-btn site-btn-secondary h-11 px-3"
                >
                  Paylaş
                </a>
              </>
            ) : null}
            <form action={signOut}>
              <button
                type="submit"
                className="h-11 px-2 text-sm underline-offset-4 hover:underline"
                style={{ color: "var(--site-muted)" }}
              >
                Çıkış yap
              </button>
            </form>
          </div>
        </header>
        <div className="flex-1 px-4 py-4 pb-24 md:pb-6">{children}</div>
        <nav
          className={cn(
            "fixed inset-x-0 bottom-0 z-30 grid border-t md:hidden",
            whatsApp ? "grid-cols-4" : "grid-cols-3",
          )}
          style={{ background: "var(--site-bg)", borderColor: "var(--site-border)" }}
        >
          <PanelNav pathname={pathname} role={role} whatsApp={whatsApp} className="contents" />
        </nav>
      </div>
    </div>
  );
}

function PanelNav({
  pathname,
  role,
  whatsApp,
  className,
}: {
  pathname: string;
  role: ShopRole;
  whatsApp: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      {panelTabs(role, whatsApp).map((tab) => {
        const active =
          tab.href === "/panel"
            ? pathname === "/panel"
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "flex h-14 items-center justify-center border-t-2 border-transparent text-sm md:h-11 md:justify-start md:border-t-0 md:border-l-2 md:px-3",
            )}
            style={{
              color: active ? "var(--site-brand)" : "var(--site-muted)",
              borderColor: active ? "var(--site-brand)" : "transparent",
            }}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
