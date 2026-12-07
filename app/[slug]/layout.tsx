import type { ReactNode } from "react";
import { Inter, Playfair_Display } from "next/font/google";

const display = Playfair_Display({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  variable: "--font-site-display",
});

const body = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-site-body",
});

export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${display.variable} ${body.variable} min-h-dvh`}>
      {children}
    </div>
  );
}
