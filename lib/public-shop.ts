import { cache } from "react";

import { isReservedSlug } from "@/lib/reserved-slugs";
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
