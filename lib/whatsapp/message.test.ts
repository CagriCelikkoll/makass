import { describe, expect, it } from "vitest";

import {
  DEFAULT_MANUAL_TEMPLATE,
  messageValues,
  parseTemplateVariables,
  renderManualTemplate,
  validateManualTemplate,
  validateTemplateName,
  validateTemplateVariables,
} from "@/lib/whatsapp/message";

const values = messageValues({
  customerName: " Ahmet ",
  shopName: "Altın Makas",
  serviceName: null,
  startsAt: "2026-12-17T21:30:00Z",
  timeZone: "Europe/Istanbul",
});

describe("elle hatırlatma metni", () => {
  it("alanları dükkân saatiyle doldurur", () => {
    expect(renderManualTemplate("{ad} {dukkan} {tarih} {saat} {hizmet} {yok}", values)).toBe(
      "Ahmet Altın Makas 18 Aralık Cuma 00:30 Randevu {yok}",
    );
  });

  it("varsayılan metni kabul eder; boş metni ve bilinmeyen alanı reddeder", () => {
    expect(validateManualTemplate(DEFAULT_MANUAL_TEMPLATE)).toBeNull();
    expect(validateManualTemplate("  ")).toMatch(/gerekli/);
    expect(validateManualTemplate("Merhaba {isim}")).toContain("{isim}");
  });
});

describe("Meta şablonu", () => {
  it("şablon adını denetler", () => {
    expect(validateTemplateName("randevu_hatirlatma")).toBeNull();
    expect(validateTemplateName("Randevu Hatırlatma")).not.toBeNull();
    expect(validateTemplateName("")).not.toBeNull();
  });

  it("sıralı sayıları ya da adları kabul eder, karışığı reddeder", () => {
    const check = (...names: string[]) =>
      validateTemplateVariables(names.map((name) => ({ name, field: "ad" })));
    expect(check()).toBeNull();
    expect(check("2", "1")).toBeNull();
    expect(check("musteri", "gun_1")).toBeNull();
    expect(check("1", "3")).not.toBeNull();
    expect(check("1", "musteri")).not.toBeNull();
    expect(check("1", "1")).not.toBeNull();
    expect(check("")).not.toBeNull();
  });

  it("veritabanındaki bozuk satırları atar", () => {
    expect(
      parseTemplateVariables([{ name: "1", field: "ad" }, { name: "2", field: "x" }, null]),
    ).toEqual([{ name: "1", field: "ad" }]);
    expect(parseTemplateVariables(null)).toEqual([]);
  });
});
