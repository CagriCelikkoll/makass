import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ShopFrame } from "@/components/site/shop-frame";
import { ShopSite } from "@/components/site/shop-site";
import { getPublicSite } from "@/lib/public-shop";
import { shopWeekday } from "@/lib/availability";
import { buildPublicHours } from "@/lib/site-hours";
import { hairSalonJsonLd, jsonLdLogoUrl } from "@/lib/site-jsonld";
import { brandIcons } from "@/lib/site-metadata";
import { isLocalImage } from "@/lib/image-src";

export const instant = false;

async function requestOrigin() {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "";
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : "";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await io();
  const { slug } = await params;
  const site = await getPublicSite(slug);
  if (!site) return { title: "MakaSs" };

  const hero = site.content.hero;
  const title = hero
    ? `${site.shop.name} | ${hero.titleLine1} ${hero.titleLine2}`
    : site.shop.name;
  const description = hero?.subtitle ?? `${site.shop.name} berber`;
  const origin = await requestOrigin();
  const url = origin ? `${origin}/${site.shop.slug}` : `/${site.shop.slug}`;
  // Paylaşım görseli tam adres ister; site içi yol alan adıyla tamamlanır.
  const image =
    hero?.imageUrl && isLocalImage(hero.imageUrl)
      ? origin && `${origin}${hero.imageUrl}`
      : hero?.imageUrl;

  return {
    title,
    description,
    ...brandIcons(site.content.brand),
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: "tr_TR",
      images: image ? [{ url: image }] : undefined,
    },
  };
}

export default async function ShopPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await io();
  const { slug } = await params;
  const site = await getPublicSite(slug);
  if (!site) notFound();

  return (
    <Suspense
      fallback={
        <ShopFrame theme={site.theme}>
          <main className="mx-auto flex min-h-dvh max-w-6xl items-center px-4">
            <p className="text-sm text-(--site-muted)">Yükleniyor…</p>
          </main>
        </ShopFrame>
      }
    >
      <ShopClock site={site} />
    </Suspense>
  );
}

async function ShopClock({
  site,
}: {
  site: NonNullable<Awaited<ReturnType<typeof getPublicSite>>>;
}) {
  await io();
  const today = shopWeekday(new Date(), site.shop.timezone);
  const hours = buildPublicHours(site.workingHours, today);
  const origin = await requestOrigin();
  const url = origin ? `${origin}/${site.shop.slug}` : `/${site.shop.slug}`;
  const jsonLd = hairSalonJsonLd({
    name: site.shop.name,
    url,
    phone: site.content.contact?.phone ?? site.shop.phone,
    address: site.content.contact?.address ?? site.shop.address,
    logo: jsonLdLogoUrl(site.content.brand?.logoUrl, origin),
    hours: site.workingHours,
  });

  return (
    <ShopFrame theme={site.theme}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ShopSite site={site} hours={hours} />
    </ShopFrame>
  );
}
