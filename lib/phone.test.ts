import { describe, expect, it } from "vitest";

import { normalizeTrMobile } from "@/lib/phone";

describe("normalizeTrMobile", () => {
  it("yaygın girişleri +90 formatına çevirir", () => {
    expect(normalizeTrMobile("0532 123 45 67")).toBe("+905321234567");
    expect(normalizeTrMobile("5321234567")).toBe("+905321234567");
    expect(normalizeTrMobile("+90 532 123 4567")).toBe("+905321234567");
    expect(normalizeTrMobile("0090 532 123 45 67")).toBe("+905321234567");
    expect(normalizeTrMobile("(0532) 123-45-67")).toBe("+905321234567");
  });

  it("cep olmayan veya eksik numaraları reddeder", () => {
    expect(normalizeTrMobile("0212 123 45 67")).toBeNull();
    expect(normalizeTrMobile("532123456")).toBeNull();
    expect(normalizeTrMobile("+1 532 123 4567")).toBeNull();
    expect(normalizeTrMobile("")).toBeNull();
    expect(normalizeTrMobile("abc")).toBeNull();
  });
});
