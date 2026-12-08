"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { signOut } from "@/app/panel/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/panel", label: "Randevular" },
  { href: "/panel/kapat", label: "Saat Kapat" },
  { href: "/panel/ayarlar", label: "Ayarlar" },
];

const subscribeNever = () => () => {};

export function PanelShell({
  shopName,
  slug,
  children,
}: {
  shopName: string | null;
  slug: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const origin = useSyncExternalStore(
    subscribeNever,
    () => window.location.origin,
    () => "",
  );
  const [copied, setCopied] = useState(false);

  const bookingUrl = slug && origin ? `${origin}/${slug}` : null;

  async function copyLink() {
    if (!bookingUrl) return;
    await navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[220px_1fr]">
      <aside className="hidden border-r md:flex md:flex-col md:gap-6 md:p-4">
        <div>
          <p className="text-sm text-muted-foreground">MakaSs</p>
          <p className="font-semibold">{shopName ?? "Panel"}</p>
        </div>
        <PanelNav pathname={pathname} className="flex flex-col gap-1" />
      </aside>
      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <p className="truncate text-base font-semibold">
            {shopName ?? "Panel"}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {bookingUrl ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10"
                  onClick={copyLink}
                >
                  {copied ? "Kopyalandı" : "Randevu linkim"}
                </Button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Randevu almak için: ${bookingUrl}`)}`}
                  className="inline-flex h-10 items-center rounded-lg border px-3 text-sm"
                >
                  Paylaş
                </a>
              </>
            ) : null}
            <form action={signOut}>
              <Button type="submit" variant="ghost" className="h-10">
                Çıkış yap
              </Button>
            </form>
          </div>
        </header>
        <div className="flex-1 px-4 py-4 pb-24 md:pb-6">{children}</div>
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t bg-background md:hidden">
          <PanelNav pathname={pathname} className="contents" />
        </nav>
      </div>
    </div>
  );
}

function PanelNav({
  pathname,
  className,
}: {
  pathname: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {tabs.map((tab) => {
        const active =
          tab.href === "/panel"
            ? pathname === "/panel"
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "flex h-14 items-center justify-center text-sm md:h-10 md:justify-start md:rounded-lg md:px-3",
              active && "font-semibold md:bg-muted",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
