import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type SessionCipher = {
  encrypt(plain: string, context: string): string;
  decrypt(value: string, context: string): string;
};

const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * WhatsApp oturum anahtarlarını veritabanına yazmadan önce şifreler (AES-256-GCM).
 * context (dükkân/tür/kimlik) değere bağlanır: bir satırın değeri başka satırda çözülmez.
 */
export function createSessionCipher(secret: string): SessionCipher {
  const trimmed = secret.trim();
  const key = /^[0-9a-f]{64}$/i.test(trimmed)
    ? Buffer.from(trimmed, "hex")
    : Buffer.from(trimmed, "base64");
  if (key.length !== 32) {
    throw new Error("WHATSAPP_SESSION_KEY 32 baytlık olmalı (openssl rand -base64 32).");
  }

  return {
    encrypt(plain, context) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(context));
      const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
    },
    decrypt(value, context) {
      const data = Buffer.from(value, "base64");
      const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, IV_BYTES));
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([
        decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}
