"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import {
  saveServices,
  updateBookingRules,
  updateShopProfile,
  updateWorkingHours,
} from "@/app/panel/actions";
import { AccountForm } from "@/components/panel/account-form";
import { RetentionForm } from "@/components/panel/retention-form";
import { TimeSelect } from "@/components/time-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { WEEKDAY_NAMES, type WorkingDayInput } from "@/lib/panel";
import type { PanelHours, PanelService } from "@/lib/panel-data";
import type { PanelShop } from "@/lib/panel-auth";
import { cn } from "@/lib/utils";

function clock(value: string | null | undefined) {
  if (!value) return "";
  return value.slice(0, 5);
}

function hoursFrom(rows: PanelHours[]): WorkingDayInput[] {
  return Array.from({ length: 7 }, (_, weekday) => {
    const row = rows.find((item) => item.weekday === weekday);
    return {
      weekday,
      is_closed: row?.is_closed ?? false,
      open_time: clock(row?.open_time) || "09:00",
      close_time: clock(row?.close_time) || "18:00",
      break_start: clock(row?.break_start) || "",
      break_end: clock(row?.break_end) || "",
    };
  });
}

export function SettingsForms({
  shop,
  hours,
  services,
}: {
  shop: PanelShop;
  hours: PanelHours[];
  services: PanelService[];
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <h1 className="text-xl font-semibold">Ayarlar</h1>
      <ProfileForm shop={shop} />
      <HoursForm initial={hoursFrom(hours)} />
      <ServicesForm initial={services} />
      <RulesForm shop={shop} />
      <section className="flex flex-col gap-3">
        <h2 className="panel-eyebrow">WhatsApp hatırlatma</h2>
        <p className="text-sm text-muted-foreground">
          Müşterilere randevularını elle ya da otomatik hatırlatın.
        </p>
        <Link
          href="/panel/ayarlar/whatsapp"
          data-slot="button"
          className={cn(buttonVariants({ variant: "outline" }), "h-12")}
        >
          WhatsApp ayarları
        </Link>
      </section>
      <RetentionForm initial={shop.retention_days} />
      <AccountForm />
    </div>
  );
}

function ProfileForm({ shop }: { shop: PanelShop }) {
  const [name, setName] = useState(shop.name);
  const [phone, setPhone] = useState(shop.phone ?? "");
  const [address, setAddress] = useState(shop.address ?? "");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await updateShopProfile({ name, phone, address });
          if (!result.ok) toast.error(result.message);
          else toast.success("Dükkân bilgileri kaydedildi.");
        });
      }}
    >
      <h2 className="panel-eyebrow">Dükkân</h2>
      <Label htmlFor="shop-name">Ad</Label>
      <Input id="shop-name" value={name} onChange={(event) => setName(event.target.value)} className="h-12 px-3" />
      <Label htmlFor="shop-phone">Telefon</Label>
      <Input id="shop-phone" value={phone} onChange={(event) => setPhone(event.target.value)} className="h-12 px-3" />
      <Label htmlFor="shop-address">Adres</Label>
      <Input id="shop-address" value={address} onChange={(event) => setAddress(event.target.value)} className="h-12 px-3" />
      <p className="text-sm text-muted-foreground">Kısa ad (değiştirilemez): {shop.slug}</p>
      <Button type="submit" className="h-12" disabled={pending}>Kaydet</Button>
    </form>
  );
}

function HoursForm({ initial }: { initial: WorkingDayInput[] }) {
  const [days, setDays] = useState(initial);
  const [pending, startTransition] = useTransition();

  function update(weekday: number, patch: Partial<WorkingDayInput>) {
    setDays((current) =>
      current.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)),
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await updateWorkingHours(
            days.map((day) => ({
              ...day,
              open_time: day.is_closed ? null : day.open_time,
              close_time: day.is_closed ? null : day.close_time,
              break_start: day.break_start || null,
              break_end: day.break_end || null,
            })),
          );
          if (!result.ok) toast.error(result.message);
          else toast.success("Çalışma saatleri kaydedildi.");
        });
      }}
    >
      <h2 className="panel-eyebrow">Çalışma saatleri</h2>
      {days.map((day) => (
        <div key={day.weekday} className="flex flex-col gap-2 rounded-xl border p-3">
          <div className="flex items-center justify-between">
            <p className="font-medium">{WEEKDAY_NAMES[day.weekday]}</p>
            <label className="flex items-center gap-2 text-sm">
              Kapalı
              <Switch
                checked={day.is_closed}
                onCheckedChange={(checked) => update(day.weekday, { is_closed: checked })}
              />
            </label>
          </div>
          {!day.is_closed ? (
            <div className="grid grid-cols-2 gap-2">
              <TimeField label="Açılış">
                <TimeSelect aria-label="Açılış" value={day.open_time ?? ""} onChange={(value) => update(day.weekday, { open_time: value })} />
              </TimeField>
              <TimeField label="Kapanış">
                <TimeSelect aria-label="Kapanış" value={day.close_time ?? ""} onChange={(value) => update(day.weekday, { close_time: value })} />
              </TimeField>
              <TimeField label="Mola başlangıç">
                <TimeSelect
                  aria-label="Mola başlangıç"
                  allowEmpty
                  emptyLabel="Mola yok"
                  value={day.break_start ?? ""}
                  onChange={(value) =>
                    update(
                      day.weekday,
                      value ? { break_start: value } : { break_start: "", break_end: "" },
                    )
                  }
                />
              </TimeField>
              <TimeField label="Mola bitiş">
                <TimeSelect
                  aria-label="Mola bitiş"
                  allowEmpty
                  emptyLabel="Mola yok"
                  value={day.break_end ?? ""}
                  onChange={(value) => update(day.weekday, { break_end: value })}
                />
              </TimeField>
            </div>
          ) : null}
        </div>
      ))}
      <Button type="submit" className="h-12" disabled={pending}>Kaydet</Button>
    </form>
  );
}

type ServiceDraft = PanelService & { key: string };

function TimeField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs" style={{ color: "var(--site-muted)" }}>
        {label}
      </span>
      {children}
    </div>
  );
}

function ServicesForm({ initial }: { initial: PanelService[] }) {
  const [rows, setRows] = useState<ServiceDraft[]>(
    initial.map((service) => ({ ...service, key: service.id })),
  );
  const [pending, startTransition] = useTransition();

  function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= rows.length) return;
    const copy = [...rows];
    const [item] = copy.splice(index, 1);
    copy.splice(next, 0, item);
    setRows(copy);
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const keys = rows.map((row) => row.key);
        startTransition(async () => {
          const result = await saveServices(
            rows.map((row, index) => ({
              id: row.id || null,
              name: row.name,
              duration_minutes: Number(row.duration_minutes),
              price: row.price,
              is_active: row.is_active,
              sort_order: index,
            })),
          );
          const ids = "ids" in result ? result.ids : undefined;
          if (ids) {
            setRows((current) =>
              current.map((row) => ({ ...row, id: row.id || ids[keys.indexOf(row.key)] || "" })),
            );
          }
          if (!result.ok) toast.error(result.message);
          else toast.success("Hizmetler kaydedildi.");
        });
      }}
    >
      <h2 className="panel-eyebrow">Hizmetler</h2>
      {rows.map((row, index) => (
        <div key={row.key} className="flex flex-col gap-2 rounded-xl border p-3">
          <Input value={row.name} onChange={(event) => setRows(updateRow(rows, index, { name: event.target.value }))} className="h-12 px-3" aria-label="Hizmet adı" />
          <div className="grid grid-cols-2 gap-2">
            <Input type="number" min={5} value={row.duration_minutes} onChange={(event) => setRows(updateRow(rows, index, { duration_minutes: Number(event.target.value) }))} className="h-12 px-3" aria-label="Süre dakika" />
            <Input type="number" min={0} value={row.price ?? ""} onChange={(event) => setRows(updateRow(rows, index, { price: event.target.value === "" ? null : Number(event.target.value) }))} className="h-12 px-3" aria-label="Fiyat" placeholder="Fiyat" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm">
              Aktif
              <Switch checked={row.is_active} onCheckedChange={(checked) => setRows(updateRow(rows, index, { is_active: checked }))} />
            </label>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-10" onClick={() => move(index, -1)}>Yukarı</Button>
              <Button type="button" variant="outline" className="h-10" onClick={() => move(index, 1)}>Aşağı</Button>
            </div>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="h-12"
        onClick={() =>
          setRows([
            ...rows,
            {
              key: `new-${rows.length}`,
              id: "",
              name: "",
              duration_minutes: 30,
              price: null,
              is_active: true,
              sort_order: rows.length,
            },
          ])
        }
      >
        Hizmet ekle
      </Button>
      <Button type="submit" className="h-12" disabled={pending}>Kaydet</Button>
    </form>
  );
}

function updateRow(rows: ServiceDraft[], index: number, patch: Partial<ServiceDraft>) {
  return rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row));
}

function RulesForm({ shop }: { shop: PanelShop }) {
  const [step, setStep] = useState<10 | 15 | 20 | 30>(
    ([10, 15, 20, 30] as const).includes(shop.slot_step_minutes as 10 | 15 | 20 | 30)
      ? (shop.slot_step_minutes as 10 | 15 | 20 | 30)
      : 15,
  );
  const [windowDays, setWindowDays] = useState(shop.booking_window_days);
  const [notice, setNotice] = useState(shop.min_notice_minutes);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await updateBookingRules({
            slot_step_minutes: step,
            booking_window_days: windowDays,
            min_notice_minutes: notice,
          });
          if (!result.ok) toast.error(result.message);
          else toast.success("Randevu ayarları kaydedildi.");
        });
      }}
    >
      <h2 className="panel-eyebrow">Randevu ayarları</h2>
      <Label htmlFor="slot-step">Slot aralığı</Label>
      <select
        id="slot-step"
        value={step}
        onChange={(event) => setStep(Number(event.target.value) as 10 | 15 | 20 | 30)}
        className="h-12 rounded-lg border px-3"
      >
        {[10, 15, 20, 30].map((value) => (
          <option key={value} value={value}>{value} dk</option>
        ))}
      </select>
      <Label htmlFor="window">Kaç gün ileriye</Label>
      <Input id="window" type="number" min={7} max={60} value={windowDays} onChange={(event) => setWindowDays(Number(event.target.value))} className="h-12 px-3" />
      <Label htmlFor="notice">En az kaç dk önceden</Label>
      <Input id="notice" type="number" min={0} max={1440} value={notice} onChange={(event) => setNotice(Number(event.target.value))} className="h-12 px-3" />
      <Button type="submit" className="h-12" disabled={pending}>Kaydet</Button>
    </form>
  );
}
