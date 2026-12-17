<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Makass

Berberler için çok dükkânlı online randevu sistemi. Sonraki adımlarda bu dosya ürün ve teknik referanstır.

## Ürün

- Her berberin kendi sayfası vardır: `/{slug}` (ör. `/ahmet-berber`). Müşteri giriş yapmadan hizmet ve gün seçer, boş saatleri görür, ad, soyad ve telefon girerek randevu alır.
- Berber ve çalışanları `/panel` üzerinden giriş yapar (Supabase Auth, e-posta + şifre). Birden çok dükkânı olan kullanıcı dükkân seçiciyle geçiş yapar; ayarları yalnızca `owner` rolü değiştirir. Randevuları görür, iptal eder, telefonla arayan müşteri için elle randevu ekler. Çalışma saatlerini, molaları, kapalı günleri ve hizmetleri yönetir; belirli saatleri kapatabilir.
- Panelde bir dükkânı birden çok kullanıcı yönetebilir, ama randevu takvimi dükkân başına tektir: müşteri online randevuda personel seçmez; personel seçimi ileride eklenecek.
- Saat dilimi: `Europe/Istanbul`. Arayüz dili Türkçe. Tasarım mobil önceliklidir.
- Müşteri rezervasyonu `book_appointment` ile yapılır. Dolu aralıklar `get_busy_ranges` ile okunur. Bu fonksiyon isim ve telefon dönmez.

## Teknoloji

- Next.js 16 (App Router, TypeScript). `src/` dizini yok.
- Tailwind CSS v4 ve shadcn/ui.
- Supabase (Postgres + Auth). `@supabase/supabase-js` ve `@supabase/ssr`.
- Tarih: `date-fns` ve `date-fns-tz`.
- Doğrulama: `zod`.
- Paket yöneticisi: npm.

## Klasör yapısı

```
app/                  App Router sayfaları
components/ui/        shadcn/ui bileşenleri
lib/supabase/         tarayıcı istemcisi, sunucu istemcisi, oturum yenileme
lib/whatsapp/         hatırlatma mesajı, sağlayıcı arayüzü, Cloud API, cron işi
worker/               Baileys servisi (ayrı package.json, Railway/Render'da çalışır)
lib/types.ts          tablo ve fonksiyon tipleri
lib/utils.ts          shadcn cn yardımcısı
proxy.ts              Next.js 16 istek sınırı (eski adı middleware)
supabase/migrations/  SQL şeması
supabase/seed.sql     demo dükkân
supabase/add_member_template.sql  dükkâna e-postayla üye (owner/staff) ekleme
```

Next.js 16, `middleware.ts` dosyasını `proxy.ts` olarak yeniden adlandırdı. Oturum yenileme ve `/panel` koruması `proxy.ts` içindedir. Giriş yapmamış istek `/giris` adresine gider.

## Kurallar

- Arayüz metinleri Türkçe. Kullanıcıya görünen tarih ve saatler `Europe/Istanbul`.
- Aynı dükkânda örtüşen iki aktif randevu veritabanında imkânsızdır. Kısıt: `appointments_no_overlap` (`btree_gist`, yarı açık `tstzrange`). İptal edilmiş randevu saati boşa çıkarır.
- Anonim rol `appointments` ve `time_off` tablolarını doğrudan okuyamaz ve yazamaz. Müşteri adı ve telefonu anonim istemciye dönmez. Dolu saatler yalnızca `get_busy_ranges` ile, isimsiz aralık olarak okunur.
- Yetki `shop_members` üyeliğinden gelir (birincil anahtar `(shop_id, user_id)`). Bir dükkânın birden çok kullanıcısı, bir kullanıcının birden çok dükkânı olabilir. `shops.owner_id` yalnızca geriye uyumluluk için durur; yetki kontrolünde (RLS, server action, sorgu) kullanılmaz.
- Roller: `owner` dükkânın her şeyini yönetir. `staff` yalnızca randevuları (`appointments`) ve kapatmaları (`time_off`) okur ve yazar; `shops`, `services`, `working_hours`, `shop_sites`, `gallery_items` tablolarını okur ama yazamaz.
- RLS yardımcıları: `is_shop_member(shop_id)` ve `is_shop_owner(shop_id)` (security definer, sabit `search_path`). Herkese açık okuma politikaları (`*_public_read`), `get_busy_ranges` ve `book_appointment` anonim için değişmeden çalışır.
- `shop_members`: kullanıcı kendi üyeliklerini, owner dükkânının bütün üyelerini okur. Üye ekleme ve çıkarma panelden değil, SQL ile yapılır (`supabase/add_member_template.sql`). Dükkân da SQL ile oluşturulur; `shops` insert tetikleyicisi `owner_id` kullanıcısını `owner` üye yapar.
- Panelde seçili dükkân `panel_shop` çerezindedir; sunucu bu değeri her istekte kullanıcının üyelikleriyle doğrular (`requirePanelShop`). Ayar action'ları `requireShopOwner` ile owner ister, `/panel/ayarlar` staff'ı `/panel`'e yönlendirir. Staff menüde Ayarlar yerine Hesap (`/panel/hesap`, şifre değiştirme) görür.
- `SUPABASE_SERVICE_ROLE_KEY` yalnızca sunucuda kullanılır. `NEXT_PUBLIC_` yapılmaz, tarayıcı istemcisine verilmez, repoya yazılmaz.
- Haftanın günü `working_hours.weekday` alanında 0 = Pazartesi … 6 = Pazar.
- Saklama (KVKK): `shops.retention_days` 1, 7, 30 (varsayılan) veya 90; null = otomatik silme kapalı. `delete_expired_appointments()` (yalnızca pg_cron/SQL, her gece 03:00 İstanbul) süresi dolan randevu ve kapatmaları kalıcı siler. Panelde owner süreyi seçer ve "Geçmişi şimdi temizle" ile bugünden önce bitenleri siler; owner ve staff bitmiş tek randevuyu siler (gelecekteki randevu silinmez, iptal edilir). `/kvkk?dukkan=slug` süreyi dükkâna göre yazar. Veritabanı testleri: `supabase/tests/`, çalıştırma `scripts/test-db.sh`.
- Özel alan adı: `shops.custom_domain` (unique, küçük harf, `www.`'suz). `proxy.ts` host'u `lib/custom-domain.ts` ile eşler (5 dk önbellek): `/`, `/randevu`, `/kvkk` dükkâna rewrite edilir; `www.` 308; `/panel` ve `/giris` `NEXT_PUBLIC_MAIN_URL`'e gider; başka yol 404. Dükkân sitesindeki linkler yalnızca `shopPaths`/`shopLinks` (`lib/shop-urls.ts`, `lib/shop-request.ts`) ile üretilir; `/${slug}` elle yazılmaz. Canonical, Open Graph, JSON-LD ve panel paylaşım linki özel domain varsa onu kullanır.
- WhatsApp hatırlatma (`0008_whatsapp.sql`, `0009_whatsapp_minutes.sql`, `0010_whatsapp_baileys.sql`): `whatsapp_settings.mode` `off` (varsayılan) / `manual` / `auto`; satır yoksa `off`. Ayarı owner `/panel/ayarlar/whatsapp` sayfasından yazar, staff okur. Ayarlar `shops` tablosuna eklenmez (anonim rol `shops` okur).
  - Elle: randevudaki "WhatsApp'tan hatırlat" serbest metni (`manual_template`, `{ad}` gibi alanlar) wa.me ile açar ve `opened` kaydı ekler; gönderildiği bilinemez.
  - Otomatik gönderimin yolu `whatsapp_settings.provider`: `baileys` (varsayılan, dükkânın kendi numarası) / `cloud`. İkisi de `WhatsAppProvider` arayüzünü (`lib/whatsapp/provider.ts`) uygular.
  - Baileys: `worker/` sürekli çalışır ve veritabanına yalnızca 0010'daki fonksiyonlarla erişir (`worker/src/db.ts`). Her numara 60 saniyelik kilitle (`whatsapp_connections.lease_*`) tek kopyaya aittir. Akış: 45–180 sn bekle → `claim_whatsapp_reminder(0, shop, worker)` → `confirm_whatsapp_reminder` (iptal kontrolü) → gönder → sunucu onayını bekle → `finish_whatsapp_reminder`. Elle metni (`manual_template`) kullanır, günlük üst sınır 50. Otomatik mod numara bağlıyken seçilebilir.
  - QR `whatsapp_pairing` tablosundadır, yalnızca owner okur. Oturum anahtarları `whatsapp_session_keys` tablosunda `WHATSAPP_SESSION_KEY` ile şifrelidir; panel okuyamaz. Baileys sürümü sabittir; loguna telefon düşebildiği için varsayılan kapalıdır.
  - Cloud API: Vercel Cron → `/api/cron/whatsapp` (`CRON_SECRET`) → `claim_whatsapp_reminder()` → `lib/whatsapp/cloud-api.ts` → `finish_whatsapp_reminder()`. Yalnızca Meta onaylı şablon adı ve değişken eşlemesi gönderilir, serbest metin gönderilmez. Ortam değişkenleri eksikse (`lib/whatsapp/config.ts`) Cloud API ile otomatik mod seçilemez.
  - Limit, saat aralığı, yeniden deneme ve çift mesaj kuralları veritabanı fonksiyonlarındadır. Yanıtı alınamayan gönderim (`unknown`) yeniden denenmez. Arıza `whatsapp_failures` tablosuna yazılır, panel elle hatırlatmaya yönlendirir.
  - Hatırlatma zamanı `remind_before_minutes` (30–4320). Saat aralığı dışına düşerse aralık açılınca gönderilir; randevuya 15 dakikadan az kaldıysa gönderilmez. Aynı kural `claim_whatsapp_reminder` (SQL) ve `plannedSendAt` (`lib/whatsapp/schedule.ts`) içindedir, birlikte değiştirilir.
  - Günün listesi `/panel/whatsapp` (owner ve staff; mod `off` ise menüde yok). Ayrı tablo yoktur; durum `lib/whatsapp/reminder-state.ts` ile randevu ve `whatsapp_messages` kayıtlarından hesaplanır.
  - `whatsapp_messages` telefon içerir ve randevuyla birlikte silinir; `whatsapp_daily_usage` kişisel veri içermez.
- Online rezervasyon hata kodları (`P0001` mesajı): `SHOP_NOT_FOUND`, `SHOP_INACTIVE`, `SERVICE_INVALID`, `INVALID_NAME`, `INVALID_PHONE`, `INVALID_TIME`, `TOO_LATE`, `OUT_OF_WINDOW`, `OUTSIDE_HOURS`, `DUPLICATE_PHONE`, `SLOT_TAKEN`. `TOO_LATE`, başlangıcın `now() + min_notice_minutes` öncesinde olmasıdır. `OUT_OF_WINDOW`, dükkân saat diliminde bugünden itibaren `booking_window_days` takvim gününün dışıdır.

