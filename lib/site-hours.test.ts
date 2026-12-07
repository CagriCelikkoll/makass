import { describe, expect, it } from "vitest";

import { buildPublicHours } from "@/lib/site-hours";

describe("buildPublicHours", () => {
  const hours = [
    { weekday: 6, is_closed: true, open_time: null, close_time: null },
    { weekday: 0, is_closed: false, open_time: "09:00:00", close_time: "20:00:00" },
    { weekday: 2, is_closed: false, open_time: "10:00:00", close_time: "19:30:00" },
  ];

  it("Pazartesi'den başlar ve bugünü işaretler", () => {
    const lines = buildPublicHours(hours, 2);
    expect(lines.map((line) => line.name)[0]).toBe("Pazartesi");
    expect(lines.map((line) => line.name)[6]).toBe("Pazar");
    expect(lines.find((line) => line.isToday)?.name).toBe("Çarşamba");
  });

  it("kapanış saatini close_time olarak ve kapalı günü Kapalı yazar", () => {
    const lines = buildPublicHours(hours, 0);
    expect(lines[0].label).toBe("09:00–20:00");
    expect(lines[2].label).toBe("10:00–19:30");
    expect(lines[6].label).toBe("Kapalı");
    expect(lines[1].label).toBe("Kapalı");
  });
});
