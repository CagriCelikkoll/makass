import { describe, expect, it, vi } from "vitest";

import type { FailureKind, SendResult, WhatsAppProvider } from "@/lib/whatsapp/provider";
import { runReminders, type ClaimedReminder, type ReminderStore } from "@/lib/whatsapp/runner";

function reminder(id: string, shop = "a"): ClaimedReminder {
  return {
    message_id: id,
    claimed_shop_id: shop,
    to_phone: "+905551110001",
    customer_name: "Ali",
    shop_name: "A",
    shop_timezone: "Europe/Istanbul",
    service_name: "Saç",
    appointment_starts_at: "2026-12-17T11:00:00Z",
    meta_template_name: "t",
    meta_template_language: "tr",
    meta_template_variables: [{ name: "1", field: "saat" }],
  };
}

function setup(queue: ClaimedReminder[], results: SendResult[], now: () => number = () => 0) {
  const store = {
    claim: vi.fn(async () => queue.shift() ?? null),
    finish: vi.fn<ReminderStore["finish"]>(async () => {}),
    reportFailure: vi.fn<ReminderStore["reportFailure"]>(async () => {}),
    clearFailures: vi.fn<ReminderStore["clearFailures"]>(async () => {}),
  };
  const provider = {
    sendTemplate: vi.fn<WhatsAppProvider["sendTemplate"]>(async () => results.shift() as SendResult),
  };
  const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
  const run = () =>
    runReminders({ store, provider, sleep, now, random: () => 0.5, budgetMs: 1000 });
  return { store, provider, sleep, run };
}

const sent: SendResult = { status: "sent", messageId: "w" };
const unknown: SendResult = { status: "unknown", code: "NO_RESPONSE", message: "x" };
const failed = (kind: FailureKind): SendResult => ({
  status: "failed",
  kind,
  code: "1",
  message: "x",
});

describe("runReminders", () => {
  it("kuyruk bitene kadar aralarında bekleyerek gönderir", async () => {
    const t = setup([reminder("1"), reminder("2")], [sent, sent]);
    expect(await t.run()).toEqual({ sent: 2, failed: 0, unknown: 0, stopped: null });
    expect(t.sleep.mock.calls).toEqual([[2000], [2000]]);
    expect(t.provider.sendTemplate.mock.calls[0][0].values.saat).toBe("14:00");
    expect(t.store.clearFailures).toHaveBeenCalledTimes(1);
  });

  it("hesap hatasında ve yanıtsızlıkta durur, bütün dükkânlara bildirir", async () => {
    for (const result of [failed("account"), unknown]) {
      const t = setup([reminder("1"), reminder("2")], [result, sent]);
      expect((await t.run()).stopped).toBe("account");
      expect(t.store.finish).toHaveBeenCalledWith("1", result);
      expect(t.store.reportFailure).toHaveBeenCalledWith(
        null,
        expect.objectContaining({ kind: "account" }),
      );
      expect(t.provider.sendTemplate).toHaveBeenCalledTimes(1);
    }
  });

  it("şablon hatası yalnızca o dükkânı bildirir, alıcı hatası hiç kimseyi durdurmaz", async () => {
    const t = setup(
      [reminder("1", "a"), reminder("2", "b"), reminder("3", "b")],
      [failed("template"), failed("recipient"), sent],
    );
    expect(await t.run()).toEqual({ sent: 1, failed: 2, unknown: 0, stopped: null });
    expect(t.store.reportFailure.mock.calls).toEqual([
      ["a", expect.objectContaining({ kind: "template" })],
    ]);
  });

  it("süre dolunca yeni randevu almaz", async () => {
    let clock = 0;
    const t = setup([reminder("1"), reminder("2")], [sent, sent], () => (clock += 600));
    expect(await t.run()).toMatchObject({ sent: 1, stopped: "time" });
    expect(t.store.claim).toHaveBeenCalledTimes(1);
  });
});
