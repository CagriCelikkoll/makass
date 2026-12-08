import { isLocalImage } from "@/lib/image-src";
import type { PublicHourRow } from "@/lib/site-hours";
import { formatDayClock } from "@/lib/site-hours";

const SCHEMA_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** "Mahalle, sokak no, 16000 İlçe/İl" adresini parçalar; posta kodu isteğe bağlıdır. */
export function postalAddress(address: string) {
  const match = /^(.+),\s*(?:(\d{5})\s+)?([\p{L} ]+)\/([\p{L} ]+)$/u.exec(address.trim());
  return {
    "@type": "PostalAddress",
    ...(match
      ? {
          streetAddress: match[1].trim(),
          ...(match[2] ? { postalCode: match[2] } : {}),
          addressLocality: match[3].trim(),
          addressRegion: match[4].trim(),
        }
      : { streetAddress: address.trim() }),
    addressCountry: "TR",
  };
}

/**
 * Arama motorları için logonun tam adresi. Site içi .webp logonun yanında
 * aynı adla .png sürümü bulunur (logo-gold.webp → logo-gold.png).
 */
export function jsonLdLogoUrl(logoUrl: string | undefined, origin: string) {
  if (!logoUrl) return null;
  if (!isLocalImage(logoUrl)) return logoUrl;
  return origin ? `${origin}${logoUrl.replace(/\.webp$/i, ".png")}` : null;
}

export function hairSalonJsonLd({
  name,
  url,
  phone,
  address,
  logo,
  hours,
}: {
  name: string;
  url: string;
  phone: string | null;
  address: string | null;
  logo: string | null;
  hours: PublicHourRow[];
}) {
  const openingHoursSpecification = hours.flatMap((row) => {
    const open = formatDayClock(row.open_time);
    const close = formatDayClock(row.close_time);
    if (row.is_closed || !open || !close) return [];
    return [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: SCHEMA_DAYS[row.weekday],
        opens: open,
        closes: close,
      },
    ];
  });

  return {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    name,
    url,
    ...(logo ? { logo } : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(address ? { address: postalAddress(address) } : {}),
    ...(openingHoursSpecification.length ? { openingHoursSpecification } : {}),
  };
}
