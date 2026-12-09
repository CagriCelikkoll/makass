import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BookingFlow } from "@/components/booking/booking-flow";
import { ShopFrame } from "@/components/site/shop-frame";
import { ShopMark } from "@/components/site/shop-logo";
import { buildBookingDays } from "@/lib/booking-days";
import { formatTrMobile, toTelHref } from "@/lib/phone";
import { getBookableShop, getPublicSite } from "@/lib/public-shop";
import { shopLinks } from "@/lib/shop-request";
import { brandIcons } from "@/lib/site-metadata";
import { DEFAULT_THEME } from "@/lib/site-schema";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await io();
  const { slug } = await params;
  const data = await getBookableShop(slug);
  if (!data) return { title: "MakaSs" };
  const site = await getPublicSite(slug);
  const { urls } = await shopLinks(data.shop.slug);

  return {
    title: `${data.shop.name} — Online Randevu | MakaSs`,
    description: `${data.shop.name} için online randevu alın.`,
    ...brandIcons(site?.content.brand),
    alternates: { canonical: urls.booking },
  };
}

export default async function BookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await io();
  const { slug } = await params;
  const data = await getBookableShop(slug);
  if (!data) notFound();

  return (
    <Suspense
      fallback={
        <ShopFrame theme={DEFAULT_THEME}>
          <main className="mx-auto flex min-h-dvh w-full max-w-lg items-center px-4">
            <p className="text-sm text-(--site-muted)">Yükleniyor…</p>
          </main>
        </ShopFrame>
      }
    >
      <BookingClock data={data} />
    </Suspense>
  );
}

async function BookingClock({
  data,
}: {
  data: NonNullable<Awaited<ReturnType<typeof getBookableShop>>>;
}) {
  await io();
  const days = buildBookingDays({
    now: new Date(),
    timeZone: data.shop.timezone,
    bookingWindowDays: data.shop.booking_window_days,
    workingHours: data.workingHours,
  });
  const site = await getPublicSite(data.shop.slug);
  const { paths } = await shopLinks(data.shop.slug);
  const telHref = data.shop.phone ? toTelHref(data.shop.phone) : null;
  // Fiyat gizliyse istemciye de gönderilmez.
  const services = site?.showPrices
    ? data.services
    : data.services.map((service) => ({ ...service, price: null }));

  return (
    <ShopFrame theme={site?.theme ?? DEFAULT_THEME}>
      <main>
        <header className="mx-auto flex w-full max-w-lg flex-col items-start gap-5 px-4 pt-6">
          <Link
            href={paths.home}
            className="text-sm text-(--site-muted) transition-colors hover:text-(--site-brand)"
          >
            ← Siteye dön
          </Link>
          <div className="flex items-center gap-4">
            <ShopMark name={data.shop.name} markUrl={site?.content.brand?.markUrl} />
            <h1 className="site-display text-3xl leading-tight">{data.shop.name}</h1>
          </div>
          {telHref && data.shop.phone ? (
            <a
              href={telHref}
              className="text-sm text-(--site-brand) underline-offset-4 hover:underline"
            >
              {formatTrMobile(data.shop.phone)}
            </a>
          ) : null}
          {data.shop.address ? (
            <p className="text-sm text-(--site-muted)">{data.shop.address}</p>
          ) : null}
        </header>
        <BookingFlow shop={data.shop} services={services} days={days} kvkkHref={paths.kvkk} />
      </main>
    </ShopFrame>
  );
}
