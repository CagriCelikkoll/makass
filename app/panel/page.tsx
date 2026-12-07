import { AppointmentsBoard } from "@/components/panel/appointments-board";
import { loadPanelDay, loadPanelSettings } from "@/lib/panel-data";

export const instant = false;

export default async function PanelPage({
  searchParams,
}: {
  searchParams: Promise<{ gun?: string }>;
}) {
  const { gun } = await searchParams;
  const [day, settings] = await Promise.all([
    loadPanelDay(gun),
    loadPanelSettings(),
  ]);

  if (!day.ok || !settings.ok) return null;

  return (
    <AppointmentsBoard
      day={day.day}
      today={day.today}
      heading={day.heading}
      appointments={day.appointments}
      closures={day.closures}
      activeCount={day.activeCount}
      services={settings.services.filter((service) => service.is_active)}
    />
  );
}
