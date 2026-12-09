import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Droplets,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Sparkles,
  Wind,
} from "lucide-react";

import { AboutSection } from "@/components/site/about-section";
import { GalleryGrid } from "@/components/site/gallery-grid";
import { HeroImage } from "@/components/site/hero-image";
import { Eyebrow, Section, SectionHeading } from "@/components/site/section";
import { ShopLogo } from "@/components/site/shop-logo";
import { SiteHeader } from "@/components/site/site-header";
import { formatTrMobile, toTelHref, toWhatsAppHref } from "@/lib/phone";
import type { PublicSite } from "@/lib/public-shop";
import type { PublicHourLine } from "@/lib/site-hours";
import { isLocalImage } from "@/lib/image-src";
import type { ShopPaths } from "@/lib/shop-urls";
import { cn } from "@/lib/utils";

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
  paths,
}: {
  site: PublicSite;
  hours: PublicHourLine[];
  paths: ShopPaths;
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
  const letter = shop.name.trim().charAt(0).toLocaleUpperCase("tr") || "M";
  const contactTel = content.contact ? toTelHref(content.contact.phone) : null;

  return (
    <div id="top">
      <SiteHeader
        bookingHref={paths.booking}
        name={shop.name}
        markUrl={content.brand?.markUrl}
        visible={{
          about: content.about !== null,
          services: siteServices.length > 0,
          gallery: gallery.length > 0,
          contact: content.contact !== null,
          location: content.contact !== null || hours.length > 0,
        }}
      />

      {content.hero ? (
        <section
          className={cn(
            "relative flex items-center overflow-hidden",
            content.hero.imageUrl ? "site-hero-photo min-h-svh" : "min-h-[88dvh]",
          )}
        >
          {content.hero.imageUrl ? (
            <HeroImage
              desktop={content.hero.imageUrl}
              mobile={content.hero.imageUrlMobile}
            />
          ) : (
            <div aria-hidden="true" className="site-hero-glow absolute inset-0">
              <span className="site-display absolute top-1/2 right-[-4vw] -translate-y-1/2 text-[clamp(22rem,50vw,46rem)] leading-none text-(--site-brand) opacity-[0.06] select-none lg:right-[4vw]">
                {letter}
              </span>
            </div>
          )}
          <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-7 px-5 pt-28 pb-20">
            <Eyebrow>{content.hero.eyebrow}</Eyebrow>
            <h1 className="site-display text-5xl leading-[1.05] tracking-tight break-words md:text-7xl md:leading-[1.02] lg:text-[5.5rem]">
              <span className="block">{content.hero.titleLine1}</span>
              <span className="block text-(--site-brand) italic">
                {content.hero.titleLine2}
              </span>
            </h1>
            <p className="max-w-xl text-lg leading-8 text-(--site-muted)">
              {content.hero.subtitle}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={paths.booking}
                className="site-btn site-btn-primary"
              >
                Randevu Al
              </Link>
              {tel && phone ? (
                <a href={tel} className="site-btn site-btn-secondary">
                  {formatTrMobile(phone)}
                </a>
              ) : null}
            </div>
            <p className="text-[0.6875rem] tracking-[0.24em] text-(--site-muted)">
              USTALIK · HİJYEN · SAMİMİYET
            </p>
          </div>
        </section>
      ) : (
        <div className="h-16" />
      )}

      {content.stats ? (
        <section className="border-y border-(--site-border)">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-3 px-1 md:px-5">
            {content.stats.map((stat) => (
              <div key={stat.label} className="px-2 py-10 text-center md:py-12">
                <p className="site-display text-3xl text-(--site-brand) md:text-5xl">
                  {stat.value}
                </p>
                <p className="mt-3 text-xs text-(--site-muted) md:text-sm">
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
          highlight={content.about.highlight}
        />
      ) : null}

      {content.hygiene ? (
        <Section>
          <SectionHeading eyebrow="HİJYEN" title={content.hygiene.title} />
          <ul className="mt-12 grid gap-4 md:grid-cols-2">
            {content.hygiene.items.map((item, index) => {
              const Icon = hygieneIcons[index % hygieneIcons.length];
              return (
                <li
                  key={item}
                  className="flex items-start gap-4 rounded-[6px] border border-(--site-border) bg-(--site-surface) p-6"
                >
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.5}
                    className="mt-0.5 size-5 shrink-0 text-(--site-brand)"
                  />
                  <span>{item}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      {siteServices.length > 0 ? (
        <Section id="hizmetlerimiz">
          <SectionHeading eyebrow="HİZMETLERİMİZ" title="Hizmetlerimiz" />
          <div className="mt-6 grid md:grid-cols-2 md:gap-x-16 lg:gap-x-24">
            {siteServices.map((service, index) => (
              <article
                key={service.id}
                className="flex flex-col border-b border-(--site-border) py-10"
              >
                {service.image_url ? (
                  <div className="relative mb-8 aspect-[16/10] overflow-hidden rounded-[6px]">
                    <Image
                      src={service.image_url}
                      alt=""
                      fill
                      unoptimized={!isLocalImage(service.image_url)}
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, 50vw"
                    />
                  </div>
                ) : null}
                <div className="flex flex-1 gap-6">
                  <span
                    aria-hidden="true"
                    className="site-display w-10 shrink-0 text-2xl leading-8 text-(--site-brand)"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
                    <h3 className="site-display text-2xl leading-8">{service.name}</h3>
                    {service.description ? (
                      <p className="leading-7 text-(--site-muted)">
                        {service.description}
                      </p>
                    ) : null}
                    <p className="text-sm text-(--site-muted)">
                      {service.duration_minutes} dk
                      {showPrices && service.price != null
                        ? ` · ${money(service.price)}`
                        : ""}
                    </p>
                    <Link
                      href={paths.booking}
                      className="pt-2 text-sm text-(--site-brand) transition-colors hover:text-(--site-brand-soft)"
                    >
                      Randevu Al →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </Section>
      ) : null}

      {content.vip ? (
        <Section>
          <div className="site-vip px-6 py-10 md:p-14">
            <SectionHeading eyebrow="VIP" title={content.vip.title} />
            {content.vip.intro ? (
              <p className="mt-5 text-(--site-muted)">{content.vip.intro}</p>
            ) : null}
            <div className="mt-10 grid gap-8 md:grid-cols-2 md:gap-12">
              {content.vip.items.map((item) => (
                <div key={item.title}>
                  <h3 className="site-display text-xl text-(--site-brand-soft)">
                    {item.title}
                  </h3>
                  <p className="mt-3 leading-7 text-(--site-muted)">{item.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap gap-3">
              {tel ? (
                <a href={tel} className="site-btn site-btn-primary">
                  Arayın
                </a>
              ) : null}
              {vipWhatsApp ? (
                <a href={vipWhatsApp} className="site-btn site-btn-secondary">
                  WhatsApp&apos;tan yazın
                </a>
              ) : null}
            </div>
          </div>
        </Section>
      ) : null}

      {gallery.length > 0 ? (
        <Section id="galeri">
          <SectionHeading eyebrow="GALERİ" title="Galeri" />
          <div className="mt-12">
            <GalleryGrid items={gallery} />
          </div>
        </Section>
      ) : null}

      {content.contact || hours.length > 0 ? (
        <Section id="iletisim">
          <SectionHeading eyebrow="İLETİŞİM" title="İletişim" />
          <div className="mt-12 grid gap-14 md:grid-cols-2 md:gap-16 lg:gap-24">
            {content.contact ? (
              <ul className="self-start">
                {contactTel ? (
                  <ContactRow href={contactTel} icon={<Phone {...rowIcon} />}>
                    {formatTrMobile(content.contact.phone)}
                  </ContactRow>
                ) : null}
                {contactWhatsApp ? (
                  <ContactRow
                    href={contactWhatsApp}
                    icon={<MessageCircle {...rowIcon} />}
                  >
                    WhatsApp
                  </ContactRow>
                ) : null}
                {content.contact.instagramUrl ? (
                  <ContactRow
                    href={content.contact.instagramUrl}
                    icon={<InstagramIcon />}
                  >
                    Instagram
                  </ContactRow>
                ) : null}
                {content.contact.address ? (
                  <ContactRow icon={<MapPin {...rowIcon} />}>
                    {content.contact.address}
                  </ContactRow>
                ) : null}
                {content.contact.mapsUrl ? (
                  <ContactRow
                    href={content.contact.mapsUrl}
                    icon={<Navigation {...rowIcon} />}
                  >
                    Haritada aç
                  </ContactRow>
                ) : null}
              </ul>
            ) : null}
            {hours.length > 0 ? (
              <div>
                <h3 className="site-display text-2xl">Çalışma saatleri</h3>
                <table className="mt-5 w-full text-sm">
                  <tbody>
                    {hours.map((line) => (
                      <tr
                        key={line.weekday}
                        className={cn(
                          "border-b border-(--site-border)",
                          line.isToday &&
                            "bg-(--site-surface) text-(--site-brand-soft)",
                        )}
                      >
                        <th
                          scope="row"
                          className="px-3 py-3.5 text-left font-medium"
                        >
                          {line.name}
                          {line.isToday ? " · Bugün" : ""}
                        </th>
                        <td
                          className={cn(
                            "px-3 py-3.5 text-right tabular-nums",
                            !line.isToday && "text-(--site-muted)",
                          )}
                        >
                          {line.label}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}

      {content.closing ? (
        <Section className="flex max-w-3xl flex-col items-center text-center">
          {content.closing.quote ? (
            <p className="site-display mb-12 text-2xl leading-snug text-(--site-brand-soft) italic md:text-3xl">
              {content.closing.quote}
            </p>
          ) : null}
          {content.brand?.logoUrl ? (
            <ShopLogo
              src={content.brand.logoUrl}
              alt={`${shop.name} logosu`}
              className="mb-10 w-[180px] md:w-[220px]"
            />
          ) : null}
          <h2 className="site-display text-4xl leading-tight md:text-5xl">
            {content.closing.ctaTitle}
          </h2>
          <p className="mt-4 text-(--site-muted)">{content.closing.ctaText}</p>
          <Link
            href={paths.booking}
            className="site-btn site-btn-primary mt-10"
          >
            Randevu Al
          </Link>
        </Section>
      ) : null}

      <footer className="border-t border-(--site-border) px-5 py-10 text-center text-sm text-(--site-muted)">
        {content.brand?.logoUrl ? (
          <ShopLogo
            src={content.brand.logoUrl}
            alt=""
            className="mx-auto mb-5 w-[120px]"
          />
        ) : null}
        <p className="text-(--site-text)">{shop.name}</p>
        <p className="mt-3">
          <Link
            href={paths.kvkk}
            className="underline underline-offset-4 transition-colors hover:text-(--site-brand)"
          >
            KVKK
          </Link>
        </p>
        <p className="mt-3 text-xs">
          <Link href={paths.platform} className="transition-colors hover:text-(--site-brand)">
            MakaSs ile oluşturuldu
          </Link>
        </p>
      </footer>
    </div>
  );
}

const rowIcon = {
  "aria-hidden": true,
  strokeWidth: 1.5,
  className: "size-5",
} as const;

function ContactRow({
  href,
  icon,
  children,
}: {
  href?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="shrink-0 text-(--site-brand)">{icon}</span>
      <span className="min-w-0">{children}</span>
    </>
  );

  return (
    <li className="border-b border-(--site-border)">
      {href ? (
        <a
          href={href}
          className="flex items-center gap-4 py-5 transition-colors hover:text-(--site-brand)"
        >
          {body}
        </a>
      ) : (
        <div className="flex items-center gap-4 py-5">{body}</div>
      )}
    </li>
  );
}

/** lucide-react marka ikonlarını içermiyor. */
function InstagramIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rowIcon}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </svg>
  );
}
