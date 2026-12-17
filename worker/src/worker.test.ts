import { describe, expect, it, vi } from "vitest";

import type { SendResult, TextProvider } from "@/lib/whatsapp/provider";

import { createBaileysProvider, type TextSocket } from "./baileys-provider";
import type { Claimed } from "./db";
import { createSender, paceMs } from "./sender";
import { createSessionCipher } from "./session-cipher";
import { stopReason } from "./stop-reason";

const KEY = Buffer.alloc(32, 7).toString("base64");

describe("oturum şifresi", () => {
  it("çözer; başka satırda, başka anahtarla ya da kısa anahtarla çözmez", () => {
    const cipher = createSessionCipher(KEY);
    const value = cipher.encrypt("gizli ş", "a/creds/");
    expect(value).not.toContain("gizli");
    expect(cipher.decrypt(value, "a/creds/")).toBe("gizli ş");
    expect(() => cipher.decrypt(value, "b/creds/")).toThrow();
    const other = createSessionCipher(Buffer.alloc(32, 8).toString("hex"));
    expect(() => other.decrypt(value, "a/creds/")).toThrow();
    expect(() => createSessionCipher("kisa")).toThrow(/32 bayt/);
  });
});

it("mesajlar arası bekleme 45–180 saniyedir", () => {
  expect(paceMs(() => 0)).toBe(45_000);
  expect(paceMs(() => 0.999999999)).toBe(180_000);
});

it("kalıcı kapanışların nedeni", () => {
  expect(stopReason(401, true)).toEqual({ code: "LOGGED_OUT", forget: true });
  expect(stopReason(403, true)).toEqual({ code: "FORBIDDEN", forget: false });
  expect(stopReason(440, true)).toEqual({ code: "REPLACED", forget: false });
  expect(stopReason(408, false)).toEqual({ code: "QR_EXPIRED", forget: true });
  expect(stopReason(500, false)).toEqual({ code: "PAIRING_FAILED", forget: true });
});

describe("Baileys sağlayıcısı", () => {
  function setup(overrides: Partial<TextSocket> = {}, ack?: string | null) {
    let listener: (id: string, error: string | null) => void = () => {};
    const off = vi.fn();
    const socket = {
      isOpen: () => true,
      lookup: vi.fn(async () => ({ jid: "905551110001@s.whatsapp.net", exists: true })),
      newMessageId: () => "M1",
      sendText: vi.fn(async () => {
        listener("BASKA", null);
        if (ack !== undefined) listener("M1", ack);
      }),
      onAck: (next: typeof listener) => {
        listener = next;
        return off;
      },
      ...overrides,
    } satisfies TextSocket;
    const confirm = vi.fn(async () => true);
    const send = (allowed = true) => {
      confirm.mockResolvedValue(allowed);
      return createBaileysProvider(socket, 20).send({ to: "+905551110001", text: "x", confirm });
    };
    return { socket, confirm, off, send };
  }

  it("yalnızca sunucu onaylayınca gönderildi sayar", async () => {
    const ok = setup({}, null);
    expect(await ok.send()).toEqual({ status: "sent", messageId: "M1" });
    expect(ok.confirm).toHaveBeenCalledWith("M1");
    expect(ok.off).toHaveBeenCalled();
    expect(await setup().send()).toMatchObject({ status: "unknown", code: "NO_ACK" });
  });

  it("iptal edilen randevuya mesaj göndermez", async () => {
    const t = setup({}, null);
    expect(await t.send(false)).toEqual({ status: "cancelled" });
    expect(t.socket.sendText).not.toHaveBeenCalled();
  });

  it("WhatsApp'ta olmayan numarayı, sorgu hatasını ve kopuk bağlantıyı ayırır", async () => {
    const missing = setup({ lookup: async () => ({ jid: "", exists: false }) });
    expect(await missing.send()).toMatchObject({ kind: "recipient" });
    const broken = setup({
      lookup: async () => {
        throw new Error("timeout");
      },
    });
    expect(await broken.send()).toMatchObject({ kind: "transient", code: "LOOKUP_FAILED" });
    const closed = setup({ isOpen: () => false });
    expect(await closed.send()).toMatchObject({ kind: "transient", code: "NOT_CONNECTED" });
    for (const t of [missing, broken, closed]) expect(t.confirm).not.toHaveBeenCalled();
  });

  it("hesap kısıtını öteki retlerden ayırır, yarıda kalan gönderim belirsizdir", async () => {
    expect(await setup({}, "463").send()).toMatchObject({ status: "failed", kind: "account" });
    expect(await setup({}, "479").send()).toMatchObject({ status: "failed", kind: "transient" });
    const interrupted = setup({
      sendText: async () => {
        throw new Error("closed");
      },
    });
    expect((await interrupted.send()).status).toBe("unknown");
  });
});

describe("gönderim adımı", () => {
  const claimed: Claimed = {
    message_id: "1",
    to_phone: "+905551110001",
    customer_name: "Ali",
    shop_name: "Örnek",
    shop_timezone: "Europe/Istanbul",
    service_name: "Saç",
    appointment_starts_at: "2026-12-17T11:00:00Z",
    free_text_template: "Merhaba {ad}, saat {saat}",
  };

  function setup(results: Awaited<ReturnType<TextProvider["send"]>>[], queue = [claimed, claimed]) {
    const db = {
      claim: vi.fn(async (): Promise<Claimed | null> => queue.shift() ?? null),
      confirm: vi.fn(async () => true),
      finish: vi.fn(async () => {}),
      setFailure: vi.fn(async () => {}),
    };
    const provider = { send: vi.fn<TextProvider["send"]>(async () => results.shift()!) };
    return { db, provider, sender: createSender(db, provider, () => 0) };
  }
  const unknown: SendResult = { status: "unknown", code: "NO_ACK", message: "x" };

  it("serbest metni doldurur, sonucu yazar ve sonraki mesajdan önce bekler", async () => {
    const sent: SendResult = { status: "sent", messageId: "M1" };
    const t = setup([sent], [claimed]);
    expect(await t.sender.next()).toBe(45_000);
    expect(t.provider.send.mock.calls[0][0].text).toBe("Merhaba Ali, saat 14:00");
    expect(t.db.finish).toHaveBeenCalledWith("1", sent);
    expect(t.db.setFailure).toHaveBeenCalledWith(null);
    // Kuyruk boşken dakikada bir bakılır.
    expect(await t.sender.next()).toBe(60_000);
  });

  it("iptalde sonuç yazmaz, hesap kısıtında arıza açar", async () => {
    const t = setup([
      { status: "cancelled" },
      { status: "failed", kind: "account", code: "463", message: "x" },
    ]);
    expect(await t.sender.next()).toBeLessThan(45_000);
    expect(t.db.finish).not.toHaveBeenCalled();
    await t.sender.next();
    expect(t.db.setFailure).toHaveBeenCalledWith(expect.objectContaining({ code: "463" }));
  });

  it("art arda iki onaysız mesajda gönderimi durdurur", async () => {
    const t = setup([unknown, unknown]);
    await t.sender.next();
    expect(t.db.setFailure).not.toHaveBeenCalled();
    await t.sender.next();
    expect(t.db.setFailure).toHaveBeenCalledWith(expect.objectContaining({ kind: "account" }));
  });
});
