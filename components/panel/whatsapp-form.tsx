"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { updateWhatsAppSettings } from "@/app/panel/whatsapp-actions";
import { WhatsAppConnectionCard } from "@/components/panel/whatsapp-connection";
import { TimeSelect } from "@/components/time-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  BAILEYS_DAILY_MAX,
  CLOUD_DAILY_MAX,
  type ConnectionView,
} from "@/lib/whatsapp/connection";
import {
  MANUAL_TEMPLATE_MAX,
  MESSAGE_FIELDS,
  renderManualTemplate,
  type MessageField,
  type MessageValues,
  type TemplateVariable,
} from "@/lib/whatsapp/message";
import type { WhatsAppSettingsForm } from "@/lib/whatsapp/panel-data";
import {
  REMIND_BEFORE_MAX,
  REMIND_BEFORE_MIN,
  REMIND_BEFORE_PRESETS,
} from "@/lib/whatsapp/schedule";

const CUSTOM_UNITS = [
  { minutes: 1, label: "dakika önce" },
  { minutes: 60, label: "saat önce" },
] as const;

const isPreset = (minutes: number) =>
  REMIND_BEFORE_PRESETS.some((preset) => preset.minutes === minutes);

const MODES = [
  {
    value: "off",
    label: "Kapalı",
    help: "Hatırlatma butonu görünmez, mesaj gönderilmez.",
  },
  {
    value: "manual",
    label: "Sadece elle",
    help: "Randevuda “WhatsApp'tan hatırlat” butonu çıkar; mesajı kendi WhatsApp'ınızdan siz gönderirsiniz.",
  },
  {
    value: "auto",
    label: "Otomatik",
    help: "Mesajlar kendiliğinden gider; elle hatırlatma butonu da kalır.",
  },
] as const;

const PROVIDERS = [
  {
    value: "baileys",
    label: "Kendi numaram (Baileys)",
    help: "Dükkânın WhatsApp numarası QR ile bağlanır; mesaj aşağıdaki metinle o numaradan gider.",
  },
  {
    value: "cloud",
    label: "WhatsApp Business Cloud API",
    help: "Meta'nın resmî yolu. Onaylı mesaj şablonu gerekir.",
  },
] as const;

export function WhatsAppForm({
  initial,
  available,
  configured,
  connection,
  problem,
  daily,
  preview,
}: {
  initial: WhatsAppSettingsForm;
  /** false: veritabanında WhatsApp tabloları yok (0008 çalışmadı). */
  available: boolean;
  /** Cloud API bilgileri sunucuda tanımlı. */
  configured: boolean;
  connection: ConnectionView;
  problem: { reason: string; detail: string | null } | null;
  /** Cron günde bir kez çalışıyorsa çalıştığı saat aralığı. */
  daily: { from: string; until: string } | null;
  preview: MessageValues;
}) {
  const [form, setForm] = useState(initial);
  const [customTime, setCustomTime] = useState(!isPreset(initial.remindBeforeMinutes));
  const [customUnit, setCustomUnit] = useState(initial.remindBeforeMinutes % 60 === 0 ? 60 : 1);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [connected, setConnected] = useState(connection.state === "connected");

  const cloud = form.provider === "cloud";
  // Açık olan otomatik mod, bağlantı koptu diye seçilemez görünmez.
  const autoAvailable = cloud
    ? configured
    : connected || (initial.mode === "auto" && initial.provider === "baileys");
  const dailyCloud = cloud ? daily : null;

  function update(patch: Partial<WhatsAppSettingsForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updateVariable(index: number, patch: Partial<TemplateVariable>) {
    update({
      templateVariables: form.templateVariables.map((variable, position) =>
        position === index ? { ...variable, ...patch } : variable,
      ),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await updateWhatsAppSettings(form);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success("WhatsApp ayarları kaydedildi.");
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/panel/ayarlar" className="w-fit text-sm underline underline-offset-4">
          ← Ayarlar
        </Link>
        <h1 className="text-xl font-semibold">WhatsApp hatırlatma</h1>
      </div>

      {!available ? (
        <p role="alert" className="site-alert text-sm">
          WhatsApp ayarları yüklenemedi. Veritabanı güncellemesi (0008) henüz çalıştırılmamış
          olabilir.
        </p>
      ) : (
        <form className="flex flex-col gap-10" onSubmit={submit}>
          <fieldset className="flex flex-col gap-3">
            <legend className="panel-eyebrow mb-3">Otomatik gönderim yolu</legend>
            {PROVIDERS.map((provider) => (
              <label key={provider.value} className="flex items-start gap-3 rounded-xl border p-3">
                <input
                  type="radio"
                  name="whatsapp-provider"
                  value={provider.value}
                  checked={form.provider === provider.value}
                  onChange={() =>
                    update({
                      provider: provider.value,
                      dailyLimit:
                        provider.value === "baileys"
                          ? Math.min(form.dailyLimit, BAILEYS_DAILY_MAX)
                          : form.dailyLimit,
                    })
                  }
                  className="mt-0.5 size-5 shrink-0"
                  style={{ accentColor: "var(--site-brand)" }}
                />
                <span className="flex flex-col gap-1">
                  <span className="font-medium">{provider.label}</span>
                  <span className="text-sm text-muted-foreground">{provider.help}</span>
                </span>
              </label>
            ))}
            {cloud ? null : (
              <WhatsAppConnectionCard initial={connection} onConnectedChange={setConnected} />
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="panel-eyebrow mb-3">Mod</legend>
            {!cloud && !autoAvailable ? (
              <p className="text-sm text-muted-foreground">
                Otomatik mod, numaranız bağlanınca seçilebilir.
              </p>
            ) : null}
            {cloud && !configured ? (
              <p role="status" className="site-alert rounded-xl border border-current p-3 text-sm">
                Sunucuda WhatsApp API bilgileri eksik; otomatik mod seçilemez.
              </p>
            ) : null}
            {problem && form.provider === initial.provider && (cloud ? configured : connected) ? (
              <div role="status" className="site-alert rounded-xl border border-current p-3 text-sm">
                <p>
                  Otomatik gönderim çalışmıyor: {problem.reason} Bu sırada müşterilere elle
                  hatırlatın.
                </p>
                {problem.detail ? (
                  <p className="mt-1 text-xs break-words">{problem.detail}</p>
                ) : null}
              </div>
            ) : null}
            {MODES.map((mode) => {
              const disabled = mode.value === "auto" && !autoAvailable;
              return (
                <label
                  key={mode.value}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3",
                    disabled && "opacity-60",
                  )}
                >
                  <input
                    type="radio"
                    name="whatsapp-mode"
                    value={mode.value}
                    checked={form.mode === mode.value}
                    disabled={disabled}
                    onChange={() => update({ mode: mode.value })}
                    className="mt-0.5 size-5 shrink-0"
                    style={{ accentColor: "var(--site-brand)" }}
                  />
                  <span className="flex flex-col gap-1">
                    <span className="font-medium">{mode.label}</span>
                    <span className="text-sm text-muted-foreground">{mode.help}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <section className="flex flex-col gap-3">
            <h2 className="panel-eyebrow">{cloud ? "Elle hatırlatma metni" : "Hatırlatma metni"}</h2>
            <Label htmlFor="manual-template">Mesaj</Label>
            <textarea
              id="manual-template"
              rows={5}
              maxLength={MANUAL_TEMPLATE_MAX}
              value={form.manualTemplate}
              onChange={(event) => update({ manualTemplate: event.target.value })}
              className="rounded-lg border p-3 text-base md:text-sm"
              aria-describedby="manual-template-help"
            />
            <p id="manual-template-help" className="text-sm text-muted-foreground">
              Kullanılabilen alanlar: {MESSAGE_FIELDS.map((field) => `{${field.key}}`).join(", ")}
            </p>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">Örnek</p>
              <p className="mt-1 text-sm break-words whitespace-pre-wrap">
                {renderManualTemplate(form.manualTemplate, preview)}
              </p>
            </div>
          </section>

          {form.mode !== "off" ? (
            <section className="flex flex-col gap-3">
              <h2 className="panel-eyebrow">Hatırlatma zamanı</h2>
              <Label htmlFor="remind-before">Randevudan ne kadar önce</Label>
              <select
                id="remind-before"
                value={customTime ? "custom" : form.remindBeforeMinutes}
                onChange={(event) => {
                  const custom = event.target.value === "custom";
                  setCustomTime(custom);
                  if (custom) setCustomUnit(form.remindBeforeMinutes % 60 === 0 ? 60 : 1);
                  else update({ remindBeforeMinutes: Number(event.target.value) });
                }}
                className="h-12 rounded-lg border px-3"
              >
                {REMIND_BEFORE_PRESETS.map((preset) => (
                  <option
                    key={preset.minutes}
                    value={preset.minutes}
                    disabled={
                      form.mode === "auto" && dailyCloud !== null && preset.minutes < 24 * 60
                    }
                  >
                    {preset.label}
                  </option>
                ))}
                <option value="custom">Özel</option>
              </select>
              {customTime ? (
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    aria-label="Özel süre"
                    type="number"
                    step={1}
                    min={Math.ceil(REMIND_BEFORE_MIN / customUnit)}
                    max={REMIND_BEFORE_MAX / customUnit}
                    required
                    value={form.remindBeforeMinutes / customUnit || ""}
                    onChange={(event) =>
                      update({ remindBeforeMinutes: Number(event.target.value) * customUnit })
                    }
                    className="h-12 px-3"
                  />
                  <select
                    aria-label="Özel sürenin birimi"
                    value={customUnit}
                    onChange={(event) => {
                      const unit = Number(event.target.value);
                      update({ remindBeforeMinutes: (form.remindBeforeMinutes / customUnit) * unit });
                      setCustomUnit(unit);
                    }}
                    className="h-12 min-w-0 rounded-lg border px-3"
                  >
                    {CUSTOM_UNITS.map((unit) => (
                      <option key={unit.minutes} value={unit.minutes}>
                        {unit.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <p className="text-sm text-muted-foreground">
                {form.mode === "auto"
                  ? "Bu zaman gönderim saatlerinin dışına düşerse mesaj aralık açılınca gider. Randevuya 15 dakikadan az kaldıysa gitmez; listeden elle hatırlatırsınız."
                  : "Bugünün WhatsApp listesinde kimi ne zaman hatırlatacağınızı gösterir."}
              </p>
            </section>
          ) : null}

          {form.mode === "auto" ? (
            <section className="flex flex-col gap-3">
              <h2 className="panel-eyebrow">Otomatik gönderim</h2>
              {dailyCloud ? (
                <p className="text-sm text-muted-foreground">
                  Gönderim günde bir kez, {dailyCloud.from}–{dailyCloud.until} arasında başlar.
                </p>
              ) : null}
              {cloud ? null : (
                <p className="text-sm text-muted-foreground">
                  Mesajlar arasında 45–180 saniye beklenir; aynı saate yığılan hatırlatmalar
                  gecikebilir.
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                Randevusunu hatırlatma zamanından sonra alan müşteriye otomatik mesaj gitmez.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">En erken saat</span>
                  <TimeSelect
                    aria-label="En erken gönderim saati"
                    value={form.sendFrom}
                    onChange={(value) => update({ sendFrom: value })}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">En geç saat</span>
                  <TimeSelect
                    aria-label="En geç gönderim saati"
                    value={form.sendUntil}
                    onChange={(value) => update({ sendUntil: value })}
                  />
                </div>
              </div>
              <Label htmlFor="daily-limit">Günlük mesaj limiti</Label>
              <Input
                id="daily-limit"
                type="number"
                min={1}
                max={cloud ? CLOUD_DAILY_MAX : BAILEYS_DAILY_MAX}
                required
                value={form.dailyLimit || ""}
                onChange={(event) => update({ dailyLimit: Number(event.target.value) })}
                className="h-12 px-3"
              />
            </section>
          ) : null}

          {form.mode === "auto" && cloud ? (
            <section className="flex flex-col gap-3">
              <h2 className="panel-eyebrow">Meta şablonu</h2>
              <Label htmlFor="template-name">Meta onaylı şablon adı</Label>
              <Input
                id="template-name"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="randevu_hatirlatma"
                value={form.templateName}
                onChange={(event) => update({ templateName: event.target.value })}
                className="h-12 px-3"
              />
              <Label htmlFor="template-language">Şablon dili</Label>
              <Input
                id="template-language"
                required
                autoCapitalize="none"
                value={form.templateLanguage}
                onChange={(event) => update({ templateLanguage: event.target.value })}
                className="h-12 px-3"
              />
              <p className="text-sm font-medium">Şablon değişkenleri</p>
              <p className="text-sm text-muted-foreground">
                Şablondaki her değişkeni aynı adla ekleyin: {"{{1}}"} için 1, {"{{musteri}}"} için
                musteri.
              </p>
              {form.templateVariables.map((variable, index) => (
                <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <Input
                    aria-label={`${index + 1}. değişkenin adı`}
                    required
                    autoCapitalize="none"
                    value={variable.name}
                    onChange={(event) => updateVariable(index, { name: event.target.value })}
                    className="h-12 px-3"
                  />
                  <select
                    aria-label={`${index + 1}. değişkenin değeri`}
                    value={variable.field}
                    onChange={(event) =>
                      updateVariable(index, { field: event.target.value as MessageField })
                    }
                    className="h-12 min-w-0 rounded-lg border px-3"
                  >
                    {MESSAGE_FIELDS.map((field) => (
                      <option key={field.key} value={field.key}>
                        {field.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12"
                    aria-label={`${index + 1}. değişkeni sil`}
                    onClick={() =>
                      update({
                        templateVariables: form.templateVariables.filter(
                          (_, position) => position !== index,
                        ),
                      })
                    }
                  >
                    Sil
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="h-12"
                onClick={() =>
                  update({
                    templateVariables: [
                      ...form.templateVariables,
                      {
                        name: String(form.templateVariables.length + 1),
                        field:
                          MESSAGE_FIELDS[form.templateVariables.length % MESSAGE_FIELDS.length].key,
                      },
                    ],
                  })
                }
              >
                Değişken ekle
              </Button>
            </section>
          ) : null}

          <div className="flex flex-col gap-3">
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-12" disabled={pending}>
              {pending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
