import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";

import { BookingFlow } from "@/components/booking/booking-flow";
import { buildBookingDays } from "@/lib/booking-days";
import { getBookableShop } from "@/lib/public-shop";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getBookableShop(slug);
  if (!data) return { title: "MakaSs" };

  return {
    title: `${data.shop.name} — Online Randevu | MakaSs`,
    description: `${data.shop.name} için online randevu alın.`,
  };
}

export default async function ShopPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  const data = await getBookableShop(slug);
  if (!data) notFound();

  const days = buildBookingDays({
    now: new Date(),
    timeZone: data.shop.timezone,
    bookingWindowDays: data.shop.booking_window_days,
    workingHours: data.workingHours,
  });

  return (
    <main>
      <BookingFlow shop={data.shop} services={data.services} days={days} />
    </main>
  );
}
