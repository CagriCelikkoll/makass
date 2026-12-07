import Image from "next/image";
import Link from "next/link";
import {
  Droplets,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wind,
} from "lucide-react";

import { AboutSection } from "@/components/site/about-section";
import { GalleryGrid } from "@/components/site/gallery-grid";
import { SiteHeader } from "@/components/site/site-header";
import { formatTrMobile, toTelHref, toWhatsAppHref } from "@/lib/phone";
import type { PublicSite } from "@/lib/public-shop";
import type { PublicHourLine } from "@/lib/site-hours";

const hygieneIcons = [ShieldCheck, Sparkles, Wind, Droplets];

function money(price: number) {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: Number.isInteger(price) ? 0 : 2,
  }).format(price);
}

export function ShopSite({
  site,
  hours,
}: {
  site: PublicSite;
  hours: PublicHourLine[];
}) {
  const { shop, content, gallery, siteServices, showPrices } = site;
  const phone = content.contact?.phone ?? shop.phone;
  const tel = phone ? toTelHref(phone) : null;
  const vipWhatsApp = content.contact
    ? toWhatsAppHref(
        content.contact.whatsapp,
        "Merhaba, VIP hizmet hakkında bilgi almak istiyorum.",
      )
    : null;
  const contactWhatsApp = content.contact
    ? toWhatsAppHref(content.contact.whatsapp, "Merhaba")
    : null;

  return (
    <div id="top">
      <SiteHeader
        slug={shop.slug}
        name={shop.name}
        visible={{
          services: siteServices.length > 0,
          gallery: gallery.length > 0,
          contact: content.contact !== null,
          location: content.contact !== null || hours.length > 0,
        }}
      />

      {content.hero ? (
        <section className="relative flex min-h-[88dvh] items-end">
          {content.hero.imageUrl ? (
            <>
              <Image
                src={content.hero.imageUrl}
                alt=""
                fill
                priority
                unoptimized
                className="object-cover"
                sizes="100vw"
              />
              <div className="absolute inset-0" style={{ background: "color-mix(in srgb, var(--site-bg) 72%, transparent)" }} />
            </>
          ) : (
            <div className="absolute inset-0" style={{ background: "var(--site-bg)" }}>
              <div
                className="absolute inset-8 border opacity-40"
                style={{ borderColor: "var(--site-brand)" }}
              />
            </div>
          )}
          <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-20">
            <p
              className="text-xs tracking-[0.28em] uppercase"
              style={{ color: "var(--site-brand)" }}
            >
              {content.hero.eyebrow}
            </p>
            <h1
              className="text-5xl leading-tight md:text-7xl"
              style={{ fontFamily: "var(--font-site-display), serif" }}
            >
              <span className="block">{content.hero.titleLine1}</span>
              <span className="block italic" style={{ color: "var(--site-brand)" }}>
                {content.hero.titleLine2}
              </span>
            </h1>
            <p className="max-w-xl text-lg" style={{ color: "var(--site-muted)" }}>
              {content.hero.subtitle}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/${shop.slug}/randevu`}
                className="inline-flex h-12 items-center rounded-full px-6 text-sm font-medium"
                style={{ background: "var(--site-brand)", color: "var(--site-brand-fg)" }}
              >
                Randevu Al
              </Link>
              {tel && phone ? (
                <a
                  href={tel}
                  className="inline-flex h-12 items-center rounded-full border px-6 text-sm"
                  style={{ borderColor: "var(--site-brand)", color: "var(--site-text)" }}
                >
                  {formatTrMobile(phone)}
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {content.stats ? (
        <section
          className="border-y"
          style={{ borderColor: "var(--site-border)", background: "var(--site-surface)" }}
        >
          <div className="mx-auto grid w-full max-w-6xl grid-cols-3">
            {content.stats.map((stat) => (
              <div key={stat.label} className="px-4 py-8 text-center">
                <p
                  className="text-2xl md:text-4xl"
                  style={{ color: "var(--site-brand)", fontFamily: "var(--font-site-display), serif" }}
                >
                  {stat.value}
                </p>
                <p className="mt-2 text-xs md:text-sm" style={{ color: "var(--site-muted)" }}>
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {content.about ? (
        <AboutSection
          title={content.about.title}
          short={content.about.short}
          full={content.about.full}
        />
      ) : null}

      {content.hygiene ? (
        <section className="mx-auto w-full max-w-6xl px-4 py-8">
          <h2 className="text-3xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
            {content.hygiene.title}
          </h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-2">
            {content.hygiene.items.map((item, index) => {
              const Icon = hygieneIcons[index % hygieneIcons.length];
              return (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-2xl border p-4"
                  style={{ borderColor: "var(--site-border)", background: "var(--site-surface)" }}
                >
                  <Icon className="mt-0.5 size-5 shrink-0" style={{ color: "var(--site-brand)" }} />
                  <span>{item}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {siteServices.length > 0 ? (
        <section id="hizmetlerimiz" className="scroll-mt-24 mx-auto w-full max-w-6xl px-4 py-16">
          <h2 className="text-3xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
            Hizmetlerimiz
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {siteServices.map((service) => (
              <article
                key={service.id}
                className="overflow-hidden rounded-2xl border"
                style={{ borderColor: "var(--site-border)", background: "var(--site-surface)" }}
              >
                <div className="relative h-44" style={{ background: "var(--site-bg)" }}>
                  {service.image_url ? (
                    <Image
                      src={service.image_url}
                      alt=""
                      fill
                      unoptimized
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, 50vw"
                    />
                  ) : (
                    <div className="grid h-full place-items-center" style={{ color: "var(--site-brand)" }}>
                      <Scissors className="size-8" />
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-3 p-5">
                  <h3 className="text-xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
                    {service.name}
                  </h3>
                  {service.description ? (
                    <p style={{ color: "var(--site-muted)" }}>{service.description}</p>
                  ) : null}
                  <p className="text-sm" style={{ color: "var(--site-muted)" }}>
                    {service.duration_minutes} dk
                    {showPrices && service.price != null ? ` · ${money(service.price)}` : ""}
                  </p>
                  <Link
                    href={`/${shop.slug}/randevu`}
                    className="text-sm underline underline-offset-4"
                    style={{ color: "var(--site-brand)" }}
                  >
                    Randevu Al
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {content.vip ? (
        <section className="mx-auto w-full max-w-6xl px-4 py-8">
          <div
            className="rounded-3xl border p-6 md:p-10"
            style={{ borderColor: "var(--site-brand)", background: "var(--site-surface)" }}
          >
            <h2 className="text-3xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
              {content.vip.title}
            </h2>
            {content.vip.intro ? (
              <p className="mt-3" style={{ color: "var(--site-muted)" }}>
                {content.vip.intro}
              </p>
            ) : null}
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {content.vip.items.map((item) => (
                <div key={item.title}>
                  <h3 style={{ color: "var(--site-brand-soft)" }}>{item.title}</h3>
                  <p className="mt-2" style={{ color: "var(--site-muted)" }}>
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              {tel ? (
                <a
                  href={tel}
                  className="inline-flex h-12 items-center rounded-full px-5 text-sm font-medium"
                  style={{ background: "var(--site-brand)", color: "var(--site-brand-fg)" }}
                >
                  Arayın
                </a>
              ) : null}
              {vipWhatsApp ? (
                <a
                  href={vipWhatsApp}
                  className="inline-flex h-12 items-center rounded-full border px-5 text-sm"
                  style={{ borderColor: "var(--site-brand)" }}
                >
                  WhatsApp&apos;tan yazın
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {gallery.length > 0 ? (
        <section id="galeri" className="scroll-mt-24 mx-auto w-full max-w-6xl px-4 py-16">
          <h2 className="mb-8 text-3xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
            Galeri
          </h2>
          <GalleryGrid items={gallery} />
        </section>
      ) : null}

      {content.contact || hours.length > 0 ? (
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 md:grid-cols-2">
          {content.contact ? (
            <div id="iletisim" className="scroll-mt-24">
              <h2 className="text-3xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
                İletişim
              </h2>
              <div className="mt-6 flex flex-col gap-3 text-sm">
                {toTelHref(content.contact.phone) ? (
                  <a href={toTelHref(content.contact.phone)!} className="underline underline-offset-4">
                    {formatTrMobile(content.contact.phone)}
                  </a>
                ) : null}
                {contactWhatsApp ? (
                  <a href={contactWhatsApp} className="underline underline-offset-4">
                    WhatsApp
                  </a>
                ) : null}
                {content.contact.instagramUrl ? (
                  <a href={content.contact.instagramUrl} className="underline underline-offset-4">
                    Instagram
                  </a>
                ) : null}
                {content.contact.address ? <p>{content.contact.address}</p> : null}
              </div>
            </div>
          ) : null}
          <div id="konum" className="scroll-mt-24">
            <h2 className="text-3xl" style={{ fontFamily: "var(--font-site-display), serif" }}>
              Konum
            </h2>
            {content.contact?.mapsUrl ? (
              <a
                href={content.contact.mapsUrl}
                className="mt-6 inline-flex h-12 items-center rounded-full border px-5 text-sm"
                style={{ borderColor: "var(--site-brand)" }}
              >
                Haritada aç
              </a>
            ) : null}
            {hours.length > 0 ? (
              <table className="mt-6 w-full text-sm">
                <tbody>
                  {hours.map((line) => (
                    <tr
                      key={line.weekday}
                      style={
                        line.isToday
                          ? { background: "var(--site-surface)", color: "var(--site-brand-soft)" }
                          : undefined
                      }
                    >
                      <th className="px-3 py-3 text-left font-medium">
                        {line.name}
                        {line.isToday ? " · Bugün" : ""}
                      </th>
                      <td className="px-3 py-3 text-right">{line.label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </section>
      ) : null}

      {content.closing ? (
        <section className="mx-auto flex w-full max-w-3xl flex-col items-center px-4 py-20 text-center">
          {content.closing.quote ? (
            <p
              className="text-2xl italic md:text-3xl"
              style={{ fontFamily: "var(--font-site-display), serif", color: "var(--site-brand-soft)" }}
            >
              {content.closing.quote}
            </p>
          ) : null}
          <h2
            className="mt-8 text-4xl"
            style={{ fontFamily: "var(--font-site-display), serif" }}
          >
            {content.closing.ctaTitle}
          </h2>
          <p className="mt-3" style={{ color: "var(--site-muted)" }}>
            {content.closing.ctaText}
          </p>
          <Link
            href={`/${shop.slug}/randevu`}
            className="mt-8 inline-flex h-12 items-center rounded-full px-6 text-sm font-medium"
            style={{ background: "var(--site-brand)", color: "var(--site-brand-fg)" }}
          >
            Randevu Al
          </Link>
        </section>
      ) : null}

      <footer
        className="border-t px-4 py-8 text-center text-sm"
        style={{ borderColor: "var(--site-border)", color: "var(--site-muted)" }}
      >
        <p style={{ color: "var(--site-text)" }}>{shop.name}</p>
        <p className="mt-3">
          <Link href="/kvkk" className="underline underline-offset-4">
            KVKK
          </Link>
        </p>
        <p className="mt-3 text-xs">MakaSs ile oluşturuldu</p>
      </footer>
    </div>
  );
}
