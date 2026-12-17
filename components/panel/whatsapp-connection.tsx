"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { getWhatsAppConnection, requestWhatsAppConnection } from "@/app/panel/whatsapp-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatTrMobile } from "@/lib/phone";
import type { ConnectionState, ConnectionView } from "@/lib/whatsapp/connection";

const LABELS: Record<ConnectionState, string> = {
  disconnected: "Bağlı değil",
  connecting: "Bağlanıyor…",
  pairing: "QR kod bekliyor",
  connected: "Bağlı",
  reconnecting: "Yeniden bağlanıyor…",
  stopped: "Durdu",
  removing: "Kaldırılıyor…",
  "service-down": "Servis çalışmıyor",
};

/** Bu durumlarda sonuç saniyeler içinde değişir, sık yoklanır. */
const BUSY = new Set<ConnectionState>(["connecting", "pairing", "removing"]);

/** Dükkânın numarasını QR ile bağlama ve kaldırma (yalnızca owner'ın ayar sayfasında). */
export function WhatsAppConnectionCard({
  initial,
  onConnectedChange,
}: {
  initial: ConnectionView;
  onConnectedChange: (connected: boolean) => void;
}) {
  const [view, setView] = useState<ConnectionView & { qr: string | null }>({ ...initial, qr: null });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, startTransition] = useTransition();
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    const next = await getWhatsAppConnection().catch(() => null);
    // Geç gelen eski yanıt yenisinin üstüne yazılmaz.
    if (!next || request !== latest.current) return;
    setView(next);
    onConnectedChange(next.state === "connected");
  }, [onConnectedChange]);

  const busy = BUSY.has(view.state);
  useEffect(() => {
    const timer = window.setInterval(
      () => {
        if (document.visibilityState === "visible") void refresh();
      },
      busy ? 3_000 : 15_000,
    );
    return () => window.clearInterval(timer);
  }, [busy, refresh]);

  function request(desired: "connected" | "removed") {
    setConfirmRemove(false);
    startTransition(async () => {
      const result = await requestWhatsAppConnection(desired).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.message ?? "İşlem tamamlanamadı. Lütfen tekrar deneyin.");
        return;
      }
      await refresh();
    });
  }

  const canConnect = view.state === "disconnected" || view.state === "stopped";
  const canRemove = view.state !== "disconnected" && view.state !== "removing";

  return (
    <div className="flex flex-col gap-3 rounded-xl border p-3">
      <div role="note" className="site-alert rounded-xl border border-current p-3 text-sm">
        <p className="font-medium">Numaranız kapatılabilir</p>
        <p className="mt-1">
          Bu yöntem WhatsApp&apos;ın resmî yolu değildir. WhatsApp, otomatik mesaj gönderen numarayı
          geçici ya da kalıcı olarak kapatabilir; beklemeler ve günlük limit bu riski azaltır,
          ortadan kaldırmaz. Kaybetmek istemediğiniz bir numarayı bağlamayın.
        </p>
      </div>

      <p className="text-sm" aria-live="polite">
        <span className="text-muted-foreground">Durum: </span>
        <span className="font-medium">{LABELS[view.state]}</span>
        {view.phone ? ` · ${formatTrMobile(view.phone)}` : ""}
      </p>
      {view.problem && (view.state === "stopped" || view.state === "service-down") ? (
        <p className="site-alert text-sm">{view.problem}</p>
      ) : null}

      {view.state === "pairing" ? (
        <div className="flex flex-col items-center gap-3">
          {view.qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- veri adresi, iyileştirilecek dosya yok
            <img
              src={view.qr}
              alt="WhatsApp bağlantı QR kodu"
              width={280}
              height={280}
              className="rounded-lg bg-white"
            />
          ) : (
            <p className="text-sm text-muted-foreground">Yeni QR kod hazırlanıyor…</p>
          )}
          <p className="text-sm text-muted-foreground">
            Dükkânın telefonunda WhatsApp → Ayarlar → Bağlı cihazlar → Cihaz bağla yolunu izleyip bu
            kodu okutun. Kodu kimseyle paylaşmayın.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canConnect ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={pending}
            onClick={() => request("connected")}
          >
            {view.state === "stopped" ? "Yeniden bağlan" : "Numarayı bağla"}
          </Button>
        ) : null}
        {canRemove ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={pending}
            onClick={() => setConfirmRemove(true)}
          >
            Bağlantıyı kaldır
          </Button>
        ) : null}
      </div>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bağlantı kaldırılsın mı?</AlertDialogTitle>
            <AlertDialogDescription>
              Otomatik mesajlar durur ve yeniden bağlamak için QR kod gerekir. Telefonunuzdaki Bağlı
              cihazlar listesinde kayıt kaldıysa oradan da çıkarın.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={() => request("removed")}>Kaldır</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
