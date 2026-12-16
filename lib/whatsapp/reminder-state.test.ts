import { describe, expect, it } from "vitest";

import { reminderState, type ReminderMessage } from "@/lib/whatsapp/reminder-state";

type Input = Parameters<typeof reminderState>[0];

const base: Input = {
  appointment: {
    startsAt: "2026-12-17T15:00:00+03:00",
    createdAt: "2026-12-15T12:00:00+03:00",
    phone: "+905551112233",
    status: "confirmed",
  },
  messages: [],
  settings: { mode: "auto", remindBeforeMinutes: 60, sendFrom: "10:00", sendUntil: "20:00" },
  autoStopped: false,
  timeZone: "Europe/Istanbul",
  daily: null,
  now: new Date("2026-12-17T12:00:00+03:00"),
};

function state(appointment: Partial<Input["appointment"]> = {}, rest: Partial<Input> = {}) {
  return reminderState({ ...base, ...rest, appointment: { ...base.appointment, ...appointment } });
}

const message = (
  status: ReminderMessage["status"],
  time = "11:59",
  error: string | null = null,
): ReminderMessage => ({
  channel: status === "opened" ? "manual" : "auto",
  status,
  error_message: error,
  created_at: `2026-12-17T${time}:00+03:00`,
});

describe("reminderState", () => {
  it("bekleyende buton yalnızca elle modda ya da otomatik gönderim durunca çıkar", () => {
    expect(state()).toMatchObject({ status: "waiting", canRemind: false });
    expect(state({}, { autoStopped: true })).toMatchObject({ status: "waiting", canRemind: true });
    const manual = state({}, { settings: { ...base.settings, mode: "manual" } });
    expect(manual).toMatchObject({ status: "waiting", canRemind: true });
    expect(manual.plannedAt.toISOString()).toBe("2026-12-17T11:00:00.000Z");
  });

  it("gönderilmiş ve elle hatırlatılmış randevu tekrar hatırlatılmaz", () => {
    expect(state({}, { messages: [message("failed"), message("sent")] })).toMatchObject({
      status: "sent",
      canRemind: false,
    });
    expect(state({}, { messages: [message("failed"), message("opened")] })).toMatchObject({
      status: "manual",
      canRemind: false,
    });
  });

  it("hatada nedeni ve elle hatırlatmayı gösterir", () => {
    expect(state({}, { messages: [message("failed", "11:00", "Numara yok")] })).toMatchObject({
      status: "failed",
      reason: "Numara yok",
      canRemind: true,
    });
    expect(state({}, { messages: [message("unknown")] }).reason).toMatch(/bilinmiyor/);
    expect(
      state({ startsAt: "2026-12-17T11:30:00+03:00" }, { messages: [message("failed")] }).canRemind,
    ).toBe(false);
  });

  it("yarıda kalan gönderim 10 dakika sonra hata sayılır", () => {
    expect(state({}, { messages: [message("sending")] }).status).toBe("sending");
    expect(state({}, { messages: [message("sending", "11:45")] })).toMatchObject({
      status: "failed",
      canRemind: true,
    });
  });

  it("otomatik gitmeyecek randevunun nedenini yazar", () => {
    expect(state({ phone: null })).toMatchObject({ status: "skipped", canRemind: false });
    expect(state({ createdAt: "2026-12-17T14:30:00+03:00" }).reason).toMatch(/sonra alındı/);
    expect(
      state({ startsAt: "2026-12-17T09:00:00+03:00" }, { now: new Date("2026-12-17T08:30:00+03:00") }),
    ).toMatchObject({
      status: "skipped",
      reason: expect.stringMatching(/saatlerinin dışında/),
      canRemind: true,
    });
    expect(state({ startsAt: "2026-12-17T12:15:00+03:00" })).toMatchObject({
      status: "skipped",
      canRemind: true,
    });
    expect(state({ startsAt: "2026-12-17T11:00:00+03:00" })).toMatchObject({
      status: "skipped",
      canRemind: false,
    });
  });
});
