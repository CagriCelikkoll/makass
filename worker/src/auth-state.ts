import {
  BufferJSON,
  initAuthCreds,
  proto,
  type AuthenticationCreds,
  type SignalDataSet,
  type SignalDataTypeMap,
  type SignalKeyStore,
} from "baileys";

import type { SessionRow, ShopDb } from "./db";
import type { SessionCipher } from "./session-cipher";

const CREDS = "creds";

/** Gelen mesajların anket ve düzenleme anahtarları; servis kullanmaz, saklamaz. */
const NOT_STORED = new Set(["message-secret"]);

export class SessionUnreadableError extends Error {}

/** Baileys oturumu: şifreli satırlar hâlinde whatsapp_session_keys tablosunda durur. */
export async function loadAuthState(shopId: string, db: ShopDb, cipher: SessionCipher) {
  const context = (type: string, id: string) => `${shopId}/${type}/${id}`;

  const row = (type: string, id: string, value: unknown): SessionRow => ({
    t: type,
    i: id,
    v:
      value === null || value === undefined
        ? null
        : cipher.encrypt(JSON.stringify(value, BufferJSON.replacer), context(type, id)),
  });

  async function read(type: string, ids: string[]): Promise<Record<string, unknown>> {
    const stored = await db.loadKeys(type, ids);
    return Object.fromEntries(
      Object.entries(stored).map(([id, value]) => {
        try {
          return [id, JSON.parse(cipher.decrypt(value, context(type, id)), BufferJSON.reviver)];
        } catch {
          throw new SessionUnreadableError(type);
        }
      }),
    );
  }

  const creds = ((await read(CREDS, [""]))[""] as AuthenticationCreds | undefined) ?? initAuthCreds();

  const keys: SignalKeyStore = {
    async get<T extends keyof SignalDataTypeMap>(type: T, ids: string[]) {
      if (ids.length === 0 || NOT_STORED.has(type)) return {};
      const data = await read(type, ids);
      if (type === "app-state-sync-key") {
        for (const id of Object.keys(data)) {
          data[id] = proto.Message.AppStateSyncKeyData.fromObject(data[id] as object);
        }
      }
      return data as { [id: string]: SignalDataTypeMap[T] };
    },
    async set(data: SignalDataSet) {
      const rows = Object.entries(data).flatMap(([type, values]) =>
        NOT_STORED.has(type)
          ? []
          : Object.entries(values ?? {}).map(([id, value]) => row(type, id, value)),
      );
      if (rows.length > 0) await db.saveKeys(rows);
    },
    async *listIds(type) {
      if (!NOT_STORED.has(type)) yield* await db.listKeyIds(type);
    },
  };

  // Aynı satıra yazılan değişiklikler sırayla gider; eski değer yenisinin üstüne yazılmaz.
  let queue: Promise<void> = Promise.resolve();
  const saveCreds = () => {
    const next = queue.then(() => db.saveKeys([row(CREDS, "", creds)]));
    queue = next.catch(() => {});
    return next;
  };

  return { creds, keys, saveCreds };
}
