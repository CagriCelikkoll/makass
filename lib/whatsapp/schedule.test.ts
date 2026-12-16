import { describe, expect, it } from "vitest";

import {
  cronEarlyMinutes,
  dailyCronHour,
  dailyRunWindow,
  plannedSendAt,
  scheduleProblem,
} from "@/lib/whatsapp/schedule";

const now = new Date("2026-12-16T20:00:00Z");
const tz = "Europe/Istanbul";
const daily = { from: "12:00", until: "13:00" };

describe("cron sıklığı", () => {
  it("günlük ifadeyi sık çalışandan ayırır", () => {
    expect(dailyCronHour("0 9 * * *")).toBe(9);
    expect(dailyCronHour("*/10 * * * *")).toBeNull();
    expect(dailyRunWindow(tz, now, "0 9 * * *")).toEqual(daily);
    expect(dailyRunWindow(tz, now, "*/10 * * * *")).toBeNull();
    expect(cronEarlyMinutes("0 9 * * *")).toBe(75);
    expect(cronEarlyMinutes("*/10 * * * *")).toBe(0);
  });

  it("günlük çalışmayla uyuşmayan ayarı reddeder", () => {
    const settings = { sendFrom: "10:00", sendUntil: "20:00", remindBeforeMinutes: 1440 };
    expect(scheduleProblem(settings, daily)).toBeNull();
    expect(scheduleProblem({ ...settings, sendFrom: "14:00" }, daily)).toMatch(/12:00–13:00/);
    expect(scheduleProblem({ ...settings, sendUntil: "12:30" }, daily)).not.toBeNull();
    expect(scheduleProblem({ ...settings, remindBeforeMinutes: 120 }, daily)).toMatch(/1 gün/);
    expect(scheduleProblem({ ...settings, remindBeforeMinutes: 30 }, null)).toBeNull();
  });
});

describe("plannedSendAt", () => {
  const plan = (startsAt: string, remindBeforeMinutes: number, window: typeof daily | null = null) =>
    plannedSendAt({
      startsAt: `${startsAt}:00+03:00`,
      remindBeforeMinutes,
      sendFrom: "10:00",
      sendUntil: "20:00",
      timeZone: tz,
      daily: window,
    })?.toISOString() ?? null;
  const at = (value: string) => new Date(`${value}:00+03:00`).toISOString();

  it("aralık içindeki zamanı değiştirmez", () => {
    expect(plan("2026-12-17T15:00", 30)).toBe(at("2026-12-17T14:30"));
    expect(plan("2026-12-17T11:00", 60)).toBe(at("2026-12-17T10:00"));
  });

  it("aralık dışındaysa açılışa alır", () => {
    expect(plan("2026-12-17T10:30", 60)).toBe(at("2026-12-17T10:00"));
    // Bir gün öncesi 20:00 (bitiş dahil değil) → randevu günü 10:00
    expect(plan("2026-12-17T20:00", 1440)).toBe(at("2026-12-17T10:00"));
  });

  it("açılışta randevu başladıysa ya da 15 dakika kaldıysa gönderilmez", () => {
    expect(plan("2026-12-17T09:00", 60)).toBeNull();
    expect(plan("2026-12-17T10:15", 60)).toBeNull();
    expect(plan("2026-12-17T10:16", 60)).toBe(at("2026-12-17T10:00"));
  });

  it("günlük cron'da randevuyu alan çalışmayı verir", () => {
    expect(plan("2026-12-18T15:00", 1440, daily)).toBe(at("2026-12-18T12:00"));
    expect(plan("2026-12-18T10:00", 1440, daily)).toBe(at("2026-12-17T12:00"));
  });
});
