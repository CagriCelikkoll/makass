import { createHash, timingSafeEqual } from "node:crypto";

import { createCloudApiProvider } from "@/lib/whatsapp/cloud-api";
import { whatsAppConfig } from "@/lib/whatsapp/config";
import { runReminders } from "@/lib/whatsapp/runner";
import { createReminderStore } from "@/lib/whatsapp/store";

export const maxDuration = 300;

/** Yarıda kesilmemek için son gönderim maxDuration'dan çok önce başlar. */
const BUDGET_MS = 240_000;

function isAuthorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

/** Vercel Cron (vercel.json) çağırır; Authorization başlığında CRON_SECRET gönderir. */
export async function GET(request: Request) {
  if (!isAuthorized(request.headers.get("authorization"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const config = whatsAppConfig();
  if (!config) return Response.json({ skipped: "not-configured" });

  try {
    const summary = await runReminders({
      store: createReminderStore(),
      provider: createCloudApiProvider(config),
      budgetMs: BUDGET_MS,
    });
    return Response.json(summary);
  } catch (error) {
    console.error("WhatsApp hatırlatma işi durdu", error);
    return Response.json({ error: "failed" }, { status: 500 });
  }
}
