-- Dükkân tanıtım sitesi: tema, metin, galeri ve hizmet açıklaması.

alter table public.services
  add column description text,
  add column image_url text;

create table public.shop_sites (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  theme jsonb not null default '{}'::jsonb,
  content jsonb not null default '{}'::jsonb,
  show_prices boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind text not null,
  url text not null,
  caption text,
  sort_order integer not null default 0,
  constraint gallery_items_kind check (kind in ('image', 'instagram', 'youtube')),
  constraint gallery_items_url_not_blank check (char_length(btrim(url)) > 0)
);

create index gallery_items_shop_sort_idx
  on public.gallery_items (shop_id, sort_order);

alter table public.shop_sites enable row level security;
alter table public.gallery_items enable row level security;

create policy shop_sites_public_read
  on public.shop_sites
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.shops
      where shops.id = shop_sites.shop_id
        and shops.is_active = true
    )
  );

create policy shop_sites_owner_all
  on public.shop_sites
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy gallery_items_public_read
  on public.gallery_items
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.shops
      where shops.id = gallery_items.shop_id
        and shops.is_active = true
    )
  );

create policy gallery_items_owner_all
  on public.gallery_items
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

revoke all on table public.shop_sites from anon;
revoke all on table public.gallery_items from anon;

grant select on table public.shop_sites, public.gallery_items to anon;

grant select, insert, update, delete on table public.shop_sites, public.gallery_items
to authenticated;

grant all on table public.shop_sites, public.gallery_items to service_role;
