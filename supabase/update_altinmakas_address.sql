-- slug = altinmakas: yalnızca adres alanları (posta koduyla). Tekrar çalıştırılabilir.

begin;

update public.shop_sites as site
set
  content = jsonb_set(
    site.content,
    '{contact,address}',
    to_jsonb('Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1, 16240 Osmangazi/Bursa'::text)
  ),
  updated_at = now()
from public.shops
where shops.id = site.shop_id
  and shops.slug = 'altinmakas';

update public.shops
set address = 'Bahar Mahallesi, 5. Hürriyet Sokak No: 9/1, 16240 Osmangazi/Bursa'
where slug = 'altinmakas';

commit;
