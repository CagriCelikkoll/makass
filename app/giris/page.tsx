import type { Metadata } from "next";

import { LoginForm } from "@/app/giris/login-form";
import { PanelTheme } from "@/components/panel/panel-theme";
import { DEFAULT_THEME } from "@/lib/site-schema";

export const metadata: Metadata = {
  title: "Giriş | MakaSs",
};

export default function LoginPage() {
  return (
    <PanelTheme theme={{ ...DEFAULT_THEME }}>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-4">
        <div>
          <p className="text-xs tracking-[0.2em] uppercase" style={{ color: "var(--site-brand)" }}>
            MakaSs
          </p>
          <h1
            className="mt-3 text-4xl"
            style={{ fontFamily: "var(--font-site-display), serif" }}
          >
            Panele giriş
          </h1>
        </div>
        <LoginForm />
      </main>
    </PanelTheme>
  );
}
