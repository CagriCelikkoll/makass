import type { Metadata } from "next";

import { LoginForm } from "@/app/giris/login-form";

export const metadata: Metadata = {
  title: "Giriş | MakaSs",
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4">
      <div>
        <p className="text-sm text-muted-foreground">MakaSs</p>
        <h1 className="text-2xl font-semibold tracking-tight">Panele giriş</h1>
      </div>
      <LoginForm />
    </main>
  );
}
