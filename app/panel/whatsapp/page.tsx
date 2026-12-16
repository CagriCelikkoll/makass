import { connection } from "next/server";

import { WhatsAppList } from "@/components/panel/whatsapp-list";
import { loadWhatsAppList } from "@/lib/whatsapp/panel-data";

export const instant = false;

export default async function WhatsAppListPage() {
  await connection();
  const data = await loadWhatsAppList();
  if (!data.ok) return null;

  return <WhatsAppList data={data} />;
}
