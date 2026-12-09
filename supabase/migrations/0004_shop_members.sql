-- Çok kullanıcılı dükkân: yetki shops.owner_id yerine shop_members üyeliğinden gelir.
-- owner: dükkânın her şeyini yönetir. staff: randevu ve kapatma (time_off) yönetir, ayarları yalnızca okur.
-- shops.owner_id geriye uyumluluk için durur; yetki kontrolünde kullanılmaz.
-- Üye ekleme/çıkarma şimdilik yalnızca SQL ile yapılır (supabase/add_member_template.sql).

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Tablo
-- ---------------------------------------------------------------------------

create table public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id),
  constraint shop_members_role check (role in ('owner', 'staff'))
);

create index shop_members_user_id_idx on public.shop_members (user_id);

-- Mevcut dükkân sahipleri owner olarak üye olur.
insert into public.shop_members (shop_id, user_id, role)
select id, owner_id, 'owner'
from public.shops
on conflict (shop_id, user_id) do update set role = 'owner';

-- SQL ile yeni dükkân eklendiğinde owner_id kullanıcısı owner üye olarak eklenir
-- (seed dosyaları değişmeden çalışsın diye). Yetki kararı yine üyelikten verilir.
create or replace function public.add_shop_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.shop_members (shop_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (shop_id, user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.add_shop_owner_member() from public;

create trigger shops_add_owner_member
  after insert on public.shops
  for each row
  execute function public.add_shop_owner_member();

-- ---------------------------------------------------------------------------
-- Yardımcı fonksiyonlar (RLS içinden çağrılır; shop_members RLS'ine takılmaz)
-- ---------------------------------------------------------------------------

create or replace function public.is_shop_member(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shop_members
    where shop_id = p_shop_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shop_members
    where shop_id = p_shop_id
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

revoke all on function public.is_shop_member(uuid) from public;
revoke all on function public.is_shop_owner(uuid) from public;
grant execute on function public.is_shop_member(uuid) to authenticated;
grant execute on function public.is_shop_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: owner_id'ye bakan politikalar üyeliğe göre yeniden yazılır.
-- Herkese açık okuma politikaları (*_public_read) ve anon fonksiyonları değişmez.
-- ---------------------------------------------------------------------------

drop policy shops_owner_all on public.shops;
drop policy services_owner_all on public.services;
drop policy working_hours_owner_all on public.working_hours;
drop policy time_off_owner_all on public.time_off;
drop policy appointments_owner_all on public.appointments;
drop policy shop_sites_owner_all on public.shop_sites;
drop policy gallery_items_owner_all on public.gallery_items;

-- shops: üye okur (pasif dükkân dahil), owner günceller ve siler.
-- Dükkân oluşturma panelden değil, SQL ile yapılır; bu yüzden insert politikası yok.
create policy shops_member_read
  on public.shops
  for select
  to authenticated
  using (public.is_shop_member(id));

create policy shops_owner_update
  on public.shops
  for update
  to authenticated
  using (public.is_shop_owner(id))
  with check (public.is_shop_owner(id));

create policy shops_owner_delete
  on public.shops
  for delete
  to authenticated
  using (public.is_shop_owner(id));

-- services, working_hours, shop_sites, gallery_items: üye okur, owner yazar.
create policy services_member_read
  on public.services
  for select
  to authenticated
  using (public.is_shop_member(shop_id));

create policy services_owner_write
  on public.services
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy working_hours_member_read
  on public.working_hours
  for select
  to authenticated
  using (public.is_shop_member(shop_id));

create policy working_hours_owner_write
  on public.working_hours
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy shop_sites_member_read
  on public.shop_sites
  for select
  to authenticated
  using (public.is_shop_member(shop_id));

create policy shop_sites_owner_write
  on public.shop_sites
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy gallery_items_member_read
  on public.gallery_items
  for select
  to authenticated
  using (public.is_shop_member(shop_id));

create policy gallery_items_owner_write
  on public.gallery_items
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

-- appointments, time_off: owner ve staff okur ve yazar.
create policy appointments_member_all
  on public.appointments
  for all
  to authenticated
  using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

create policy time_off_member_all
  on public.time_off
  for all
  to authenticated
  using (public.is_shop_member(shop_id))
  with check (public.is_shop_member(shop_id));

-- shop_members: kullanıcı kendi üyeliklerini, owner dükkânının bütün üyelerini okur.
-- Yazma politikası yok: ekleme/silme yalnızca SQL ile (service_role veya SQL Editor).
alter table public.shop_members enable row level security;

create policy shop_members_read
  on public.shop_members
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_shop_owner(shop_id));

revoke all on table public.shop_members from anon, authenticated;
grant select on table public.shop_members to authenticated;
grant all on table public.shop_members to service_role;
