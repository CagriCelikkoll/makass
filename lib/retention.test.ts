import { describe, expect, it } from "vitest";

import {
  isAppointmentEnded,
  isRetentionDays,
  parseRetentionDays,
  retentionCutoff,
  retentionOptionLabel,
  retentionSentence,
  startOfShopDay,
} from "@/lib/retention";

describe("retention seçenekleri", () => {
  it("yalnızca kapalı, 1, 7, 30 ve 90 günü kabul eder", () => {
    for (const value of [null, 1, 7, 30, 90]) expect(isRetentionDays(value)).toBe(true);
    for (const value of [0, 2, 14, 365, -1, "30", undefined]) {
      expect(isRetentionDays(value)).toBe(false);
    }
  });

  it("bozuk değeri kapalıya değil varsayılan 30 güne çevirir", () => {
    expect(parseRetentionDays(null)).toBeNull();
    expect(parseRetentionDays(7)).toBe(7);
    expect(parseRetentionDays("90")).toBe(90);
    expect(parseRetentionDays(14)).toBe(30);
    expect(parseRetentionDays(undefined)).toBe(30);
  });

  it("etiketler", () => {
    expect(retentionOptionLabel(null)).toBe("Kapalı");
    expect(retentionOptionLabel(7)).toBe("7 gün sonra");
  });
});

describe("retentionCutoff", () => {
  const now = new Date("2026-12-09T00:00:00Z");

  it("kapalıysa sınır yoktur", () => {
    expect(retentionCutoff(now, null)).toBeNull();
  });

  it("gün sayısı kadar geriye gider", () => {
    expect(retentionCutoff(now, 1)?.toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(retentionCutoff(now, 30)?.toISOString()).toBe("2026-11-09T00:00:00.000Z");
  });
});

describe("isAppointmentEnded", () => {
  const now = new Date("2026-12-09T10:00:00Z");

  it("bitiş saati geçmişse bitmiştir", () => {
    expect(isAppointmentEnded("2026-12-09T09:59:00Z", now)).toBe(true);
    expect(isAppointmentEnded("2026-12-09T10:00:00Z", now)).toBe(true);
  });

  it("devam eden ve gelecekteki randevu bitmemiştir", () => {
    expect(isAppointmentEnded("2026-12-09T10:30:00Z", now)).toBe(false);
    expect(isAppointmentEnded("bozuk", now)).toBe(false);
  });
});

describe("startOfShopDay", () => {
  it("İstanbul gece yarısını UTC'ye çevirir", () => {
    expect(startOfShopDay("2026-12-09", "Europe/Istanbul").toISOString()).toBe(
      "2026-12-08T21:00:00.000Z",
    );
  });
});

describe("retentionSentence", () => {
  it("süreyi yazar, kapalıysa elle silmeyi anlatır", () => {
    expect(retentionSentence(30)).toBe(
      "Randevu bilgileriniz randevu tarihinden 30 gün sonra silinir.",
    );
    expect(retentionSentence(null)).toBe(
      "Randevu bilgileriniz dükkân tarafından elle silinene kadar saklanır.",
    );
    expect(retentionSentence(1)).toBe("Randevu bilgileriniz randevu tarihinden 1 gün sonra silinir.");
  });
});
