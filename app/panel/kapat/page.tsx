import { connection } from "next/server";

import { CloseHours } from "@/components/panel/close-hours";
import { loadFutureClosures } from "@/lib/panel-data";
import { nextFullHourRange } from "@/lib/panel";

export const instant = false;

export default async function ClosePage() {
  await connection();
  const data = await loadFutureClosures();
  if (!data.ok) return null;

  const range = nextFullHourRange(new Date(), data.shop.timezone);

  return (
    <CloseHours
      initialDate={range.date}
      initialStart={range.startTime}
      initialEnd={range.endTime}
      closures={data.closures}
    />
  );
}
