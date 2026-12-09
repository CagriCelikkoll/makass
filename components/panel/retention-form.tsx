"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { clearPastAppointments, updateRetention } from "@/app/panel/actions";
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
import { Label } from "@/components/ui/label";
import {
  parseRetentionDays,
  RETENTION_OPTIONS,
  retentionOptionLabel,
  type RetentionDays,
} from "@/lib/retention";

const OFF = "off";

export function RetentionForm({ initial }: { initial: number | null }) {
  const [days, setDays] = useState<RetentionDays>(parseRetentionDays(initial));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await updateRetention(days);
      if (!result.ok) toast.error(result.message);
      else toast.success("Otomatik silme ayarı kaydedildi.");
    });
  }

  function clearNow() {
    startTransition(async () => {
      const result = await clearPastAppointments();
      setConfirmOpen(false);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(
        result.count > 0
          ? `${result.count} geçmiş randevu silindi.`
          : "Silinecek geçmiş randevu yoktu.",
      );
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="panel-eyebrow">Geçmiş randevular</h2>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Label htmlFor="retention">Otomatik sil</Label>
        <select
          id="retention"
          value={days === null ? OFF : String(days)}
          onChange={(event) =>
            setDays(event.target.value === OFF ? null : parseRetentionDays(event.target.value))
          }
          className="h-12 rounded-lg border px-3"
          aria-describedby="retention-help"
        >
          <option value={OFF}>{retentionOptionLabel(null)}</option>
          {RETENTION_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {retentionOptionLabel(value)}
            </option>
          ))}
        </select>
        <p id="retention-help" className="text-sm text-muted-foreground">
          Randevu saati geçtikten sonra müşteri bilgileriyle birlikte kalıcı olarak silinir.
        </p>
        <Button type="submit" className="h-12" disabled={pending}>
          Kaydet
        </Button>
      </form>
      <Button
        type="button"
        variant="outline"
        className="h-12"
        disabled={pending}
        onClick={() => setConfirmOpen(true)}
      >
        Geçmişi şimdi temizle
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Geçmiş randevular silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              Bugünden önceki bütün randevular müşteri bilgileriyle birlikte kalıcı olarak
              silinir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={pending} onClick={clearNow}>
              Kalıcı olarak sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
