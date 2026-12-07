import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { describe, expect, it } from "vitest";

import {
  getAvailableSlots,
  shopWeekday,
  shopWeekdayFromJsDay,
  type SlotWorkingHours,
} from "@/lib/availability";

const tz = "Europe/Istanbul";

function at(day: string, clock: string): Date {
  return fromZonedTime(`${day}T${clock}`, tz);
}

function labels(slots: Date[]): string[] {
  return slots.map((slot) => formatInTimeZone(slot, tz, "HH:mm"));
}

function hours(
  open: string,
  close: string,
  breakStart: string | null = null,
  breakEnd: string | null = null,
): SlotWorkingHours {
  return {
    is_closed: false,
    open_time: open,
    close_time: close,
    break_start: breakStart,
    break_end: breakEnd,
  };
}

describe("shopWeekdayFromJsDay", () => {
  it("Pazar'ı 6, Pazartesi'yi 0 yapar", () => {
    expect(shopWeekdayFromJsDay(0)).toBe(6);
    expect(shopWeekdayFromJsDay(1)).toBe(0);
    expect(shopWeekdayFromJsDay(6)).toBe(5);
  });
});

describe("shopWeekday", () => {
  it("dükkân saat dilimindeki günü kullanır", () => {
    expect(shopWeekday(at("2026-12-07", "12:00:00"), tz)).toBe(0);
    expect(shopWeekday(at("2026-12-13", "12:00:00"), tz)).toBe(6);
  });
});

describe("getAvailableSlots", () => {
  const day = "2026-12-08";
  const date = at(day, "12:00:00");
  const now = at("2026-12-01", "09:00:00");

  it("normal günde açılıştan kapanışa kadar adım üretir", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("09:00:00", "12:00:00"),
      busyRanges: [],
      serviceDurationMinutes: 30,
      slotStepMinutes: 30,
      minNoticeMinutes: 60,
      now,
    });

    expect(labels(slots)).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
    ]);
  });

  it("molayla çakışan slotları çıkarır", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("09:00:00", "17:00:00", "13:00:00", "14:00:00"),
      busyRanges: [],
      serviceDurationMinutes: 60,
      slotStepMinutes: 60,
      minNoticeMinutes: 0,
      now,
    });

    expect(labels(slots)).toEqual([
      "09:00",
      "10:00",
      "11:00",
      "12:00",
      "14:00",
      "15:00",
      "16:00",
    ]);
  });

  it("kapalı günde boş liste döner", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: {
        is_closed: true,
        open_time: null,
        close_time: null,
        break_start: null,
        break_end: null,
      },
      busyRanges: [],
      serviceDurationMinutes: 30,
      slotStepMinutes: 15,
      minNoticeMinutes: 0,
      now,
    });

    expect(slots).toEqual([]);
  });

  it("dolu randevuyla çakışanı çıkarır, bitişe bitişik olanı bırakır", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("09:00:00", "12:00:00"),
      busyRanges: [
        { starts_at: at(day, "10:00:00"), ends_at: at(day, "10:30:00") },
      ],
      serviceDurationMinutes: 30,
      slotStepMinutes: 15,
      minNoticeMinutes: 0,
      now,
    });

    expect(labels(slots)).not.toContain("09:45");
    expect(labels(slots)).not.toContain("10:00");
    expect(labels(slots)).not.toContain("10:15");
    expect(labels(slots)).toContain("09:30");
    expect(labels(slots)).toContain("10:30");
  });

  it("kapatılmış saati (time_off) dolu aralık gibi görür", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("14:00:00", "18:00:00"),
      busyRanges: [
        { starts_at: at(day, "15:00:00"), ends_at: at(day, "17:00:00") },
      ],
      serviceDurationMinutes: 30,
      slotStepMinutes: 30,
      minNoticeMinutes: 0,
      now,
    });

    expect(labels(slots)).toEqual(["14:00", "14:30", "17:00", "17:30"]);
  });

  it("süresi kapanış saatini taşıyan slotu almaz", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("19:00:00", "20:00:00"),
      busyRanges: [],
      serviceDurationMinutes: 45,
      slotStepMinutes: 15,
      minNoticeMinutes: 0,
      now,
    });

    expect(labels(slots)).toEqual(["19:00", "19:15"]);
  });

  it("min notice ile bugünün geçmiş saatlerini eler", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("09:00:00", "13:00:00"),
      busyRanges: [],
      serviceDurationMinutes: 30,
      slotStepMinutes: 30,
      minNoticeMinutes: 60,
      now: at(day, "10:00:00"),
    });

    expect(labels(slots)).toEqual(["11:00", "11:30", "12:00", "12:30"]);
  });

  it("45 dakikalık hizmeti 15 dakikalık adımlarla yerleştirir", () => {
    const slots = getAvailableSlots({
      date,
      timezone: tz,
      workingHours: hours("09:00:00", "11:00:00"),
      busyRanges: [],
      serviceDurationMinutes: 45,
      slotStepMinutes: 15,
      minNoticeMinutes: 0,
      now,
    });

    expect(labels(slots)).toEqual([
      "09:00",
      "09:15",
      "09:30",
      "09:45",
      "10:00",
      "10:15",
    ]);
  });
});
