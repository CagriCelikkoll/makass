import type { ReactNode } from "react";
import { Inter, Playfair_Display } from "next/font/google";

import { SiteThemeRoot } from "@/components/panel/site-theme-root";
import { ShopFrame } from "@/components/site/shop-frame";
import type { SiteTheme } from "@/lib/site-schema";

const display = Playfair_Display({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  variable: "--font-site-display",
});

const body = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-site-body",
});

export function PanelTheme({
  theme,
  children,
}: {
  theme: SiteTheme;
  children: ReactNode;
}) {
  return (
    <div className={`${display.variable} ${body.variable}`}>
      <ShopFrame theme={theme}>
        <SiteThemeRoot theme={theme} />
        <div style={{ fontFamily: "var(--font-site-body), sans-serif" }}>
          {children}
        </div>
      </ShopFrame>
    </div>
  );
}
