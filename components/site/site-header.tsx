"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

export function SiteHeader({
  slug,
  name,
  visible,
}: {
  slug: string;
  name: string;
  visible: {
    about: boolean;
    services: boolean;
    gallery: boolean;
    contact: boolean;
    location: boolean;
  };
}) {
  const [open, setOpen] = useState(false);
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 8,
    () => false,
  );
  const items = [
    { href: "#hikayemiz", label: "Hikayemiz", show: visible.about },
    { href: "#hizmetlerimiz", label: "Hizmetlerimiz", show: visible.services },
    { href: "#galeri", label: "Galeri", show: visible.gallery },
    { href: "#iletisim", label: "İletişim", show: visible.contact },
    // Adres ve çalışma saatleri iletişim bölümündedir.
    { href: "#iletisim", label: "Konum", show: visible.location },
  ].filter((item) => item.show);
  const letter = name.trim().charAt(0).toLocaleUpperCase("tr") || "M";

  return (
    <header
      className={cn(
        "sticky top-0 z-40 -mb-16 border-b transition-colors duration-300",
        scrolled || open
          ? "border-(--site-border) bg-[color-mix(in_srgb,var(--site-bg)_90%,transparent)] backdrop-blur-md"
          : "border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-5">
        <a href="#top" className="flex min-w-0 items-center gap-3">
          <span className="site-display grid size-10 shrink-0 place-items-center rounded-full border border-(--site-brand) text-base text-(--site-brand)">
            {letter}
          </span>
          <span className="truncate text-sm font-medium">{name}</span>
        </a>
        <nav className="ml-auto hidden items-center gap-7 text-sm lg:flex">
          {items.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="text-(--site-muted) transition-colors hover:text-(--site-brand)"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <Link
          href={`/${slug}/randevu`}
          className="site-btn site-btn-primary ml-auto min-h-10 shrink-0 px-4 lg:ml-4"
        >
          Randevu Al
        </Link>
        <button
          type="button"
          className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center lg:hidden"
          aria-expanded={open}
          aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="flex w-5 flex-col gap-1.5">
            <span className="h-px w-full bg-(--site-brand)" />
            <span className="h-px w-full bg-(--site-brand)" />
            <span className="h-px w-full bg-(--site-brand)" />
          </span>
        </button>
      </div>
      {open ? (
        <nav className="absolute inset-x-0 top-full flex flex-col border-y border-(--site-border) bg-(--site-bg) px-5 py-2 lg:hidden">
          {items.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="border-b border-(--site-border) py-4 text-sm transition-colors last:border-b-0 hover:text-(--site-brand)"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
