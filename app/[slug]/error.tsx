"use client";

export default function BookingError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-start justify-center gap-4 px-4">
      <h1 className="text-xl font-semibold">Sayfa açılamadı</h1>
      <p className="text-sm text-muted-foreground">
        Lütfen biraz sonra tekrar deneyin.
      </p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex h-12 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        Tekrar dene
      </button>
    </main>
  );
}
