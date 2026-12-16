"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import {
  createManualAppointment,
  deletePastAppointment,
  getManualSlots,
  updateAppointmentStatus,
} from "@/app/panel/actions";
import { recordManualReminder } from "@/app/panel/whatsapp-actions";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateField } from "@/components/date-field";
import { TimeSelect } from "@/components/time-select";
import { addCalendarDays } from "@/lib/booking-days";
import { formatTrMobile, toTelHref, toWhatsAppHref } from "@/lib/phone";
import type { PanelAppointment, PanelClosure, PanelService } from "@/lib/panel-data";
import { isAppointmentEnded } from "@/lib/retention";
import { cn } from "@/lib/utils";
import type { AppointmentReminder, WhatsAppDay } from "@/lib/whatsapp/panel-data";

type Props = {
  day: string;
  heading: string;
  appointments: PanelAppointment[];
  closures: PanelClosure[];
  activeCount: number;
  whatsApp: WhatsAppDay;
  services: PanelService[];
};

export function AppointmentsBoard(props: Props) {
  const router = useRouter();
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [router]);

  const cancelled = props.appointments.filter((item) => item.status === "cancelled");
  const timeline = useMemo(() => {
    const active = props.appointments.filter((item) => item.status !== "cancelled");
    const items = [
      ...active.map((item) => ({ kind: "appointment" as const, at: item.startsAt, item })),
      ...props.closures.map((item) => ({ kind: "closed" as const, at: item.startsAt, item })),
    ];
    return items.sort((a, b) => a.at.localeCompare(b.at));
  }, [props.appointments, props.closures]);

  function go(day: string) {
    router.push(`/panel?gun=${day}`);
  }

  const highlightedId = highlightAppointment(props.appointments);
  const now = new Date();

  function remove(id: string) {
    startTransition(async () => {
      const result = await deletePastAppointment(id);
      setDeleteId(null);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("Randevu silindi.");
      router.refresh();
    });
  }

  /** wa.me bağlantısı yeni sekmede açılır; bu yalnızca kaydı tutar. */
  function recordReminder(id: string) {
    startTransition(async () => {
      const result = await recordManualReminder(id).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.message ?? "Hatırlatma kaydedilemedi.");
        return;
      }
      router.refresh();
    });
  }

  function setStatus(
    id: string,
    status: "confirmed" | "completed" | "no_show" | "cancelled",
  ) {
    startTransition(async () => {
      const result = await updateAppointmentStatus(id, status);
      setCancelId(null);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" className="h-11" onClick={() => go(addCalendarDays(props.day, -1))}>
          Önceki
        </Button>
        <div className="text-center">
          <h1 className="text-lg font-semibold">{props.heading}</h1>
          <DateField value={props.day} onChange={go} />
        </div>
        <Button type="button" variant="outline" className="h-11" onClick={() => go(addCalendarDays(props.day, 1))}>
          Sonraki
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">{props.activeCount} randevu</p>

      {props.whatsApp.warning ? (
        <p role="status" className="site-alert rounded-xl border border-current p-3 text-sm">
          {props.whatsApp.warning}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        {timeline.length === 0 && cancelled.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bu gün için kayıt yok.</p>
        ) : null}
        {timeline.map((entry) =>
          entry.kind === "closed" ? (
            <Card key={entry.item.id} className="bg-muted">
              <CardContent className="text-sm text-muted-foreground">
                Kapalı · {entry.item.startLabel}–{entry.item.endLabel}
                {entry.item.reason ? ` · ${entry.item.reason}` : ""}
              </CardContent>
            </Card>
          ) : (
            <AppointmentCard
              key={entry.item.id}
              appointment={entry.item}
              pending={pending}
              highlighted={entry.item.id === highlightedId}
              canMarkPresence={hasStarted(entry.item.startsAt, now)}
              reminder={props.whatsApp.reminders[entry.item.id]}
              onRemind={() => recordReminder(entry.item.id)}
              onComplete={() => setStatus(entry.item.id, "completed")}
              onNoShow={() => setStatus(entry.item.id, "no_show")}
              onRestore={() => setStatus(entry.item.id, "confirmed")}
              onCancel={() => setCancelId(entry.item.id)}
              ended={isAppointmentEnded(entry.item.endsAt, now)}
              onDelete={() => setDeleteId(entry.item.id)}
            />
          ),
        )}
        {cancelled.map((appointment) => (
          <AppointmentCard
            key={appointment.id}
            appointment={appointment}
            pending={pending}
            highlighted={false}
            canMarkPresence={hasStarted(appointment.startsAt, now)}
            onRemind={() => recordReminder(appointment.id)}
            onComplete={() => setStatus(appointment.id, "completed")}
            onNoShow={() => setStatus(appointment.id, "no_show")}
            onRestore={() => setStatus(appointment.id, "confirmed")}
            onCancel={() => setCancelId(appointment.id)}
            ended={isAppointmentEnded(appointment.endsAt, now)}
            onDelete={() => setDeleteId(appointment.id)}
          />
        ))}
      </div>

      <Button
        type="button"
        className="site-btn site-btn-primary fixed right-4 bottom-20 z-40 size-14 rounded-full text-2xl md:bottom-6"
        onClick={() => setManualOpen(true)}
        aria-label="Randevu ekle"
      >
        +
      </Button>

      <AlertDialog open={cancelId !== null} onOpenChange={(open) => !open && setCancelId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Randevu iptal edilsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              İptal edilen saat müşterilerin tekrar alabileceği şekilde boşalır.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending || !cancelId}
              onClick={() => cancelId && setStatus(cancelId, "cancelled")}
            >
              İptal et
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Randevu kalıcı olarak silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              Müşterinin adı ve telefonu da silinir. Bu işlem geri alınamaz.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending || !deleteId}
              onClick={() => deleteId && remove(deleteId)}
            >
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ManualDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        services={props.services}
        initialDate={props.day}
        onSaved={() => {
          setManualOpen(false);
          router.refresh();
        }}
      />
    </div>
  );
}

/** "Geldi / Gelmedi" yalnızca randevu saati gelince işaretlenir. */
function hasStarted(startsAt: string, now: Date) {
  return Date.parse(startsAt) <= now.getTime();
}

function highlightAppointment(appointments: PanelAppointment[]) {
  const now = Date.now();
  const active = appointments.filter((item) => item.status !== "cancelled");
  const current = active.find((item) => {
    const start = Date.parse(item.startsAt);
    const end = Date.parse(item.endsAt);
    return start <= now && now < end;
  });
  if (current) return current.id;
  const upcoming = active
    .filter((item) => Date.parse(item.startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return upcoming[0]?.id;
}

function AppointmentCard({
  appointment,
  pending,
  canMarkPresence,
  highlighted,
  reminder,
  onRemind,
  onComplete,
  onNoShow,
  onRestore,
  onCancel,
  ended,
  onDelete,
}: {
  appointment: PanelAppointment;
  pending: boolean;
  canMarkPresence: boolean;
  highlighted: boolean;
  reminder?: AppointmentReminder;
  onRemind: () => void;
  onComplete: () => void;
  onNoShow: () => void;
  onRestore: () => void;
  onCancel: () => void;
  ended: boolean;
  onDelete: () => void;
}) {
  const cancelled = appointment.status === "cancelled";
  const arrived = appointment.status === "completed";
  const missed = appointment.status === "no_show";
  const marked = arrived || missed;
  const name = [appointment.firstName, appointment.lastName].filter(Boolean).join(" ");
  const tel = appointment.phone ? toTelHref(appointment.phone) : null;
  const whatsApp = appointment.phone
    ? toWhatsAppHref(appointment.phone, `Merhaba ${name}`)
    : null;

  return (
    <Card
      className={cn(cancelled && "opacity-70")}
      data-hl={highlighted ? "1" : "0"}
      style={
        highlighted
          ? { boxShadow: "inset 0 0 0 1px var(--site-brand)" }
          : undefined
      }
    >
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className={cn(cancelled && "line-through")}>
            <p className="text-lg font-semibold">
              {appointment.startLabel}–{appointment.endLabel}
            </p>
            <p className="text-base">{name}</p>
            <p className="text-sm text-muted-foreground">
              {appointment.serviceName ?? "Hizmet"}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="rounded-full border px-2 py-1 text-xs">
              {appointment.source === "online" ? "Online" : "Elle"}
            </span>
            {arrived ? (
              <span className="rounded-full bg-green-600 px-2 py-1 text-xs text-white">
                Geldi
              </span>
            ) : null}
            {missed ? (
              <span className="rounded-full bg-red-600 px-2 py-1 text-xs text-white">
                Gelmedi
              </span>
            ) : null}
          </div>
        </div>
        {appointment.phone ? (
          <div className="flex gap-4 text-base">
            {tel ? (
              <a href={tel} className="underline underline-offset-4" style={{ color: "var(--site-brand-soft)" }}>
                {formatTrMobile(appointment.phone)}
              </a>
            ) : null}
            {whatsApp ? (
              <a href={whatsApp} target="_blank" rel="noreferrer" className="underline underline-offset-4" style={{ color: "var(--site-brand-soft)" }}>
                WhatsApp
              </a>
            ) : null}
          </div>
        ) : null}
        {reminder?.href ? (
          <a
            href={reminder.href}
            target="_blank"
            rel="noreferrer"
            data-slot="button"
            className={cn(buttonVariants({ variant: "outline" }), "h-11")}
            onClick={onRemind}
          >
            WhatsApp&apos;tan hatırlat
          </a>
        ) : null}
        {reminder?.note ? (
          <p className={cn("text-sm", reminder.failed ? "site-alert" : "text-muted-foreground")}>
            {reminder.note}
          </p>
        ) : null}
        {marked ? (
          <Button type="button" variant="outline" className="h-11 w-fit px-3 text-xs" disabled={pending} onClick={onRestore}>
            Geri al
          </Button>
        ) : !cancelled ? (
          <div className={cn("grid gap-2", canMarkPresence ? "grid-cols-3" : "grid-cols-1")}>
            {canMarkPresence ? (
              <>
                <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={onComplete}>
                  Geldi
                </Button>
                <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={onNoShow}>
                  Gelmedi
                </Button>
              </>
            ) : null}
            <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={onCancel}>
              İptal
            </Button>
          </div>
        ) : null}
        {ended ? (
          <button
            type="button"
            className="site-btn site-alert min-h-11 w-fit border-current bg-transparent px-5 hover:bg-destructive/10 hover:shadow-none"
            disabled={pending}
            onClick={onDelete}
          >
            Sil
          </button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ManualDialog({
  open,
  onOpenChange,
  services,
  initialDate,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: PanelService[];
  initialDate: string;
  onSaved: () => void;
}) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [date, setDate] = useState(initialDate);
  const [loaded, setLoaded] = useState<{
    key: string;
    slots: { startsAt: string; label: string }[];
  }>({ key: "", slots: [] });
  const [startsAt, setStartsAt] = useState("");
  const [outside, setOutside] = useState(false);
  const [time, setTime] = useState("20:30");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Formu yalnızca pencere açılırken başa al; dakikalık yenileme seçimi silmesin.
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setDate(initialDate);
      setServiceId(services[0]?.id ?? "");
      setError(null);
    }
  }

  // Seçili gün ve hizmetin saatleri henüz gelmediyse liste boş değil, yükleniyordur.
  const slotsKey = `${date}|${serviceId}`;
  const slotsLoading = serviceId !== "" && loaded.key !== slotsKey;
  const slots = slotsLoading ? [] : loaded.slots;

  useEffect(() => {
    if (!open || !serviceId || !date || outside) return;
    let cancelled = false;
    const key = `${date}|${serviceId}`;
    getManualSlots(date, serviceId)
      .catch(() => ({ ok: false as const, message: "Saatler yüklenemedi. Lütfen tekrar deneyin." }))
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) {
          setLoaded({ key, slots: [] });
          setError(result.message);
          return;
        }
        setLoaded({ key, slots: result.slots });
        setStartsAt((current) =>
          result.slots.some((slot) => slot.startsAt === current) ? current : "",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [open, serviceId, date, outside]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createManualAppointment({
        serviceId,
        date,
        startsAt,
        time,
        outsideHours: outside,
        firstName,
        lastName,
        phone,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setFirstName("");
      setLastName("");
      setPhone("");
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Randevu ekle</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="manual-service">Hizmet</Label>
            <select
              id="manual-service"
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
              className="h-12 rounded-lg border px-3"
            >
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} · {service.duration_minutes} dk
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="manual-date">Gün</Label>
            <DateField id="manual-date" value={date} onChange={setDate} />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <Checkbox checked={outside} onCheckedChange={setOutside} />
            Çalışma saati dışına ekle
          </label>
          {outside ? (
            <TimeSelect
              aria-label="Saat"
              value={time}
              onChange={setTime}
            />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {slotsLoading ? (
                <p className="col-span-3 text-sm text-muted-foreground">Yükleniyor…</p>
              ) : slots.length === 0 ? (
                <p className="col-span-3 text-sm text-muted-foreground">
                  Bu gün için boş saat kalmadı.
                </p>
              ) : (
                slots.map((slot) => (
                  <button
                    key={slot.startsAt}
                    type="button"
                    onClick={() => setStartsAt(slot.startsAt)}
                    className={cn(
                      "h-11 rounded-lg border text-sm",
                      startsAt === slot.startsAt && "bg-foreground text-background",
                    )}
                  >
                    {slot.label}
                  </button>
                ))
              )}
            </div>
          )}
          <Input
            placeholder="Ad"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            className="h-12 px-3"
            required
          />
          <Input
            placeholder="Soyad (isteğe bağlı)"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            className="h-12 px-3"
          />
          <Input
            placeholder="Telefon (isteğe bağlı)"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="h-12 px-3"
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="h-12" disabled={pending}>
            {pending ? "Kaydediliyor…" : "Ekle"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
