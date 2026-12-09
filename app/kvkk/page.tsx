// TASLAK — hukuki kontrol gerekir. Bu not sayfada gösterilmez.

import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense } from "react";

import { formatTrMobile, toTelHref } from "@/lib/phone";
import { parseRetentionDays, retentionSentence } from "@/lib/retention";
import { createClient } from "@/lib/supabase/server";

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
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  /** undefined: sütun henüz yok (0006 çalışmadı); null: otomatik silme kapalı. */
  retention_days?: number | null;
};

/** ?dukkan=slug ile gelinen aktif dükkân. Sayfadaki bütün dükkâna özel parçalar bu tek sorguyu paylaşır. */
const loadShop = cache(async (slug: string): Promise<KvkkShop | null> => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;

  const supabase = await createClient();
  const query = (columns: string) =>
    supabase.from("shops").select(columns).eq("slug", slug).eq("is_active", true).maybeSingle();

  const full = await query("slug, name, address, phone, retention_days");
  if (!full.error) return full.data as KvkkShop | null;
  // retention_days sütunu henüz yoksa dükkân bilgileri ve dönüş linki yine çalışsın.
  const basic = await query("slug, name, address, phone");
  return basic.error ? null : (basic.data as KvkkShop | null);
});

async function shopFrom(searchParams: KvkkSearchParams) {
  const { dukkan } = await searchParams;
  const slug = typeof dukkan === "string" ? dukkan.trim().toLowerCase() : "";
  return loadShop(slug);
}

async function DataController({ searchParams }: { searchParams: KvkkSearchParams }) {
  const shop = await shopFrom(searchParams);
  if (!shop) return <p className="text-sm leading-6">{GENERAL_CONTROLLER}</p>;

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

async function RetentionText({ searchParams }: { searchParams: KvkkSearchParams }) {
  const shop = await shopFrom(searchParams);
  if (!shop || shop.retention_days === undefined) return <>{GENERAL_RETENTION}</>;
  return <>{retentionSentence(parseRetentionDays(shop.retention_days))}</>;
}

const linkClass = "text-sm underline underline-offset-4";

function HomeLink() {
  return (
    <Link href="/" className={linkClass}>
      Ana sayfa
    </Link>
  );
}

/** Bir dükkândan gelindiyse o dükkânın sitesine, yoksa ana sayfaya döner. */
async function BackLink({ searchParams }: { searchParams: KvkkSearchParams }) {
  const shop = await shopFrom(searchParams);
  if (!shop) return <HomeLink />;
  return (
    <Link href={`/${shop.slug}`} className={linkClass}>
      ← {shop.name}
    </Link>
  );
}

export default function KvkkPage({ searchParams }: { searchParams: KvkkSearchParams }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Kişisel verilerin işlenmesine ilişkin aydınlatma metni
        </h1>
        <p className="text-sm text-muted-foreground">
          Bu metin 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında
          hazırlanmıştır.
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Veri sorumlusu</h2>
        <Suspense fallback={<p className="text-sm leading-6">{GENERAL_CONTROLLER}</p>}>
          <DataController searchParams={searchParams} />
        </Suspense>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">İşlenen veriler</h2>
        <p className="text-sm leading-6">Ad, soyad ve telefon numarası.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Amaç</h2>
        <p className="text-sm leading-6">
          Randevunun oluşturulması, çakışmanın önlenmesi ve randevu
          hatırlatması.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Saklama süresi</h2>
        <p className="text-sm leading-6">
          <Suspense fallback={GENERAL_RETENTION}>
            <RetentionText searchParams={searchParams} />
          </Suspense>
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Haklarınız</h2>
        <p className="text-sm leading-6">
          KVKK madde 11 kapsamındaki haklarınız saklıdır. Verilerinizin işlenip
          işlenmediğini öğrenme, düzeltilmesini veya silinmesini isteme ve
          işlenmesine itiraz etme dahil bu haklar için dükkânınıza
          başvurabilirsiniz.
        </p>
      </section>

      <Suspense fallback={<HomeLink />}>
        <BackLink searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
