"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { toast } from "sonner";

import { recordManualReminder } from "@/app/panel/whatsapp-actions";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { loadWhatsAppList, WhatsAppListItem } from "@/lib/whatsapp/panel-data";

const STATUS_LABELS: Record<WhatsAppListItem["status"], string> = {
  waiting: "Bekliyor",
  sending: "Gönderiliyor",
  sent: "Gönderildi",
  failed: "Hata",
  manual: "Elle hatırlatıldı",
  skipped: "Gönderilmeyecek",
};

type ListData = Extract<Awaited<ReturnType<typeof loadWhatsAppList>>, { ok: true }>;

export function WhatsAppList({ data }: { data: ListData }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Sunucu her yenilemede bugünü yeniden hesaplar; gece yarısından sonra yeni günün listesi gelir.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  /** wa.me bağlantısı yeni sekmede açılır; bu yalnızca kaydı tutar. */
  function record(id: string) {
    startTransition(async () => {
      const result = await recordManualReminder(id).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.message ?? "Hatırlatma kaydedilemedi.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">Bugünün WhatsApp listesi</h1>
          <p className="text-sm text-muted-foreground">{data.heading}</p>
        </div>
        {data.role === "owner" ? (
          <Link
            href="/panel/ayarlar/whatsapp"
            className="flex min-h-11 shrink-0 items-center text-sm underline underline-offset-4"
          >
            Ayarlar
          </Link>
        ) : null}
      </div>

      {data.state === "error" ? (
        <p role="alert" className="site-alert text-sm">
          Liste yüklenemedi. Lütfen sayfayı yenileyin.
        </p>
      ) : data.state === "off" ? (
        <p className="text-sm text-muted-foreground">
          WhatsApp hatırlatma kapalı.
          {data.role === "owner" ? " Ayarlardan açabilirsiniz." : ""}
        </p>
      ) : (
        <ReadyList data={data} onRemind={record} />
      )}
    </div>
  );
}

function ReadyList({
  data,
  onRemind,
}: {
  data: Extract<ListData, { state: "ready" }>;
  onRemind: (id: string) => void;
}) {
  const waiting = data.items.filter((item) => item.status === "waiting");
  // Randevular başlangıca, dolayısıyla hatırlatma zamanına göre sıralıdır.
  const next = waiting[0];

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {data.items.length} randevu · {waiting.length} bekliyor
        {data.mode === "auto"
          ? ` · Bugün giden otomatik mesaj: ${data.sentCount} / ${data.dailyLimit}`
          : ""}
      </p>

      {data.warning ? (
        <p role="status" className="site-alert rounded-xl border border-current p-3 text-sm">
          {data.warning}
        </p>
      ) : null}

      {next ? (
        <Card style={{ boxShadow: "inset 0 0 0 1px var(--site-brand)" }}>
          <CardContent className="flex flex-col gap-3">
            <p className="panel-eyebrow">Sıradaki</p>
            <div>
              <p className="text-lg font-semibold">{next.name}</p>
              <p className="text-sm text-muted-foreground">
                Randevu {next.startLabel} · Hatırlatma {next.plannedLabel}
              </p>
            </div>
            {next.href ? (
              <p className="rounded-xl border p-3 text-sm break-words whitespace-pre-wrap">
                {next.message}
              </p>
            ) : null}
            <RemindLink item={next} onRemind={onRemind} />
          </CardContent>
        </Card>
      ) : null}

      {data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bugün için randevu yok.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.items.map((item) => (
            <li key={item.id}>
              <Card>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-lg font-semibold">{item.startLabel}</p>
                      <p className="text-base break-words">{item.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {item.serviceName ?? "Hizmet"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-1 text-xs",
                        item.status === "failed" && "site-alert border-current",
                        item.status === "sent" && "border-green-600 bg-green-600 text-white",
                      )}
                    >
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {item.doneLabel
                      ? `${STATUS_LABELS[item.status]}: ${item.doneLabel}`
                      : `Hatırlatma zamanı: ${item.plannedLabel}`}
                  </p>
                  {item.reason ? (
                    <p
                      className={cn(
                        "text-sm break-words",
                        item.status === "failed" ? "site-alert" : "text-muted-foreground",
                      )}
                    >
                      {item.reason}
                    </p>
                  ) : null}
                  {item.id === next?.id ? null : <RemindLink item={item} onRemind={onRemind} />}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RemindLink({
  item,
  onRemind,
}: {
  item: WhatsAppListItem;
  onRemind: (id: string) => void;
}) {
  if (!item.href) return null;
  return (
    <a
      href={item.href}
      target="_blank"
      rel="noreferrer"
      data-slot="button"
      className={cn(buttonVariants({ variant: "outline" }), "h-11")}
      onClick={() => onRemind(item.id)}
    >
      Elle hatırlat
    </a>
  );
}
