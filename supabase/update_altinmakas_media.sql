-- slug = altinmakas: hero görselleri, adres, harita ve galeri.
-- Tekrar çalıştırılabilir; galeride çift kayıt oluşmaz.

begin;

update public.shop_sites as site
set
  content = jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          site.content,
          '{hero,imageUrl}',
          to_jsonb('/shops/altinmakas/hero-masaustu.webp'::text)
        ),
        '{hero,imageUrlMobile}',
        to_jsonb('/shops/altinmakas/hero-mobil.webp'::text)
      ),
      '{contact,address}',
      to_jsonb('Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1, 16240 Osmangazi/Bursa'::text)
    ),
    '{contact,mapsUrl}',
    to_jsonb('https://www.google.com/maps/place//data=!4m2!3m1!1s0x14ca3f60305b038d:0x6ab0d09af969c767'::text)
  ),
  updated_at = now()
from public.shops
where shops.id = site.shop_id
  and shops.slug = 'altinmakas';

update public.shops
set address = 'Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1, 16240 Osmangazi/Bursa'
where slug = 'altinmakas';

insert into public.gallery_items (shop_id, kind, url, sort_order)
select shops.id, 'image', photo.url, photo.sort_order
from public.shops
cross join (
  values
    ('/shops/altinmakas/dukkan-1.webp', 1),
    ('/shops/altinmakas/dukkan-2.webp', 2),
    ('/shops/altinmakas/dukkan-3.webp', 3)
) as photo(url, sort_order)
where shops.slug = 'altinmakas'
  and not exists (
    select 1
    from public.gallery_items as existing
    where existing.shop_id = shops.id
      and existing.url = photo.url
  );

commit;
