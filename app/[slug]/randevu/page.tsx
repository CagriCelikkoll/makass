import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BookingFlow } from "@/components/booking/booking-flow";
import { ShopFrame } from "@/components/site/shop-frame";
import { buildBookingDays } from "@/lib/booking-days";
import { getBookableShop, getPublicSite } from "@/lib/public-shop";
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

  return {
    title: `${data.shop.name} — Online Randevu | MakaSs`,
    description: `${data.shop.name} için online randevu alın.`,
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
  const letter = data.shop.name.trim().charAt(0).toLocaleUpperCase("tr") || "M";
  const site = await getPublicSite(data.shop.slug);

  return (
    <ShopFrame theme={site?.theme ?? DEFAULT_THEME}>
    <main>
      <div className="mx-auto flex w-full max-w-lg items-center gap-3 px-4 pt-6">
        <Link
          href={`/${data.shop.slug}`}
          className="text-sm text-(--site-muted) transition-colors hover:text-(--site-brand)"
        >
          ← Siteye dön
        </Link>
      </div>
      <div className="mx-auto flex w-full max-w-lg items-center gap-3 px-4 pt-4">
        <span
          className="site-display grid size-10 place-items-center rounded-full border text-base"
          style={{ borderColor: "var(--site-brand)", color: "var(--site-brand)" }}
        >
          {letter}
        </span>
        <p className="font-medium">{data.shop.name}</p>
      </div>
      <BookingFlow shop={data.shop} services={data.services} days={days} />
    </main>
    </ShopFrame>
  );
}
