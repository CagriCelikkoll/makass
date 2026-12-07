"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { createClosure, removeClosure } from "@/app/panel/actions";
import { DateField } from "@/components/date-field";
import { TimeSelect } from "@/components/time-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PanelClosure } from "@/lib/panel-data";

export function CloseHours({
  initialDate,
  initialStart,
  initialEnd,
  closures,
}: {
  initialDate: string;
  initialStart: string;
  initialEnd: string;
  closures: PanelClosure[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"day" | "range">("range");
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialStart);
  const [endTime, setEndTime] = useState(initialEnd);
  const [reason, setReason] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(confirm: boolean) {
    startTransition(async () => {
      const result = await createClosure({
        mode,
        date,
        startTime,
        endTime,
        reason,
        confirm,
      });
      if (!result.ok && "needsConfirm" in result && result.needsConfirm) {
        setWarning(result.message);
        return;
      }
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setWarning(null);
      setReason("");
      toast.success("Saat kapatıldı.");
      router.refresh();
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const result = await removeClosure(id);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("Kapatma kaldırıldı.");
      router.refresh();
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-xl font-semibold">Saat Kapat</h1>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setWarning(null);
          save(false);
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={mode === "day" ? "default" : "outline"}
            className="h-12"
            onClick={() => setMode("day")}
          >
            Tüm gün kapat
          </Button>
          <Button
            type="button"
            variant={mode === "range" ? "default" : "outline"}
            className="h-12"
            onClick={() => setMode("range")}
          >
            Saat aralığı kapat
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="close-date">Gün</Label>
          <DateField id="close-date" value={date} onChange={setDate} />
        </div>
        {mode === "range" ? (
          <div className="grid grid-cols-2 gap-2">
            <TimeSelect
              aria-label="Başlangıç"
              value={startTime}
              onChange={setStartTime}
            />
            <TimeSelect
              aria-label="Bitiş"
              value={endTime}
              onChange={setEndTime}
            />
          </div>
        ) : null}
        <Input
          placeholder="Not (isteğe bağlı), örn. Doktor"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="h-12 px-3"
        />
        {warning ? (
          <div className="flex flex-col gap-3 rounded-xl border p-3 text-sm">
            <p>{warning}</p>
            <Button type="button" className="h-11" disabled={pending} onClick={() => save(true)}>
              Yine de kapat
            </Button>
          </div>
        ) : null}
        <Button type="submit" className="h-12" disabled={pending}>
          Kaydet
        </Button>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Gelecekteki kapatmalar</h2>
        {closures.length === 0 ? (
          <p className="text-sm text-muted-foreground">Kayıt yok.</p>
        ) : (
          closures.map((closure) => (
            <Card key={closure.id}>
              <CardContent className="flex items-center justify-between gap-3">
                <div className="text-sm">
                  <p>
                    {closure.startLabel} – {closure.endLabel}
                  </p>
                  {closure.reason ? (
                    <p className="text-muted-foreground">{closure.reason}</p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  disabled={pending}
                  onClick={() => remove(closure.id)}
                >
                  Kaldır
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
