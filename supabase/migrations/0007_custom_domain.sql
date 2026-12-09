-- Dükkânlara özel alan adı (ör. haltinmakas.com). Küçük harf ve "www." olmadan saklanır;
-- www. ile gelen istek proxy.ts tarafından www.'suz adrese yönlendirilir.

alter table public.shops
  add column if not exists custom_domain text unique;

alter table public.shops
  drop constraint if exists shops_custom_domain_format;

alter table public.shops
  add constraint shops_custom_domain_format check (
    custom_domain is null
    or (
      custom_domain = lower(custom_domain)
      and custom_domain !~ '^www\.'
      and custom_domain ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$'
    )
  );
