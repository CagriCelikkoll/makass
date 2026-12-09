// TASLAK — hukuki kontrol gerekir

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { parseRetentionDays, retentionSentence } from "@/lib/retention";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Aydınlatma Metni | MakaSs",
  description: "Randevu sırasında işlenen kişisel verilere ilişkin taslak aydınlatma metni.",
};

/** Dükkân bilinmiyorsa (link ?dukkan= taşımıyorsa) genel cümle. */
const GENERAL_RETENTION =
  "Randevu bilgileri, randevu aldığınız dükkânın seçtiği süre (1, 7, 30 veya 90 gün) dolunca kalıcı olarak silinir; dükkân geçmiş randevuları daha önce elle de silebilir.";

async function RetentionText({
  searchParams,
}: {
  searchParams: Promise<{ dukkan?: string | string[] }>;
}) {
  const { dukkan } = await searchParams;
  const slug = typeof dukkan === "string" ? dukkan.trim().toLowerCase() : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return <>{GENERAL_RETENTION}</>;

  const supabase = await createClient();
  const { data: shop } = await supabase
    .from("shops")
    .select("name, retention_days")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (!shop) return <>{GENERAL_RETENTION}</>;
  return (
    <>
      {shop.name}: {retentionSentence(parseRetentionDays(shop.retention_days))}
    </>
  );
}

export default function KvkkPage({
  searchParams,
}: {
  searchParams: Promise<{ dukkan?: string | string[] }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8">
      <p className="text-sm font-medium text-muted-foreground">
        TASLAK — hukuki kontrol gerekir
      </p>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Kişisel verilerin işlenmesine ilişkin aydınlatma metni
        </h1>
        <p className="text-sm text-muted-foreground">
          Bu metin 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında
          hazırlanmış bir taslaktır.
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Veri sorumlusu</h2>
        <p className="text-sm leading-6">
          Randevu aldığınız berber, kendi dükkânı için toplanan kişisel
          verilerin veri sorumlusudur. MakaSs bu verileri berber adına randevu
          kaydını tutmak için işler.
        </p>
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

      <Link href="/" className="text-sm underline underline-offset-4">
        Ana sayfa
      </Link>
    </main>
  );
}
