import { describe, expect, it } from "vitest";

import { jsonLdLogoUrl, postalAddress } from "@/lib/site-jsonld";

describe("jsonLdLogoUrl", () => {
  it("site içi logoyu alan adıyla ve png olarak verir", () => {
    expect(jsonLdLogoUrl("/shops/a/logo.webp", "https://example.com")).toBe(
      "https://example.com/shops/a/logo.png",
    );
  });

  it("tam adresi değiştirmez, logo yoksa boş döner", () => {
    const url = "https://cdn.example.com/logo.webp";
    expect(jsonLdLogoUrl(url, "https://example.com")).toBe(url);
    expect(jsonLdLogoUrl(undefined, "https://example.com")).toBeNull();
  });
});

describe("postalAddress", () => {
  it("sondaki ilçe/il bilgisini ayırır", () => {
    expect(
      postalAddress("Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1, Osmangazi/Bursa"),
    ).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1",
      addressLocality: "Osmangazi",
      addressRegion: "Bursa",
      addressCountry: "TR",
    });
  });

  it("posta kodunu ayrı alana yazar", () => {
    expect(
      postalAddress(
        "Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1, 16240 Osmangazi/Bursa",
      ),
    ).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1",
      postalCode: "16240",
      addressLocality: "Osmangazi",
      addressRegion: "Bursa",
      addressCountry: "TR",
    });
  });

  it("ilçe/il yoksa adresi olduğu gibi bırakır", () => {
    for (const address of ["İstanbul", "Hürriyet Sokak, No: 9/1"]) {
      expect(postalAddress(address)).toEqual({
        "@type": "PostalAddress",
        streetAddress: address,
        addressCountry: "TR",
      });
    }
  });
});
