import type { CSSProperties, ReactNode } from "react";

import type { SiteTheme } from "@/lib/site-schema";

export function ShopFrame({
  theme,
  children,
}: {
  theme: SiteTheme;
  children: ReactNode;
}) {
  const style = {
    "--site-bg": theme.bg,
    "--site-surface": theme.surface,
    "--site-border": theme.border,
    "--site-text": theme.text,
    "--site-muted": theme.muted,
    "--site-brand": theme.brand,
    "--site-brand-fg": theme.brandForeground,
    "--site-brand-soft": theme.brandSoft,
    "--primary": theme.brand,
    "--primary-foreground": theme.brandForeground,
    "--background": theme.bg,
    "--foreground": theme.text,
    "--card": theme.surface,
    "--card-foreground": theme.text,
    "--muted": theme.surface,
    "--muted-foreground": theme.muted,
    "--border": theme.border,
    "--input": theme.border,
    background: "var(--site-bg)",
    color: "var(--site-text)",
    fontFamily: "var(--font-site-body), sans-serif",
  } as CSSProperties;

  return <div style={style}>{children}</div>;
}
