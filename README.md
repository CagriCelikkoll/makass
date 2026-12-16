# Makass

Berberler için çok dükkânlı online randevu sistemi. Müşteri `/{slug}` üzerinden randevu alır; berber `/panel` üzerinden dükkânını yönetir.

## Gereksinimler

- Node.js 20+
- npm
- Bir Supabase projesi

## Kurulum

1. Bağımlılıklar:

```bash
npm install
```

2. Ortam değişkenleri. `.env.local.example` dosyasını `.env.local` olarak kopyala ve Supabase proje ayarlarındaki değerleri yaz:

```bash
copy .env.local.example .env.local
```

| Değişken | Nereden |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role key |

`SUPABASE_SERVICE_ROLE_KEY` satır güvenliğini aşar. Yalnızca sunucu tarafında durur; tarayıcıya veya `NEXT_PUBLIC_` önekine koyma.

3. Şemayı kur. Supabase Dashboard → SQL Editor → New query. `supabase/migrations/` klasöründeki dosyaları ad sırasıyla (`0001_init.sql`, `0002_…`, …) tek tek yapıştırıp çalıştır.

4. Berber kullanıcısı. Authentication → Users → Add user. E-posta ve şifre ile bir kullanıcı oluştur, kullanıcının UUID'sini kopyala.

5. Demo verisi. `supabase/seed.sql` içindeki `owner_id` değerini bu UUID ile değiştir. Dosyada şu not var: "Supabase'de oluşturduğun kullanıcının id'sini buraya yaz". Sonra dosyayı SQL Editor'de çalıştır.

Demo dükkânın adresi `demo-berber` olur. Saç (30 dk), Sakal (20 dk) ve Saç+Sakal (45 dk) hizmetleri; Pazartesi–Cumartesi 09:00–20:00, 13:00–14:00 mola; Pazar kapalı.

6. Geliştirme sunucusu:

```bash
npm run dev
```

Ana sayfa [http://localhost:3000](http://localhost:3000) adresinde açılır.

## Çakışma kontrolü

Aynı dükkânda örtüşen iki randevu veritabanında reddedilir. `appointments` tablosundaki `appointments_no_overlap` kısıtı, iptal edilmemiş randevular için `[starts_at, ends_at)` aralıklarının çakışmasını engeller.

SQL Editor'de (postgres rolü RLS'i aşar) denemek için önce dükkân kimliğini al:

```sql
select id from public.shops where slug = 'demo-berber';
```

Ardından iki örtüşen satır ekle. İkincisi `23P01` (exclusion_violation) ile düşer:

```sql
insert into public.appointments (
  shop_id, first_name, last_name, phone, starts_at, ends_at, source
) values
  (
    'SHOP_ID',
    'Ali',
    'Yılmaz',
    '+905551110001',
    '2026-12-10 10:00:00+03',
    '2026-12-10 10:30:00+03',
    'manual'
  ),
  (
    'SHOP_ID',
    'Veli',
    'Demir',
    '+905551110002',
    '2026-12-10 10:15:00+03',
    '2026-12-10 10:45:00+03',
    'manual'
  );
```

İptal edilmiş bir randevu (`status = 'cancelled'`) aynı saati boşaltır. Müşteri kaydı `book_appointment` fonksiyonundan gelir; anonim rol tabloyu doğrudan okuyamaz.

## Geçmiş randevuların silinmesi

KVKK gereği müşteri bilgileri gereğinden uzun tutulmaz. Her dükkânın `retention_days` değeri (panel → Ayarlar → Geçmiş randevular) bitmiş randevunun kaç gün sonra kalıcı silineceğini belirler: 1, 7, 30 (varsayılan) veya 90 gün; boşsa otomatik silme kapalıdır. Silmeyi `delete_expired_appointments()` yapar; her gece 03:00'te (Europe/Istanbul) pg_cron ile çalışır.

`0006_retention.sql` pg_cron'u açmayı dener. Açamazsa hata vermez, yalnızca uyarı yazar ve zamanlama yapılmaz. Supabase'de pg_cron'u açmak için:

1. Dashboard → Database → Extensions → `pg_cron` → Enable (ya da SQL Editor'de `create extension if not exists pg_cron;`).
2. SQL Editor'de zamanlamayı kur. pg_cron saatleri UTC yorumlar; 00:00 UTC = 03:00 İstanbul:

```sql
select cron.schedule(
  'delete-expired-appointments',
  '0 0 * * *',
  'select public.delete_expired_appointments()'
);
```

3. Kontrol: `select jobname, schedule, active from cron.job;` Son çalışmalar: `select * from cron.job_run_details order by start_time desc limit 5;`

Elle denemek için `select * from public.delete_expired_appointments();` silinen randevu ve kapatma sayısını döner.

## Özel alan adı

Bir dükkân kendi alan adıyla açılabilir (ör. `haltinmakas.com` → `altinmakas`). Alan adı `shops.custom_domain` sütunundadır: küçük harf, `www.` olmadan (`0007_custom_domain.sql`). Örnek: `supabase/update_altinmakas_domain.sql`.

- `proxy.ts` host'u (www. atılarak) dükkânlarla eşler; eşleme 5 dakika önbellekte tutulur. `/` → `/{slug}`, `/randevu` → `/{slug}/randevu`, `/kvkk` → `/kvkk?dukkan={slug}` olarak adres çubuğu değişmeden açılır.
- `www.` ile gelen istek 308 ile `www.`'suz adrese gider. `/panel` ve `/giris` ana adrese (`NEXT_PUBLIC_MAIN_URL`) yönlendirilir. Başka dükkânın sayfası bu domainde 404 döner.
- Ana adres `NEXT_PUBLIC_MAIN_URL` ortam değişkenidir (ör. `https://makass-liard.vercel.app`); yoksa isteğin adresi kullanılır. Değişken derlemede gömülür: Vercel'de değiştirince yeniden deploy edin.
- Vercel'de alan adı projeye eklenmeli (Settings → Domains: `haltinmakas.com` ve `www.haltinmakas.com`) ve DNS kayıtları Vercel'in gösterdiği gibi girilmelidir.

## WhatsApp hatırlatma

Owner, panel → Ayarlar → WhatsApp ayarları sayfasından modu seçer: kapalı (varsayılan), sadece elle, otomatik. Önce `0008_whatsapp.sql`, sonra `0009_whatsapp_minutes.sql` SQL Editor'de çalıştırılmalıdır.

**Elle:** Gelecekteki onaylı randevularda "WhatsApp'tan hatırlat" butonu çıkar. Dükkânın kendi WhatsApp'ını hazır mesajla açar ve kaydı tutar. Ek kurulum gerekmez.

**Hatırlatma zamanı:** 30 dakika, 1 saat, 2 saat, 1 gün ya da özel (30 dakika – 3 gün). Gönderim saatlerinin dışına düşen otomatik mesaj aralık açılınca gider; randevuya 15 dakikadan az kaldıysa gitmez, elle hatırlatılır.

**Bugünün WhatsApp listesi** (`/panel/whatsapp`, owner ve staff): günün randevuları, hatırlatma zamanı ve durumu (bekliyor, gönderildi, hata, elle hatırlatıldı, gönderilmeyecek). Liste ayrı saklanmaz, randevulardan hesaplanır; 30 saniyede bir yenilenir ve gece yarısı yeni güne geçer. WhatsApp kapalıyken menüde görünmez.

**Otomatik:** WhatsApp Business Cloud API kullanır. Bütün dükkânların mesajları ortam değişkenlerindeki tek numaradan gider; şablonda dükkân adını kullanın.

1. Meta'da bir WhatsApp Business hesabı, gönderen numara ve ödeme yöntemi tanımlayın. `whatsapp_business_messaging` izinli kalıcı bir sistem kullanıcısı anahtarı oluşturun.
2. WhatsApp Manager'da "utility" kategorisinde bir şablon oluşturup onaylatın. Yalnızca gövde değişkenleri desteklenir. Örnek: `Merhaba {{1}}, {{2}} randevunuzu hatırlatırız: {{3}}, saat {{4}}.`
3. Vercel'de ortam değişkenlerini ekleyip yeniden deploy edin. Biri eksikse otomatik mod seçilemez:

| Değişken | Değer |
| --- | --- |
| `WHATSAPP_ACCESS_TOKEN` | Sistem kullanıcısı anahtarı |
| `WHATSAPP_PHONE_NUMBER_ID` | Gönderen numaranın kimliği (telefon numarası değil) |
| `CRON_SECRET` | En az 16 karakterlik rastgele harf ve rakam; Vercel Cron bunu kendisi gönderir |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key |

4. Panelde otomatik modu seçin; şablon adını, dilini ve değişken eşlemesini girin.

**Zamanlama:** `vercel.json` işi her gün 09:00 UTC'de (12:00 İstanbul) çalıştırır. Vercel Hobby günde birden fazla çalışmaya izin vermez (daha sık ifade deploy'u düşürür) ve işi o saat içinde herhangi bir dakikada başlatır. Pro planda `schedule` değerini `*/10 * * * *` yapın; panel 1 günden kısa hatırlatma zamanlarını kendiliğinden açar. Günlük çalışmada iki çalışma arası 25 saate varabildiği için mesajlar ayardaki zamandan en fazla 75 dakika erken gidebilir; böylece arada randevu kaçmaz.

Bir çalışma en fazla 4 dakika sürer ve mesajlar arasında 1–3 saniye bekler; yani günlük çalışmada bütün dükkânlar için toplam 80–100 mesaj gidebilir. Daha fazlası için Pro zamanlaması gerekir.

"Gönderildi" kaydı, Meta'nın mesajı kabul ettiği anlamına gelir; teslim bilgisi (webhook) izlenmez.

Elle denemek için: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/whatsapp`. Bu istek **gerçek mesaj gönderir**.

## Komutlar

```bash
npm run dev
npm run build
npm run lint
npm test
```

Veritabanı testleri yerel PostgreSQL ister; geçici bir küme açıp kapatır:

```bash
PG_BIN="/c/Program Files/PostgreSQL/18/bin" bash scripts/test-db.sh
```
