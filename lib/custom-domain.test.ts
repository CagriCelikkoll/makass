import { describe, expect, it, vi } from "vitest";

import {
  createDomainCache,
  isPlatformHost,
  normalizeHost,
  parseMainUrl,
  routeCustomDomain,
  stripWww,
} from "@/lib/custom-domain";

const MAIN = "https://makass-liard.vercel.app";

function route(pathname: string, { host = "haltinmakas.com", search = "", mainUrl = MAIN as string | null } = {}) {
  return routeCustomDomain({ requestHost: host, pathname, search, slug: "altinmakas", mainUrl });
}

describe("host eşleme", () => {
  it("host'u küçük harfe çevirir, portu ve sondaki noktayı atar", () => {
    expect(normalizeHost("HAltinMakas.com:443")).toBe("haltinmakas.com");
    expect(normalizeHost("haltinmakas.com.")).toBe("haltinmakas.com");
    expect(normalizeHost("[::1]:3000")).toBe("[::1]");
    expect(normalizeHost(null)).toBe("");
  });

  it("www. önekini eşleme için atar", () => {
    expect(stripWww("www.haltinmakas.com")).toBe("haltinmakas.com");
    expect(stripWww("haltinmakas.com")).toBe("haltinmakas.com");
  });

  it("ana adres, yerel ve Vercel host'larında veritabanına bakılmaz", () => {
    expect(isPlatformHost("makass-liard.vercel.app", MAIN)).toBe(true);
    expect(isPlatformHost("makass-git-dal.vercel.app", MAIN)).toBe(true);
    expect(isPlatformHost("localhost", null)).toBe(true);
    expect(isPlatformHost("127.0.0.1", null)).toBe(true);
    expect(isPlatformHost("haltinmakas.com", MAIN)).toBe(false);
  });

  it("NEXT_PUBLIC_MAIN_URL yalnızca geçerli http(s) adresiyse kullanılır", () => {
    expect(parseMainUrl("https://makass-liard.vercel.app/")).toBe(MAIN);
    expect(parseMainUrl("")).toBeNull();
    expect(parseMainUrl(undefined)).toBeNull();
    expect(parseMainUrl("makass-liard.vercel.app")).toBeNull();
  });
});

describe("özel domain yönlendirmesi", () => {
  it("dükkân sayfalarını adres değişmeden iç yola yazar", () => {
    expect(route("/")).toEqual({ kind: "rewrite", pathname: "/altinmakas", search: "" });
    expect(route("/randevu")).toEqual({ kind: "rewrite", pathname: "/altinmakas/randevu", search: "" });
    expect(route("/randevu/")).toEqual({ kind: "rewrite", pathname: "/altinmakas/randevu", search: "" });
    expect(route("/", { search: "?_rsc=abc" })).toEqual({
      kind: "rewrite",
      pathname: "/altinmakas",
      search: "?_rsc=abc",
    });
  });

  it("/kvkk dükkân parametresiyle açılır; başka dükkân parametresi geçersiz kılınır", () => {
    expect(route("/kvkk")).toEqual({ kind: "rewrite", pathname: "/kvkk", search: "?dukkan=altinmakas" });
    expect(route("/kvkk", { search: "?dukkan=baskadukkan" })).toEqual({
      kind: "rewrite",
      pathname: "/kvkk",
      search: "?dukkan=altinmakas",
    });
  });

  it("www. ile gelen istek www.'suz adrese 308 ile gider", () => {
    expect(route("/randevu", { host: "www.haltinmakas.com", search: "?a=1" })).toEqual({
      kind: "redirect",
      url: "https://haltinmakas.com/randevu?a=1",
      status: 308,
    });
    expect(route("/panel", { host: "www.haltinmakas.com" })).toMatchObject({
      url: "https://haltinmakas.com/panel",
    });
  });

  it("/panel ve /giris ana adresteki aynı yola gider", () => {
    expect(route("/panel")).toEqual({ kind: "redirect", url: `${MAIN}/panel`, status: 307 });
    expect(route("/panel/ayarlar", { search: "?x=1" })).toEqual({
      kind: "redirect",
      url: `${MAIN}/panel/ayarlar?x=1`,
      status: 307,
    });
    expect(route("/giris")).toEqual({ kind: "redirect", url: `${MAIN}/giris`, status: 307 });
  });

  it("ana adres bilinmiyorsa panel bu domainde açılmaz", () => {
    expect(route("/panel", { mainUrl: null })).toEqual({ kind: "not-found" });
  });

  it("başka dükkânın sayfası ve bilinmeyen yollar 404 olur", () => {
    expect(route("/baskadukkan")).toEqual({ kind: "not-found" });
    expect(route("/baskadukkan/randevu")).toEqual({ kind: "not-found" });
    expect(route("/panelx")).toEqual({ kind: "not-found" });
  });

  it("kendi /slug yolu kısa adrese taşınır", () => {
    expect(route("/altinmakas")).toEqual({ kind: "redirect", url: "https://haltinmakas.com/", status: 308 });
    expect(route("/altinmakas/randevu")).toEqual({
      kind: "redirect",
      url: "https://haltinmakas.com/randevu",
      status: 308,
    });
  });

  it("public/ dosyaları ve _next yolları olduğu gibi geçer", () => {
    expect(route("/shops/altinmakas/logo-gold.webp")).toEqual({ kind: "next" });
    expect(route("/icons/icon-192.png")).toEqual({ kind: "next" });
    expect(route("/manifest.webmanifest")).toEqual({ kind: "next" });
    expect(route("/_next/static/chunks/a.js")).toEqual({ kind: "next" });
  });
});

describe("domain önbelleği", () => {
  it("5 dakika içinde aynı domain için veritabanına tekrar gitmez", async () => {
    let time = 0;
    const lookup = vi.fn(async (domain: string) => (domain === "haltinmakas.com" ? "altinmakas" : null));
    const resolve = createDomainCache(lookup, { now: () => time });

    expect(await resolve("haltinmakas.com")).toBe("altinmakas");
    expect(await resolve("bilinmeyen.com")).toBeNull();
    time = 4 * 60 * 1000;
    expect(await resolve("haltinmakas.com")).toBe("altinmakas");
    expect(await resolve("bilinmeyen.com")).toBeNull();
    expect(lookup).toHaveBeenCalledTimes(2);

    time = 5 * 60 * 1000 + 1;
    await resolve("haltinmakas.com");
    expect(lookup).toHaveBeenCalledTimes(3);
  });

  it("eşzamanlı istekler tek sorguyu paylaşır, hata önbelleğe yazılmaz", async () => {
    const lookup = vi
      .fn<(domain: string) => Promise<string | null>>()
      .mockRejectedValueOnce(new Error("ağ"))
      .mockResolvedValue("altinmakas");
    const resolve = createDomainCache(lookup);

    expect(await resolve("haltinmakas.com")).toBeNull();
    const [a, b] = await Promise.all([resolve("haltinmakas.com"), resolve("haltinmakas.com")]);
    expect([a, b]).toEqual(["altinmakas", "altinmakas"]);
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
