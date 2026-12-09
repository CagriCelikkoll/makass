import { headers } from "next/headers";
import { cache } from "react";

import { configuredMainUrl, normalizeHost } from "@/lib/custom-domain";
import { isOnShopDomain, shopPaths, shopPublicUrls } from "@/lib/shop-urls";
import { createClient } from "@/lib/supabase/server";

/** İsteğin geldiği host (normalize) ve adres. */
export async function requestHostInfo() {
  const headerList = await headers();
  const rawHost = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "";
  const proto = (headerList.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  const host = normalizeHost(rawHost);
  return { host, origin: host ? `${proto}://${rawHost.split(",")[0].trim()}` : "" };
}

/**
 * Dükkânın özel alan adı. Ayrı sorgudur: 0007 migration'ı çalışmadıysa (sütun yok)
 * hata yutulur ve site ana adresteki gibi çalışır.
 */
export const getShopDomain = cache(async (slug: string): Promise<string | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shops")
    .select("custom_domain")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;
  return (data as { custom_domain: string | null }).custom_domain ?? null;
});

/** Bir dükkân sayfası için site içi linkler ve herkese açık tam adresler. */
export async function shopLinks(slug: string) {
  const [customDomain, { host, origin }] = await Promise.all([
    getShopDomain(slug),
    requestHostInfo(),
  ]);
  const mainUrl = configuredMainUrl();
  const onCustomDomain = isOnShopDomain(customDomain, host);
  return {
    customDomain,
    onCustomDomain,
    paths: shopPaths(slug, onCustomDomain, mainUrl),
    urls: shopPublicUrls(slug, customDomain, mainUrl ?? origin),
  };
}
