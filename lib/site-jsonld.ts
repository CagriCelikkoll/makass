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

export function hairSalonJsonLd({
  name,
  url,
  phone,
  address,
  hours,
}: {
  name: string;
  url: string;
  phone: string | null;
  address: string | null;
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
    ...(phone ? { telephone: phone } : {}),
    ...(address ? { address: postalAddress(address) } : {}),
    ...(openingHoursSpecification.length ? { openingHoursSpecification } : {}),
  };
}
