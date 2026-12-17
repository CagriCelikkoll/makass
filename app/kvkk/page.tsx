// TASLAK — hukuki kontrol gerekir. Bu not sayfada gösterilmez.

import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense, type ReactNode } from "react";

import { ShopFrame } from "@/components/site/shop-frame";
import { ShopLogo, ShopMark } from "@/components/site/shop-logo";
import { siteFontVariables } from "@/components/site/site-fonts";
import { formatTrMobile, toTelHref } from "@/lib/phone";
import { parseRetentionDays, retentionSentence } from "@/lib/retention";
import { shopLinks } from "@/lib/shop-request";
import { parseSiteContent, parseTheme, type SiteBrand } from "@/lib/site-schema";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Aydınlatma Metni | MakaSs",
  description: "Randevu sırasında işlenen kişisel verilere ilişkin aydınlatma metni.",
};

/** Dükkân bilinmiyorsa (link ?dukkan= taşımıyorsa) genel cümleler. */
const GENERAL_CONTROLLER =
  "Randevu aldığınız berber, kendi dükkânı için toplanan kişisel verilerin veri sorumlusudur. MakaSs bu verileri berber adına randevu kaydını tutmak için işler.";
const GENERAL_RETENTION =
  "Randevu bilgileri, randevu aldığınız dükkânın seçtiği süre (1, 7, 30 veya 90 gün) dolunca kalıcı olarak silinir; dükkân geçmiş randevuları daha önce elle de silebilir.";

type KvkkSearchParams = Promise<{ dukkan?: string | string[] }>;

type KvkkShop = {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  /** undefined: sütun henüz yok (0006 çalışmadı); null: otomatik silme kapalı. */
  retention_days?: number | null;
};

/** ?dukkan=slug ile gelinen aktif dükkân. */
const loadShop = cache(async (slug: string): Promise<KvkkShop | null> => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;

  const supabase = await createClient();
  const query = (columns: string) =>
    supabase.from("shops").select(columns).eq("slug", slug).eq("is_active", true).maybeSingle();

  const full = await query("id, slug, name, address, phone, retention_days");
  if (!full.error) return full.data as KvkkShop | null;
  // retention_days sütunu henüz yoksa dükkân bilgileri ve dönüş linki yine çalışsın.
  const basic = await query("id, slug, name, address, phone");
  return basic.error ? null : (basic.data as KvkkShop | null);
});

/** Dükkânın sitesindeki tema ve logo. */
async function loadSite(shopId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_sites")
    .select("theme, content")
    .eq("shop_id", shopId)
    .maybeSingle();
  const row = error ? null : data;
  return { theme: parseTheme(row?.theme), brand: parseSiteContent(row?.content).brand };
}

export default function KvkkPage({ searchParams }: { searchParams: KvkkSearchParams }) {
  return (
    <Suspense fallback={<KvkkDocument shop={null} />}>
      <KvkkContent searchParams={searchParams} />
    </Suspense>
  );
}

async function KvkkContent({ searchParams }: { searchParams: KvkkSearchParams }) {
  const { dukkan } = await searchParams;
  const slug = typeof dukkan === "string" ? dukkan.trim().toLowerCase() : "";
  const shop = await loadShop(slug);
  if (!shop) return <KvkkDocument shop={null} />;

  const [{ theme, brand }, { paths }] = await Promise.all([
    loadSite(shop.id),
    shopLinks(shop.slug),
  ]);

  // Dükkânın sitesindeki renkler, fontlar ve logo.
  return (
    <div className={siteFontVariables}>
      <ShopFrame theme={theme}>
        <KvkkDocument shop={shop} brand={brand} homeHref={paths.home} />
      </ShopFrame>
    </div>
  );
}

function Section({ title, themed, children }: { title: string; themed: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className={cn("font-semibold", themed ? "site-display text-lg" : "text-base")}>{title}</h2>
      {children}
    </section>
  );
}

function KvkkDocument({
  shop,
  brand,
  homeHref,
}: {
  shop: KvkkShop | null;
  brand?: SiteBrand | null;
  homeHref?: string;
}) {
  const themed = shop !== null;
  const linkClass = cn(
    "text-sm underline underline-offset-4",
    themed && "transition-colors hover:text-(--site-brand)",
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-6 px-4 py-8">
      {shop ? (
        <Link href={homeHref ?? "/"} aria-label={`${shop.name} ana sayfa`} className="w-fit">
          {brand?.logoUrl ? (
            <ShopLogo src={brand.logoUrl} alt={`${shop.name} logosu`} className="w-[120px]" />
          ) : (
            <span className="flex items-center gap-3">
              <ShopMark name={shop.name} markUrl={brand?.markUrl} />
              <span className="font-medium">{shop.name}</span>
            </span>
          )}
        </Link>
      ) : null}

      <div className="flex flex-col gap-2">
        <h1
          className={cn(
            "leading-tight",
            themed ? "site-display text-3xl" : "text-2xl font-semibold tracking-tight",
          )}
        >
          Kişisel verilerin işlenmesine ilişkin aydınlatma metni
        </h1>
        <p className="text-sm text-muted-foreground">
          Bu metin 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında
          hazırlanmıştır.
        </p>
      </div>

      <Section title="Veri sorumlusu" themed={themed}>
        {shop ? (
          <DataController shop={shop} />
        ) : (
          <p className="text-sm leading-6">{GENERAL_CONTROLLER}</p>
        )}
      </Section>

      <Section title="İşlenen veriler" themed={themed}>
        <p className="text-sm leading-6">Ad, soyad ve telefon numarası.</p>
      </Section>

      <Section title="Amaç" themed={themed}>
        <p className="text-sm leading-6">
          Randevunun oluşturulması, çakışmanın önlenmesi ve randevunuzun size
          hatırlatılması.
        </p>
      </Section>

      <Section title="Aktarım" themed={themed}>
        <p className="text-sm leading-6">
          Dükkân, randevunuzu hatırlatmak için size WhatsApp üzerinden mesaj
          gönderebilir. Bu durumda adınız, telefon numaranız ve randevu bilgileriniz
          mesajın iletilmesi için WhatsApp hizmetinin sağlayıcısı Meta ile paylaşılır;
          bu veriler yurt dışında işlenebilir. Mesaj dükkânın kendi WhatsApp
          hesabından da gidebilir; bu durumda mesaj metni, randevunuz silinene kadar
          sistemde saklanır.
        </p>
      </Section>

      <Section title="Saklama süresi" themed={themed}>
        <p className="text-sm leading-6">
          {shop && shop.retention_days !== undefined
            ? retentionSentence(parseRetentionDays(shop.retention_days))
            : GENERAL_RETENTION}
        </p>
      </Section>

      <Section title="Haklarınız" themed={themed}>
        <p className="text-sm leading-6">
          KVKK madde 11 kapsamındaki haklarınız saklıdır. Verilerinizin işlenip
          işlenmediğini öğrenme, düzeltilmesini veya silinmesini isteme ve
          işlenmesine itiraz etme dahil bu haklar için dükkânınıza
          başvurabilirsiniz.
        </p>
      </Section>

      {/* Bir dükkândan gelindiyse o dükkânın sitesine, yoksa ana sayfaya döner. */}
      {shop ? (
        <Link href={homeHref ?? "/"} className={linkClass}>
          ← {shop.name}
        </Link>
      ) : (
        <Link href="/" className={linkClass}>
          Ana sayfa
        </Link>
      )}
    </main>
  );
}

function DataController({ shop }: { shop: KvkkShop }) {
  const address = shop.address?.trim();
  const phone = shop.phone?.trim();
  const tel = phone ? toTelHref(phone) : null;

  return (
    <>
      <p className="text-sm leading-6">
        Randevu kaydı için toplanan kişisel verilerinizin veri sorumlusu, randevu
        aldığınız dükkândır. MakaSs bu verileri dükkân adına randevu kaydını tutmak
        için işler.
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm leading-6">
        <dt className="text-muted-foreground">Dükkân</dt>
        <dd className="font-semibold">{shop.name}</dd>
        {address ? (
          <>
            <dt className="text-muted-foreground">Adres</dt>
            <dd>{address}</dd>
          </>
        ) : null}
        {phone ? (
          <>
            <dt className="text-muted-foreground">Telefon</dt>
            <dd>
              {tel ? (
                <a href={tel} className="underline underline-offset-4">
                  {formatTrMobile(phone)}
                </a>
              ) : (
                phone
              )}
            </dd>
          </>
        ) : null}
      </dl>
    </>
  );
}
