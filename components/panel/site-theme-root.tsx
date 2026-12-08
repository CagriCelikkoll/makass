"use client";

import { useEffect } from "react";

import type { SiteTheme } from "@/lib/site-schema";

export function SiteThemeRoot({ theme }: { theme: SiteTheme }) {
  useEffect(() => {
    const root = document.documentElement;
    const entries: [string, string][] = [
      ["--site-bg", theme.bg],
      ["--site-surface", theme.surface],
      ["--site-border", theme.border],
      ["--site-text", theme.text],
      ["--site-muted", theme.muted],
      ["--site-brand", theme.brand],
      ["--site-brand-fg", theme.brandForeground],
      ["--site-brand-soft", theme.brandSoft],
      ["--background", theme.bg],
      ["--foreground", theme.text],
      ["--card", theme.surface],
      ["--card-foreground", theme.text],
      ["--popover", theme.surface],
      ["--popover-foreground", theme.text],
      ["--primary", theme.brand],
      ["--primary-foreground", theme.brandForeground],
      ["--muted", theme.surface],
      ["--muted-foreground", theme.muted],
      ["--border", theme.border],
      ["--input", theme.border],
      ["--ring", theme.brand],
    ];
    const previous = entries.map(
      ([name]) => [name, root.style.getPropertyValue(name)] as const,
    );
    root.classList.add("site-panel");
    for (const [name, value] of entries) root.style.setProperty(name, value);
    return () => {
      root.classList.remove("site-panel");
      for (const [name, value] of previous) {
        if (value) root.style.setProperty(name, value);
        else root.style.removeProperty(name);
      }
    };
  }, [theme]);

  return null;
}
