import { describe, expect, it } from "vitest";

import { isOnShopDomain, shopPaths, shopPublicUrls } from "@/lib/shop-urls";

const MAIN = "https://makass-liard.vercel.app";

describe("site içi linkler", () => {
  it("özel domainde kısa yollar", () => {
    expect(shopPaths("altinmakas", true, MAIN)).toEqual({
      home: "/",
      booking: "/randevu",
      kvkk: "/kvkk",
      platform: MAIN,
    });
  });

  it("ana adreste /slug yolları", () => {
    expect(shopPaths("altinmakas", false, MAIN)).toEqual({
      home: "/altinmakas",
      booking: "/altinmakas/randevu",
      kvkk: "/kvkk?dukkan=altinmakas",
      platform: "/",
    });
  });

  it("istek dükkânın kendi domainine geldiyse özel domain sayılır", () => {
    expect(isOnShopDomain("haltinmakas.com", "haltinmakas.com")).toBe(true);
    expect(isOnShopDomain("haltinmakas.com", "HAltinmakas.com:443")).toBe(true);
    expect(isOnShopDomain("haltinmakas.com", "makass-liard.vercel.app")).toBe(false);
    expect(isOnShopDomain(null, "haltinmakas.com")).toBe(false);
  });
});

describe("herkese açık adresler", () => {
  it("özel domain varsa canonical ve paylaşım o domainde", () => {
    expect(shopPublicUrls("altinmakas", "haltinmakas.com", MAIN)).toEqual({
      origin: "https://haltinmakas.com",
      home: "https://haltinmakas.com",
      booking: "https://haltinmakas.com/randevu",
    });
  });

  it("özel domain yoksa ana adres", () => {
    expect(shopPublicUrls("altinmakas", null, MAIN)).toEqual({
      origin: MAIN,
      home: `${MAIN}/altinmakas`,
      booking: `${MAIN}/altinmakas/randevu`,
    });
  });
});
