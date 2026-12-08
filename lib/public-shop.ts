import { cache } from "react";

import { isReservedSlug } from "@/lib/reserved-slugs";
import {
  parseImageSrc,
  parseSiteContent,
  parseTheme,
  type SiteContent,
  type SiteTheme,
} from "@/lib/site-schema";
import { createClient } from "@/lib/supabase/server";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type PublicShop = {
  slug: string;
  name: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  slot_step_minutes: number;
  booking_window_days: number;
  min_notice_minutes: number;
};

export type PublicService = {
  id: string;
  name: string;
  duration_minutes: number;
  price: number | null;
  sort_order: number;
};

export type PublicHours = {
  weekday: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  break_start: string | null;
  break_end: string | null;
};

export type PublicBookingData = {
  shop: PublicShop;
  services: PublicService[];
  workingHours: PublicHours[];
};

function toPrice(value: unknown): number | null {
  if (value == null || value === "") return null;
  const price = typeof value === "number" ? value : Number(value);
  return Number.isFinite(price) ? price : null;
}

export const getBookableShop = cache(
  async (slug: string): Promise<PublicBookingData | null> => {
    const normalized = slug.trim().toLowerCase();
    if (!SLUG_PATTERN.test(normalized) || isReservedSlug(normalized)) {
      return null;
    }

    const supabase = await createClient();
    const { data: shop, error: shopError } = await supabase
      .from("shops")
      .select(
        "id, slug, name, phone, address, timezone, slot_step_minutes, booking_window_days, min_notice_minutes",
      )
      .eq("slug", normalized)
      .eq("is_active", true)
      .maybeSingle();

    if (shopError || !shop) return null;

    const [servicesResult, hoursResult] = await Promise.all([
      supabase
        .from("services")
        .select("id, name, duration_minutes, price, sort_order")
        .eq("shop_id", shop.id)
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("working_hours")
        .select(
          "weekday, is_closed, open_time, close_time, break_start, break_end",
        )
        .eq("shop_id", shop.id)
        .order("weekday"),
    ]);

    if (servicesResult.error || hoursResult.error) return null;

    return {
      shop: {
        slug: shop.slug,
        name: shop.name,
        phone: shop.phone,
        address: shop.address,
        timezone: shop.timezone,
        slot_step_minutes: shop.slot_step_minutes,
        booking_window_days: shop.booking_window_days,
        min_notice_minutes: shop.min_notice_minutes,
      },
      services: (servicesResult.data ?? []).map((service) => ({
        id: service.id,
        name: service.name,
        duration_minutes: service.duration_minutes,
        price: toPrice(service.price),
        sort_order: service.sort_order,
      })),
      workingHours: hoursResult.data ?? [],
    };
  },
);

export type SiteService = PublicService & {
  description: string | null;
  image_url: string | null;
};

export type GalleryItem = {
  id: string;
  kind: "image" | "instagram" | "youtube";
  url: string;
  caption: string | null;
  sort_order: number;
};

export type PublicSite = PublicBookingData & {
  showPrices: boolean;
  theme: SiteTheme;
  content: SiteContent;
  siteServices: SiteService[];
  gallery: GalleryItem[];
};

export const getPublicSite = cache(async (slug: string): Promise<PublicSite | null> => {
  const base = await getBookableShop(slug);
  if (!base) return null;

  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select("id")
    .eq("slug", base.shop.slug)
    .maybeSingle();

  if (!shop) return null;

  const [siteResult, galleryResult, servicesResult] = await Promise.all([
    supabase
      .from("shop_sites")
      .select("theme, content, show_prices")
      .eq("shop_id", shop.id)
      .maybeSingle(),
    supabase
      .from("gallery_items")
      .select("id, kind, url, caption, sort_order")
      .eq("shop_id", shop.id)
      .order("sort_order"),
    supabase
      .from("services")
      .select("id, name, description, image_url, duration_minutes, price, sort_order")
      .eq("shop_id", shop.id)
      .eq("is_active", true)
      .order("sort_order"),
  ]);

  const siteRow = siteResult.error ? null : siteResult.data;
  const services = servicesResult.error
    ? base.services.map((service) => ({
        ...service,
        description: null,
        image_url: null,
      }))
    : (servicesResult.data ?? []).map((service) => ({
        id: service.id,
        name: service.name,
        duration_minutes: service.duration_minutes,
        price: toPrice(service.price),
        sort_order: service.sort_order,
        description: service.description,
        image_url: parseImageSrc(service.image_url),
      }));

  const gallery = (galleryResult.error ? [] : (galleryResult.data ?? [])).flatMap(
    (item) => {
      if (item.kind !== "image" && item.kind !== "instagram" && item.kind !== "youtube") {
        return [];
      }
      const url = item.kind === "image" ? parseImageSrc(item.url) : item.url;
      if (!url) return [];
      return [
        {
          id: item.id,
          kind: item.kind,
          url,
          caption: item.caption,
          sort_order: item.sort_order,
        },
      ];
    },
  );

  return {
    ...base,
    showPrices: siteRow?.show_prices ?? false,
    theme: parseTheme(siteRow?.theme),
    content: parseSiteContent(siteRow?.content),
    siteServices: services,
    gallery,
  };
});
