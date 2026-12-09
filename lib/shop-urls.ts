import { normalizeHost, stripWww } from "@/lib/custom-domain";

/** Dükkân sitesi içindeki linkler. Özel domainde kısa yollar, ana adreste /{slug} yolları. */
export type ShopPaths = {
  home: string;
  booking: string;
  kvkk: string;
  /** "MakaSs ile oluşturuldu" linki: özel domainde "/" dükkânın kendisidir. */
  platform: string;
};

/** İstek bu dükkânın özel domainine mi geldi? (www. proxy'de zaten atılır.) */
export function isOnShopDomain(
  customDomain: string | null | undefined,
  requestHost: string | null | undefined,
): boolean {
  if (!customDomain) return false;
  return stripWww(normalizeHost(requestHost)) === customDomain;
}

export function shopPaths(
  slug: string,
  onCustomDomain: boolean,
  mainUrl: string | null = null,
): ShopPaths {
  if (onCustomDomain) {
    return { home: "/", booking: "/randevu", kvkk: "/kvkk", platform: mainUrl ?? "/" };
  }
  return {
    home: `/${slug}`,
    booking: `/${slug}/randevu`,
    kvkk: `/kvkk?dukkan=${encodeURIComponent(slug)}`,
    platform: "/",
  };
}

/**
 * Dükkânın herkese açık tam adresleri (canonical, Open Graph, JSON-LD, paylaşım).
 * Özel domain varsa o; yoksa ana adres (NEXT_PUBLIC_MAIN_URL, o da yoksa isteğin adresi).
 * `origin` boşsa yollar göreli döner.
 */
export function shopPublicUrls(
  slug: string,
  customDomain: string | null | undefined,
  mainOrigin: string,
) {
  const origin = customDomain ? `https://${customDomain}` : mainOrigin;
  const paths = shopPaths(slug, Boolean(customDomain));
  return {
    origin,
    home: customDomain ? origin : `${origin}${paths.home}`,
    booking: `${origin}${paths.booking}`,
  };
}
