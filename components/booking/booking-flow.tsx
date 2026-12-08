"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";

import { bookAppointment, getOpenSlots, type OpenSlot } from "@/app/[slug]/actions";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BookingDay } from "@/lib/booking-days";
import { formatAppointmentDate } from "@/lib/booking-days";
import {
  formatTrMobile,
  toTelHref,
  toWhatsAppHref,
} from "@/lib/phone";
import type { PublicService, PublicShop } from "@/lib/public-shop";
import { cn } from "@/lib/utils";

type BookingFlowProps = {
  shop: PublicShop;
  services: PublicService[];
  days: BookingDay[];
};

function formatPrice(price: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: Number.isInteger(price) ? 0 : 2,
  }).format(price);
}

export function BookingFlow({ shop, services, days }: BookingFlowProps) {
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<OpenSlot | null>(null);
  const [slots, setSlots] = useState<OpenSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [nextDate, setNextDate] = useState<string | null>(null);
  const [slotMessage, setSlotMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [kvkk, setKvkk] = useState(false);
  const [website, setWebsite] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, startTransition] = useTransition();

  const service = services.find((item) => item.id === serviceId) ?? null;
  const day = days.find((item) => item.date === date) ?? null;
  const suggested = days.find((item) => item.date === nextDate) ?? null;
  const telHref = shop.phone ? toTelHref(shop.phone) : null;
  const appointmentDate = day
    ? formatAppointmentDate(day.date, shop.timezone)
    : "";
  const whatsAppHref =
    done && shop.phone && slot
      ? toWhatsAppHref(
          shop.phone,
          `Merhaba, ${appointmentDate} ${slot.label} randevum var.`,
        )
      : null;

  useEffect(() => {
    if (!service || !date || done) return;

    let cancelled = false;
    setSlotsLoading(true);

    getOpenSlots({ slug: shop.slug, date, serviceId: service.id }).then(
      (result) => {
        if (cancelled) return;
        setSlotsLoading(false);
        if (!result.ok) {
          setSlots([]);
          setNextDate(null);
          setSlotMessage(result.message);
          return;
        }
        setSlots(result.slots);
        setNextDate(result.nextDate);
        setSlot((current) =>
          current && result.slots.some((item) => item.startsAt === current.startsAt)
            ? current
            : null,
        );
      },
    );

    return () => {
      cancelled = true;
    };
  }, [shop.slug, service, date, done, reloadKey]);

  function selectService(id: string) {
    setServiceId(id);
    setDate(null);
    setSlot(null);
    setSlots([]);
    setNextDate(null);
    setSlotMessage(null);
    setFormError(null);
    setDone(false);
  }

  function selectDay(next: string) {
    setDate(next);
    setSlot(null);
    setSlotMessage(null);
    setFormError(null);
    setDone(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!service || !slot) return;
    setFormError(null);

    startTransition(async () => {
      const result = await bookAppointment({
        slug: shop.slug,
        serviceId: service.id,
        startsAt: slot.startsAt,
        firstName,
        lastName,
        phone,
        kvkk,
        website,
      });

      if (result.ok) {
        setDone(true);
        return;
      }

      if (result.refreshSlots) {
        setFormError(null);
        setSlot(null);
        setSlotMessage(result.message);
        setReloadKey((value) => value + 1);
        return;
      }

      setFormError(result.message);
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-8 px-4 py-6">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">MakaSs</p>
        <h1 className="site-display text-4xl leading-tight">{shop.name}</h1>
        {shop.address ? (
          <p className="text-sm text-muted-foreground">{shop.address}</p>
        ) : null}
        {telHref && shop.phone ? (
          <a href={telHref} className="text-sm text-(--site-brand) underline-offset-4 hover:underline">
            {formatTrMobile(shop.phone)}
          </a>
        ) : null}
      </header>

      {done && service && day && slot ? (
        <Card className="rounded-[6px]">
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="site-display text-2xl">Randevunuz alındı</h2>
              <p>
                {service.name} · {appointmentDate} · {slot.label}
              </p>
              {shop.address ? (
                <p className="text-sm text-muted-foreground">{shop.address}</p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              {telHref ? (
                <a
                  href={telHref}
                  className="site-btn site-btn-primary"
                >
                  Dükkânı ara
                </a>
              ) : null}
              {whatsAppHref ? (
                <a
                  href={whatsAppHref}
                  className="site-btn site-btn-secondary"
                >
                  WhatsApp ile yaz
                </a>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="site-display text-xl">Hizmet</h2>
            {services.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Bu dükkânda şu anda randevuya açık hizmet yok.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {services.map((item) => {
                  const selected = item.id === serviceId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectService(item.id)}
                      className={cn(
                        "flex min-h-16 items-center justify-between gap-3 rounded-[4px] border px-4 py-3 text-left transition-colors hover:border-(--site-brand)",
                        selected &&
                          "border-(--site-brand) bg-[color-mix(in_srgb,var(--site-brand)_12%,transparent)] text-(--site-brand-soft)",
                      )}
                    >
                      <span className="font-medium">{item.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {item.duration_minutes} dk
                        {item.price != null ? ` · ${formatPrice(item.price)}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {service ? (
            <section className="flex flex-col gap-3">
              <h2 className="site-display text-xl">Gün</h2>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-color:var(--site-border)_transparent] [scrollbar-width:thin]">
                {days.map((item) => {
                  const selected = item.date === date;
                  return (
                    <button
                      key={item.date}
                      type="button"
                      disabled={item.closed}
                      aria-pressed={selected}
                      onClick={() => selectDay(item.date)}
                      className={cn(
                        "min-h-14 min-w-24 shrink-0 rounded-[4px] border px-3 py-2 text-sm transition-colors enabled:hover:border-(--site-brand)",
                        selected &&
                          "border-(--site-brand) bg-(--site-brand) text-(--site-brand-fg)",
                        item.closed && "opacity-40",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {service && day ? (
            <section className="flex flex-col gap-3">
              <h2 className="site-display text-xl">Saat</h2>
              {slotsLoading ? (
                <p className="text-sm text-muted-foreground">Saatler yükleniyor…</p>
              ) : slots.length === 0 ? (
                <div className="flex flex-col items-start gap-3">
                  <p>Bu gün için boş saat kalmadı</p>
                  {suggested ? (
                    <button
                      type="button"
                      className="site-btn site-btn-secondary"
                      onClick={() => selectDay(suggested.date)}
                    >
                      {suggested.label} gününe bak
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {slots.map((item) => {
                    const selected = slot?.startsAt === item.startsAt;
                    return (
                      <button
                        key={item.startsAt}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setSlot(item);
                          setSlotMessage(null);
                          setFormError(null);
                        }}
                        className={cn(
                          "h-12 rounded-[4px] border text-sm font-medium transition-colors hover:border-(--site-brand)",
                          selected &&
                          "border-(--site-brand) bg-(--site-brand) text-(--site-brand-fg)",
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {slotMessage ? (
                <p role="alert" className="site-alert text-sm">
                  {slotMessage}
                </p>
              ) : null}
            </section>
          ) : null}

          {service && day && slot ? (
            <section className="flex flex-col gap-4">
              <h2 className="site-display text-xl">Bilgileriniz</h2>
              <Card className="rounded-[6px]">
                <CardContent className="text-sm">
                  {service.name} · {day.label} · {slot.label}
                </CardContent>
              </Card>
              <form onSubmit={submit} className="relative flex flex-col gap-4">
                <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
                  <label htmlFor="website">Web sitesi</label>
                  <input
                    id="website"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="first-name">Ad</Label>
                  <Input
                    id="first-name"
                    name="firstName"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    className="h-12 rounded-[4px] px-3"
                    required
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="last-name">Soyad</Label>
                  <Input
                    id="last-name"
                    name="lastName"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    className="h-12 rounded-[4px] px-3"
                    required
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="phone">Telefon</Label>
                  <Input
                    id="phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="05xx xxx xx xx"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className="h-12 rounded-[4px] px-3"
                    required
                  />
                </div>
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="kvkk"
                    checked={kvkk}
                    onCheckedChange={setKvkk}
                    className="mt-0.5 size-5"
                  />
                  <Label htmlFor="kvkk" className="text-sm leading-5 font-normal">
                    <a href="/kvkk" className="underline underline-offset-4">
                      Aydınlatma metnini
                    </a>{" "}
                    okudum
                  </Label>
                </div>
                {formError ? (
                  <p role="alert" className="site-alert text-sm">
                    {formError}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={pending}
                  className="site-btn site-btn-primary"
                >
                  {pending ? "Kaydediliyor…" : "Randevuyu onayla"}
                </button>
              </form>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
