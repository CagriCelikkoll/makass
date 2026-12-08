import { describe, expect, it } from "vitest";

import { DEFAULT_THEME, parseSiteContent, parseTheme } from "@/lib/site-schema";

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

  it("içerik hiç yoksa bütün bölümler gizlenir", () => {
    const content = parseSiteContent(null);
    expect(content.hero).toBeNull();
    expect(content.closing).toBeNull();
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
