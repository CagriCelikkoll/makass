import { AppointmentsBoard } from "@/components/panel/appointments-board";
import { loadPanelDay, loadPanelSettings } from "@/lib/panel-data";
import { loadWhatsAppDay } from "@/lib/whatsapp/panel-data";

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
  const whatsApp = await loadWhatsAppDay(day.appointments);

  return (
    <AppointmentsBoard
      day={day.day}
      heading={day.heading}
      appointments={day.appointments}
      closures={day.closures}
      activeCount={day.activeCount}
      whatsApp={whatsApp}
      services={settings.services.filter((service) => service.is_active)}
    />
  );
}
