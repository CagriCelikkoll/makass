-- slug = altinmakas: logo ve ikonlar (content.brand). Diğer alanlar değişmez; tekrar çalıştırılabilir.

update public.shop_sites as site
set
  content = jsonb_set(
    site.content,
    '{brand}',
    jsonb_build_object(
      'logoUrl', '/shops/altinmakas/logo-gold.webp',
      'markUrl', '/shops/altinmakas/logo-isaret-gold.webp',
      'iconUrl', '/shops/altinmakas/ikon-48.png',
      'appleIconUrl', '/shops/altinmakas/ikon-180.png'
    )
  ),
  updated_at = now()
from public.shops
where shops.id = site.shop_id
  and shops.slug = 'altinmakas';
