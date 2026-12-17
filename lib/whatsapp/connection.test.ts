import { describe, expect, it } from "vitest";

import { connectionView, type WhatsAppConnectionRow } from "@/lib/whatsapp/connection";

const now = new Date("2026-12-17T12:00:00Z");
const row: WhatsAppConnectionRow = {
  desired: "connected",
  status: "connected",
  phone: "+905551112233",
  reason: null,
  requested_at: "2026-12-17T11:00:00Z",
  lease_until: "2026-12-17T12:00:40Z",
};

describe("connectionView", () => {
  it("yalnızca servisin kilidindeki bağlı numara sorunsuzdur", () => {
    expect(connectionView(row, now)).toEqual({
      state: "connected",
      phone: "+905551112233",
      problem: null,
    });
    expect(connectionView(null, now).state).toBe("disconnected");
    expect(connectionView({ ...row, status: "reconnecting" }, now).problem).toMatch(/koptu/);
  });

  it("servis çökerse bağlı görünen numara da sorunlu sayılır", () => {
    const stale = { ...row, lease_until: "2026-12-17T11:59:00Z" };
    expect(connectionView(stale, now).state).toBe("service-down");
    // Yeni istekte servisin alması için süre tanınır.
    expect(
      connectionView(
        { ...row, status: "connecting", lease_until: null, requested_at: "2026-12-17T11:59:50Z" },
        now,
      ).state,
    ).toBe("connecting");
  });

  it("durdurulan ve kaldırılan numara", () => {
    const stopped = { ...row, desired: "paused", status: "stopped", lease_until: null } as const;
    expect(connectionView({ ...stopped, reason: "FORBIDDEN" }, now).problem).toMatch(/kısıtlanmış/);
    expect(connectionView({ ...stopped, reason: "X" }, now).state).toBe("stopped");
    expect(connectionView({ ...row, desired: "removed" }, now).state).toBe("removing");
    expect(
      connectionView({ ...row, desired: "removed", status: "disconnected", lease_until: null }, now)
        .state,
    ).toBe("disconnected");
  });
});
