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
    ...(address
      ? { address: { "@type": "PostalAddress", streetAddress: address } }
      : {}),
    ...(openingHoursSpecification.length ? { openingHoursSpecification } : {}),
  };
}
