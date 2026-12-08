import { describe, expect, it } from "vitest";

import {
  DEFAULT_THEME,
  parseImageSrc,
  parseSiteContent,
  parseTheme,
} from "@/lib/site-schema";

const hero = {
  eyebrow: "2006'DAN BERİ",
  titleLine1: "Çıraklıktan",
  titleLine2: "Ustalığa",
  subtitle: "Özenle.",
};

describe("parseSiteContent", () => {
  it("bozuk bölümü gizler, sağlam bölümü bırakır", () => {
    const content = parseSiteContent({
      hero,
      stats: [{ value: "", label: "eksik" }],
      about: { title: "Hikayemiz" },
    });

    expect(content.hero?.titleLine1).toBe("Çıraklıktan");
    expect(content.stats).toBeNull();
    expect(content.about).toBeNull();
    expect(content.vip).toBeNull();
  });

  it("about.highlight isteğe bağlıdır", () => {
    const about = { title: "Hikayemiz", short: "Kısa", full: "Uzun" };
    expect(parseSiteContent({ about }).about).toEqual(about);
    expect(
      parseSiteContent({ about: { ...about, highlight: "Saygı" } }).about?.highlight,
    ).toBe("Saygı");
  });

  it("brand isteğe bağlıdır, geçersiz yol kabul edilmez", () => {
    const brand = { logoUrl: "/shops/a/logo.webp", markUrl: "https://cdn.example.com/m.webp" };
    expect(parseSiteContent({ hero }).brand).toBeNull();
    expect(parseSiteContent({ brand }).brand).toEqual(brand);
    expect(parseSiteContent({ brand: { markUrl: "javascript:alert(1)" } }).brand).toBeNull();
  });

  it("içerik hiç yoksa bütün bölümler gizlenir", () => {
    const content = parseSiteContent(null);
    expect(content.hero).toBeNull();
    expect(content.closing).toBeNull();
  });
});

describe("parseImageSrc", () => {
  it("tam URL ve site içi yolu kabul eder", () => {
    for (const src of ["https://cdn.example.com/a.webp", "/shops/a/hero.webp"]) {
      expect(parseImageSrc(src)).toBe(src);
    }
  });

  it("diğer değerleri reddeder", () => {
    for (const src of ["", "hero.webp", "//example.com/a.webp", "javascript:alert(1)", null]) {
      expect(parseImageSrc(src)).toBeNull();
    }
  });

  it("hero mobil görseli isteğe bağlıdır", () => {
    const imageUrl = "/shops/a/hero.webp";
    expect(parseSiteContent({ hero: { ...hero, imageUrl } }).hero?.imageUrl).toBe(imageUrl);
    expect(
      parseSiteContent({ hero: { ...hero, imageUrl, imageUrlMobile: "/m.webp" } }).hero
        ?.imageUrlMobile,
    ).toBe("/m.webp");
  });
});

describe("parseTheme", () => {
  it("bozuk temada varsayılan renkleri kullanır", () => {
    expect(parseTheme({ bg: "navy" }).bg).toBe(DEFAULT_THEME.bg);
    expect(parseTheme({ ...DEFAULT_THEME, brand: "#112233" }).brand).toBe(
      "#112233",
    );
  });
});
