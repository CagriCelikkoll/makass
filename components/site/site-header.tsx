"use client";

import Link from "next/link";
import { useState } from "react";

const links = [
  { href: "#hizmetlerimiz", label: "Hizmetlerimiz" },
  { href: "#galeri", label: "Galeri" },
  { href: "#iletisim", label: "İletişim" },
  { href: "#konum", label: "Konum" },
];

export function SiteHeader({
  slug,
  name,
  visible,
}: {
  slug: string;
  name: string;
  visible: { services: boolean; gallery: boolean; contact: boolean; location: boolean };
}) {
  const [open, setOpen] = useState(false);
  const items = links.filter((link) => {
    if (link.href === "#hizmetlerimiz") return visible.services;
    if (link.href === "#galeri") return visible.gallery;
    if (link.href === "#iletisim") return visible.contact;
    return visible.location;
  });
  const letter = name.trim().charAt(0).toLocaleUpperCase("tr") || "M";

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        background: "color-mix(in srgb, var(--site-bg) 88%, transparent)",
        borderColor: "var(--site-border)",
      }}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4">
        <a href="#top" className="flex min-w-0 items-center gap-3">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full border text-sm font-semibold"
            style={{ borderColor: "var(--site-brand)", color: "var(--site-brand)" }}
          >
            {letter}
          </span>
          <span className="truncate text-sm font-medium">{name}</span>
        </a>
        <nav className="ml-auto hidden items-center gap-5 text-sm md:flex">
          {items.map((item) => (
            <a key={item.href} href={item.href} style={{ color: "var(--site-muted)" }}>
              {item.label}
            </a>
          ))}
        </nav>
        <Link
          href={`/${slug}/randevu`}
          className="ml-auto inline-flex h-10 items-center rounded-full px-4 text-sm font-medium md:ml-2"
          style={{ background: "var(--site-brand)", color: "var(--site-brand-fg)" }}
        >
          Randevu Al
        </Link>
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center md:hidden"
          aria-expanded={open}
          aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="flex w-5 flex-col gap-1.5">
            <span className="h-px w-full" style={{ background: "var(--site-text)" }} />
            <span className="h-px w-full" style={{ background: "var(--site-text)" }} />
            <span className="h-px w-full" style={{ background: "var(--site-text)" }} />
          </span>
        </button>
      </div>
      {open ? (
        <nav
          className="flex flex-col gap-1 border-t px-4 py-3 md:hidden"
          style={{ borderColor: "var(--site-border)", background: "var(--site-surface)" }}
        >
          {items.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg px-2 py-3 text-sm"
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
