-- slug = altinmakas: koyu-altın tema ve about.highlight. Diğer içerik değişmez.

update public.shop_sites as site
set
  theme = jsonb_build_object(
    'bg', '#0A0F18',
    'surface', '#111A2B',
    'border', '#1E2A40',
    'text', '#EEE6D8',
    'muted', '#9AA3B2',
    'brand', '#C6A15B',
    'brandForeground', '#0A0F18',
    'brandSoft', '#E3C98F'
  ),
  content = jsonb_set(
    site.content,
    '{about,highlight}',
    to_jsonb('Değişmeyen tek şey emeğimiz, hijyen çizgimiz ve misafirimize duyduğumuz saygıdır.'::text)
  ),
  updated_at = now()
from public.shops
where shops.id = site.shop_id
  and shops.slug = 'altinmakas';
