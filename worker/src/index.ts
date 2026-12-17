import { randomUUID } from "node:crypto";

import pino from "pino";

import { createDb } from "./db";
import { createSessionCipher } from "./session-cipher";
import { ShopSession } from "./shop-session";

const TICK_MS = 5_000;
/** Kilit 60 saniyedir; yenilenemiyorsa süresi dolmadan bağlantılar bırakılır. */
const LEASE_SAFETY_MS = 40_000;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} tanımlı olmalı.`);
  return value;
}

const log = pino({ level: process.env.LOG_LEVEL ?? "info" });
// Baileys'in logları telefon numarası içerebilir; yalnızca istenirse açılır.
const baileysLog = pino({ level: process.env.BAILEYS_LOG_LEVEL ?? "silent" });

const cipher = createSessionCipher(required("WHATSAPP_SESSION_KEY"));
const db = createDb({
  url: required("SUPABASE_URL"),
  key: required("SUPABASE_SERVICE_ROLE_KEY"),
  worker: randomUUID(),
});

const sessions = new Map<string, ShopSession>();
const removing = new Set<string>();
let stopping = false;
let lastLease = Date.now();

async function removeShop(shopId: string) {
  if (removing.has(shopId)) return;
  removing.add(shopId);
  try {
    const session = sessions.get(shopId);
    if (session) await session.remove();
    else await db.shop(shopId).removeSession(null);
    log.info({ shopId }, "numara kaldırıldı");
  } catch (error) {
    log.error({ shopId, err: error }, "numara kaldırılamadı");
  } finally {
    removing.delete(shopId);
  }
}

async function tick() {
  for (const [shopId, session] of sessions) {
    if (session.finished) sessions.delete(shopId);
  }

  // Süre istekten önce ölçülür: kilit en erken bu andan itibaren 60 saniye geçerlidir.
  const askedAt = Date.now();
  const leased = new Map(
    (await db.lease()).map((row) => [row.leased_shop_id, row.wanted] as const),
  );
  lastLease = askedAt;

  for (const [shopId, session] of sessions) {
    if (!leased.has(shopId)) void session.close();
    else void session.flushStatus();
  }
  for (const [shopId, wanted] of leased) {
    if (wanted === "removed") {
      void removeShop(shopId);
    } else if (!sessions.has(shopId) && !removing.has(shopId)) {
      const session = new ShopSession({ shopId, db: db.shop(shopId), cipher, log, baileysLog });
      sessions.set(shopId, session);
      log.info({ shopId }, "numara alındı");
      void session.start();
    }
  }
}

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info({ signal }, "servis kapanıyor");
  await Promise.all([...sessions.values()].map((session) => session.close()));
  await db.releaseAll().catch((error) => log.error({ err: error }, "kilitler bırakılamadı"));
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (error) => log.error({ err: error }, "beklenmeyen hata"));

log.info("servis başladı");
while (!stopping) {
  try {
    await tick();
  } catch (error) {
    log.error({ err: error }, "kilitler yenilenemedi");
    if (Date.now() - lastLease > LEASE_SAFETY_MS) {
      for (const session of sessions.values()) void session.close();
    }
  }
  await new Promise((resolve) => setTimeout(resolve, TICK_MS));
}
