import { redirect } from "next/navigation";
import { connection } from "next/server";

import { WhatsAppForm } from "@/components/panel/whatsapp-form";
import { loadWhatsAppSettings } from "@/lib/whatsapp/panel-data";

export const instant = false;

export default async function WhatsAppSettingsPage() {
  await connection();
  const data = await loadWhatsAppSettings();
  if (!data.ok) return null;
  // Staff ayarları göremez; action ve RLS de aynı kuralı uygular.
  if (data.role !== "owner") redirect("/panel");

  return (
    <WhatsAppForm
      initial={data.form}
      available={data.available}
      configured={data.configured}
      connection={data.connection}
      problem={data.problem}
      daily={data.daily}
      preview={data.preview}
    />
  );
}
