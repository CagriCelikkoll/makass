import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-start justify-center gap-3 px-4">
      <h1 className="text-2xl font-semibold tracking-tight">Sayfa bulunamadı</h1>
      <p className="text-sm text-muted-foreground">
        Aradığınız dükkân veya sayfa yok.
      </p>
      <Link href="/" className="text-sm underline underline-offset-4">
        Ana sayfa
      </Link>
    </main>
  );
}
