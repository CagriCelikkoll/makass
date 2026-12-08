import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MakaSs",
  description: "Berberler için online randevu",
  // Dosya kuralı (app/favicon.ico) dükkân sayfalarına da eklenirdi; böyle geçersiz kılınabiliyor.
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        className={`${geistSans.className} flex min-h-dvh flex-col bg-background font-sans text-foreground antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
