import { describe, expect, it } from "vitest";

import { dailyCronHour, dailyRunWindow, scheduleProblem } from "@/lib/whatsapp/schedule";

const now = new Date("2026-12-16T20:00:00Z");
const tz = "Europe/Istanbul";

describe("cron sıklığı", () => {
  it("günlük ifadeyi sık çalışandan ayırır", () => {
    expect(dailyCronHour("0 9 * * *")).toBe(9);
    expect(dailyCronHour("*/10 * * * *")).toBeNull();
    expect(dailyRunWindow(tz, now, "0 9 * * *")).toEqual({ from: "12:00", until: "13:00" });
    expect(dailyRunWindow(tz, now, "*/10 * * * *")).toBeNull();
  });

  it("günlük çalışmayla uyuşmayan ayarı reddeder", () => {
    const daily = { from: "12:00", until: "13:00" };
    const settings = { sendFrom: "10:00", sendUntil: "20:00", remindBeforeHours: 24 };
    expect(scheduleProblem(settings, daily)).toBeNull();
    expect(scheduleProblem({ ...settings, sendFrom: "14:00" }, daily)).toMatch(/12:00–13:00/);
    expect(scheduleProblem({ ...settings, sendUntil: "12:30" }, daily)).not.toBeNull();
    expect(scheduleProblem({ ...settings, remindBeforeHours: 3 }, daily)).toMatch(/24 saat/);
    expect(scheduleProblem({ ...settings, remindBeforeHours: 3 }, null)).toBeNull();
  });
});
