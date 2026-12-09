import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import {
  configuredMainUrl,
  createDomainCache,
  CUSTOM_DOMAIN_NOT_FOUND_PATH,
  isPlatformHost,
  normalizeHost,
  routeCustomDomain,
  stripWww,
} from "@/lib/custom-domain";
import { updateSession } from "@/lib/supabase/proxy";

/** Domain → slug, 5 dakika önbellekli: her istekte veritabanına gidilmez. */
const resolveDomain = createDomainCache(async (domain) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("shops")
    .select("slug")
    .eq("custom_domain", domain)
    .eq("is_active", true)
    .maybeSingle();
  // Hata önbelleğe yazılmasın diye fırlatılır (createDomainCache null döner).
  if (error) throw error;
  return data?.slug ?? null;
});

export async function proxy(request: NextRequest) {
  const mainUrl = configuredMainUrl();
  const host = normalizeHost(request.headers.get("host"));

  if (!isPlatformHost(host, mainUrl)) {
    const slug = await resolveDomain(stripWww(host));
    if (slug) {
      const decision = routeCustomDomain({
        requestHost: host,
        pathname: request.nextUrl.pathname,
        search: request.nextUrl.search,
        slug,
        mainUrl,
      });
      switch (decision.kind) {
        case "redirect":
          return NextResponse.redirect(decision.url, decision.status);
        case "rewrite": {
          const target = request.nextUrl.clone();
          target.pathname = decision.pathname;
          target.search = decision.search;
          return NextResponse.rewrite(target);
        }
        case "not-found": {
          const target = request.nextUrl.clone();
          target.pathname = CUSTOM_DOMAIN_NOT_FOUND_PATH;
          target.search = "";
          return NextResponse.rewrite(target);
        }
        case "next":
          return NextResponse.next();
      }
    }
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
