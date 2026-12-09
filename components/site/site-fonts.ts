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

/** Dükkân sitesinin font değişkenleri: dükkân sayfaları ve dükkâna özel KVKK sayfası kullanır. */
export const siteFontVariables = `${display.variable} ${body.variable}`;
