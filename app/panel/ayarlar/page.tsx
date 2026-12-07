import { SettingsForms } from "@/components/panel/settings-forms";
import { loadPanelSettings } from "@/lib/panel-data";

export const instant = false;

export default async function SettingsPage() {
  const data = await loadPanelSettings();
  if (!data.ok) return null;

  return (
    <SettingsForms shop={data.shop} hours={data.hours} services={data.services} />
  );
}
