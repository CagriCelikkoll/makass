/**
 * Dükkânlara özel alan adı (ör. haltinmakas.com → altinmakas). Saf fonksiyonlar:
 * proxy.ts karar verir, sayfalar link üretir, testler doğrudan çağırır.
 */

/** Host başlığını karşılaştırılabilir biçime getirir: küçük harf, port ve sondaki nokta yok. */
export function normalizeHost(host: string | null | undefined): string {
  if (!host) return "";
  const first = host.split(",")[0].trim().toLowerCase();
  // IPv6 ([::1]:3000) köşeli parantezle gelir; port yalnızca son ':' sonrasıdır.
  const withoutPort = first.startsWith("[")
    ? first.slice(0, first.indexOf("]") + 1)
    : first.replace(/:\d+$/, "");
  return withoutPort.replace(/\.$/, "");
}

/** custom_domain sütunundaki biçim: www.'suz. */
export function stripWww(host: string): string {
  return host.startsWith("www.") ? host.slice(4) : host;
}

/** NEXT_PUBLIC_MAIN_URL; geçerli bir http(s) adresi değilse null. Sonunda / olmaz. */
export function parseMainUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function configuredMainUrl(): string | null {
  return parseMainUrl(process.env.NEXT_PUBLIC_MAIN_URL);
}

/**
 * Domain eşlemesi aranmayacak host'lar: ana adres, yerel geliştirme ve Vercel
 * önizleme adresleri. Böylece bu host'larda istek veritabanına hiç gitmez.
 */
export function isPlatformHost(host: string, mainUrl: string | null): boolean {
  if (!host) return true;
  if (mainUrl && host === normalizeHost(new URL(mainUrl).host)) return true;
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".vercel.app")
  );
}

/** Ana adreste dahi özel domainde açılmayan yollar. */
function isMainOnlyPath(pathname: string) {
  return ["/panel", "/giris"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** public/ altındaki dosyalar ve Next.js'in kendi yolları dokunulmadan geçer. */
function isAssetPath(pathname: string) {
  if (pathname.startsWith("/_next/")) return true;
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  return last.includes(".");
}

/** Özel domainde var olmayan bir sayfa: [slug] sayfası bu adı bulamaz ve 404 döner. */
export const CUSTOM_DOMAIN_NOT_FOUND_PATH = "/_alan-adi-bulunamadi";

export type DomainDecision =
  | { kind: "next" }
  | { kind: "redirect"; url: string; status: 307 | 308 }
  | { kind: "rewrite"; pathname: string; search: string }
  | { kind: "not-found" };

/**
 * Özel domaine gelen isteğin ne olacağı. `requestHost` normalize edilmiş host'tur
 * (www. dahil); `slug` bu host'un (www.'suz) eşleştiği dükkândır.
 */
export function routeCustomDomain({
  requestHost,
  pathname,
  search,
  slug,
  mainUrl,
}: {
  requestHost: string;
  pathname: string;
  search: string;
  slug: string;
  mainUrl: string | null;
}): DomainDecision {
  const bareHost = stripWww(requestHost);

  if (bareHost !== requestHost) {
    return { kind: "redirect", url: `https://${bareHost}${pathname}${search}`, status: 308 };
  }

  if (isMainOnlyPath(pathname)) {
    // Ana adres bilinmiyorsa panel bu domainde açılmaz.
    return mainUrl
      ? { kind: "redirect", url: `${mainUrl}${pathname}${search}`, status: 307 }
      : { kind: "not-found" };
  }

  if (isAssetPath(pathname)) return { kind: "next" };

  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (path === "/") return { kind: "rewrite", pathname: `/${slug}`, search };
  if (path === "/randevu") return { kind: "rewrite", pathname: `/${slug}/randevu`, search };
  if (path === "/kvkk") {
    const params = new URLSearchParams(search);
    params.set("dukkan", slug);
    return { kind: "rewrite", pathname: "/kvkk", search: `?${params.toString()}` };
  }

  // Ana adresteki biçimle gelen kendi sayfası kısa adrese taşınır.
  if (path === `/${slug}`) return { kind: "redirect", url: `https://${bareHost}/${search}`, status: 308 };
  if (path === `/${slug}/randevu`) {
    return { kind: "redirect", url: `https://${bareHost}/randevu${search}`, status: 308 };
  }

  // Başka dükkânın sayfası ve diğer her yol bu domainde yoktur.
  return { kind: "not-found" };
}

/** Domain → slug eşlemesi için kısa süreli önbellek. Bulunamayan domain de (null) saklanır. */
export function createDomainCache(
  lookup: (domain: string) => Promise<string | null>,
  { ttlMs = 5 * 60 * 1000, now = () => Date.now() }: { ttlMs?: number; now?: () => number } = {},
) {
  const entries = new Map<string, { slug: string | null; expires: number }>();
  const pending = new Map<string, Promise<string | null>>();

  return async function resolve(domain: string): Promise<string | null> {
    const hit = entries.get(domain);
    if (hit && hit.expires > now()) return hit.slug;

    const inFlight = pending.get(domain);
    if (inFlight) return inFlight;

    const promise = lookup(domain)
      .then((slug) => {
        entries.set(domain, { slug, expires: now() + ttlMs });
        return slug;
      })
      // Veritabanı hatası önbelleğe yazılmaz; bir sonraki istek yeniden dener.
      .catch(() => null)
      .finally(() => pending.delete(domain));
    pending.set(domain, promise);
    return promise;
  };
}
