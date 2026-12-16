import { describe, expect, it } from "vitest";

import { fromZonedTime } from "date-fns-tz";

import {
  choosePanelShop,
  countBlockingAppointments,
  nextFullHourRange,
  panelTabs,
  validateWorkingDay,
  validateNewPassword,
  validateWorkingWeek,
  type WorkingDayInput,
} from "@/lib/panel";

function day(overrides: Partial<WorkingDayInput> = {}): WorkingDayInput {
  return {
    weekday: 0,
    is_closed: false,
    open_time: "09:00",
    close_time: "18:00",
    break_start: null,
    break_end: null,
    ...overrides,
  };
}

describe("validateWorkingDay", () => {
  it("kapalı günü kabul eder", () => {
    expect(
      validateWorkingDay(
        day({ is_closed: true, open_time: null, close_time: null }),
      ),
    ).toBeNull();
  });

  it("kapanış açılıştan sonra değilse reddeder", () => {
    expect(validateWorkingDay(day({ open_time: "18:00", close_time: "09:00" })))
      .toMatch(/kapanış/i);
  });

  it("molayı çalışma saatinin dışında reddeder", () => {
    expect(
      validateWorkingDay(
        day({ break_start: "08:00", break_end: "09:30" }),
      ),
    ).toMatch(/mola/i);
  });

  it("çalışma saati içindeki molayı kabul eder", () => {
    expect(
      validateWorkingDay(day({ break_start: "13:00", break_end: "14:00" })),
    ).toBeNull();
  });
});

describe("validateWorkingWeek", () => {
  it("yedi geçerli günü kabul eder", () => {
    const days = Array.from({ length: 7 }, (_, weekday) => day({ weekday }));
    expect(validateWorkingWeek(days)).toBeNull();
  });
});

describe("nextFullHourRange", () => {
  const tz = "Europe/Istanbul";

  it("şu andan sonraki tam saatten bir saatlik aralık verir", () => {
    expect(nextFullHourRange(fromZonedTime("2026-12-08T15:10:00", tz), tz)).toEqual({
      date: "2026-12-08",
      startTime: "16:00",
      endTime: "17:00",
    });
  });

  it("gece yarısını aşan aralığı ertesi güne alır", () => {
    expect(nextFullHourRange(fromZonedTime("2026-12-08T23:10:00", tz), tz)).toEqual({
      date: "2026-12-09",
      startTime: "00:00",
      endTime: "01:00",
    });
  });
});

describe("countBlockingAppointments", () => {
  const start = new Date("2026-12-08T10:00:00+03:00");
  const end = new Date("2026-12-08T12:00:00+03:00");

  it("çakışan randevuyu sayar, bitişik ve iptal olanı saymaz", () => {
    const count = countBlockingAppointments(
      [
        {
          startsAt: new Date("2026-12-08T11:00:00+03:00"),
          endsAt: new Date("2026-12-08T11:30:00+03:00"),
          status: "confirmed",
        },
        {
          startsAt: new Date("2026-12-08T12:00:00+03:00"),
          endsAt: new Date("2026-12-08T12:30:00+03:00"),
          status: "confirmed",
        },
        {
          startsAt: new Date("2026-12-08T10:30:00+03:00"),
          endsAt: new Date("2026-12-08T11:00:00+03:00"),
          status: "cancelled",
        },
      ],
      start,
      end,
    );

    expect(count).toBe(1);
  });
});

describe("choosePanelShop", () => {
  const a = { role: "owner" as const, shop: { id: "a" } };
  const b = { role: "staff" as const, shop: { id: "b" } };

  it("çerezdeki dükkân üyelikler arasındaysa onu seçer", () => {
    expect(choosePanelShop([a, b], "b")).toBe(b);
  });

  it("çerez yoksa ya da üyesi olmadığı dükkânı gösteriyorsa ilkini seçer", () => {
    expect(choosePanelShop([a, b], undefined)).toBe(a);
    expect(choosePanelShop([a, b], "baskasinin-dukkani")).toBe(a);
  });

  it("üyelik yoksa boş döner", () => {
    expect(choosePanelShop([], "a")).toBeNull();
  });
});

describe("panelTabs", () => {
  it("staff ayarları görmez, hesap sekmesini görür", () => {
    const hrefs = panelTabs("staff").map((tab) => tab.href);
    expect(hrefs).not.toContain("/panel/ayarlar");
    expect(hrefs).toContain("/panel/hesap");
    expect(panelTabs("owner").map((tab) => tab.href)).toContain("/panel/ayarlar");
  });

  it("WhatsApp sekmesi yalnızca hatırlatma açıkken görünür", () => {
    expect(panelTabs("staff").map((tab) => tab.href)).not.toContain("/panel/whatsapp");
    expect(panelTabs("staff", true).map((tab) => tab.href)).toContain("/panel/whatsapp");
  });
});

describe("validateNewPassword", () => {
  it("en az 8 karakter ve aynı tekrar ister", () => {
    expect(validateNewPassword("kisa", "kisa")).toMatch(/en az 8/);
    expect(validateNewPassword("uzunsifre1", "uzunsifre2")).toBe("Şifreler aynı değil.");
    expect(validateNewPassword("uzunsifre1", "uzunsifre1")).toBeNull();
  });
});
