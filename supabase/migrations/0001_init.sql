-- makass: çok dükkânlı berber randevu şeması
-- Supabase SQL Editor'de tek seferde çalıştırılır.
-- Haftanın günü: 0 = Pazartesi … 6 = Pazar.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.appointment_status as enum (
  'confirmed',
  'cancelled',
  'completed',
  'no_show'
);

create type public.appointment_source as enum ('online', 'manual');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  slug text not null,
  name text not null,
  phone text,
  address text,
  timezone text not null default 'Europe/Istanbul',
  slot_step_minutes integer not null default 15,
  booking_window_days integer not null default 14,
  min_notice_minutes integer not null default 60,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint shops_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint shops_slug_unique unique (slug),
  constraint shops_slot_step_positive check (slot_step_minutes > 0),
  constraint shops_booking_window_positive check (booking_window_days > 0),
  constraint shops_min_notice_nonnegative check (min_notice_minutes >= 0),
  constraint shops_name_not_blank check (char_length(btrim(name)) > 0)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null,
  duration_minutes integer not null,
  price numeric(10, 2),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  constraint services_duration_positive check (duration_minutes > 0),
  constraint services_price_nonnegative check (price is null or price >= 0),
  constraint services_name_not_blank check (char_length(btrim(name)) > 0)
);

create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  weekday smallint not null,
  is_closed boolean not null default false,
  open_time time,
  close_time time,
  break_start time,
  break_end time,
  constraint working_hours_weekday_range check (weekday between 0 and 6),
  constraint working_hours_shop_weekday_unique unique (shop_id, weekday),
  constraint working_hours_open_close check (
    (
      is_closed
      and open_time is null
      and close_time is null
    )
    or (
      not is_closed
      and open_time is not null
      and close_time is not null
      and open_time < close_time
    )
  ),
  constraint working_hours_break check (
    (break_start is null and break_end is null)
    or (
      not is_closed
      and break_start is not null
      and break_end is not null
      and open_time is not null
      and close_time is not null
      and break_start < break_end
      and break_start >= open_time
      and break_end <= close_time
    )
  )
);

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  constraint time_off_range check (ends_at > starts_at)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  first_name text not null,
  last_name text not null,
  phone text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'confirmed',
  source public.appointment_source not null,
  note text,
  created_at timestamptz not null default now(),
  constraint appointments_range check (ends_at > starts_at),
  constraint appointments_phone_e164 check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  constraint appointments_name_length check (
    char_length(btrim(first_name)) between 1 and 80
    and char_length(btrim(last_name)) between 1 and 80
  ),
  constraint appointments_no_overlap exclude using gist (
    shop_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status <> 'cancelled')
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index shops_owner_id_idx on public.shops (owner_id);

create index services_shop_id_idx on public.services (shop_id, sort_order);

create index time_off_shop_starts_at_idx on public.time_off (shop_id, starts_at);

create index time_off_shop_range_idx
  on public.time_off using gist (shop_id, tstzrange(starts_at, ends_at, '[)'));

create index appointments_shop_starts_at_idx
  on public.appointments (shop_id, starts_at);

create index appointments_shop_active_range_idx
  on public.appointments (shop_id, starts_at, ends_at)
  where status <> 'cancelled';

create index appointments_shop_phone_active_idx
  on public.appointments (shop_id, phone, starts_at)
  where status <> 'cancelled';

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.shops enable row level security;
alter table public.services enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.appointments enable row level security;

create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shops
    where id = p_shop_id
      and owner_id = auth.uid()
  );
$$;

revoke all on function public.is_shop_owner(uuid) from public;
grant execute on function public.is_shop_owner(uuid) to authenticated;

create policy shops_public_read
  on public.shops
  for select
  to anon, authenticated
  using (is_active = true);

create policy shops_owner_all
  on public.shops
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy services_public_read
  on public.services
  for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.shops
      where shops.id = services.shop_id
        and shops.is_active = true
    )
  );

create policy services_owner_all
  on public.services
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy working_hours_public_read
  on public.working_hours
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.shops
      where shops.id = working_hours.shop_id
        and shops.is_active = true
    )
  );

create policy working_hours_owner_all
  on public.working_hours
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy time_off_owner_all
  on public.time_off
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy appointments_owner_all
  on public.appointments
  for all
  to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

revoke all on table public.shops from anon;
revoke all on table public.services from anon;
revoke all on table public.working_hours from anon;
revoke all on table public.time_off from anon;
revoke all on table public.appointments from anon;

grant select on table public.shops, public.services, public.working_hours to anon;

grant select, insert, update, delete on table
  public.shops,
  public.services,
  public.working_hours,
  public.time_off,
  public.appointments
to authenticated;

grant all on table
  public.shops,
  public.services,
  public.working_hours,
  public.time_off,
  public.appointments
to service_role;

-- ---------------------------------------------------------------------------
-- Anon'un çağırabildiği fonksiyonlar
-- İsim ve telefon dönmez. Yazma yalnızca book_appointment üzerinden olur.
-- ---------------------------------------------------------------------------

create or replace function public.get_busy_ranges(
  p_slug text,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_slug is null or p_from is null or p_to is null or p_to <= p_from then
    raise exception 'INVALID_RANGE' using errcode = 'P0001';
  end if;

  if p_to > p_from + interval '62 days' then
    raise exception 'INVALID_RANGE' using errcode = 'P0001';
  end if;

  return query
  select a.starts_at, a.ends_at
  from public.appointments a
  join public.shops s on s.id = a.shop_id
  where s.slug = lower(btrim(p_slug))
    and s.is_active = true
    and a.status <> 'cancelled'
    and a.starts_at < p_to
    and a.ends_at > p_from
  union all
  select t.starts_at, t.ends_at
  from public.time_off t
  join public.shops s on s.id = t.shop_id
  where s.slug = lower(btrim(p_slug))
    and s.is_active = true
    and t.starts_at < p_to
    and t.ends_at > p_from;
end;
$$;

create or replace function public.book_appointment(
  p_slug text,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_first_name text,
  p_last_name text,
  p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.shops%rowtype;
  v_service public.services%rowtype;
  v_hours public.working_hours%rowtype;
  v_first text;
  v_last text;
  v_phone text;
  v_ends_at timestamptz;
  v_local_start timestamp;
  v_local_end timestamp;
  v_today date;
  v_weekday smallint;
  v_id uuid;
begin
  if p_starts_at is null then
    raise exception 'INVALID_TIME' using errcode = 'P0001';
  end if;

  select *
  into v_shop
  from public.shops
  where slug = lower(btrim(coalesce(p_slug, '')));

  if not found then
    raise exception 'SHOP_NOT_FOUND' using errcode = 'P0001';
  end if;

  if not v_shop.is_active then
    raise exception 'SHOP_INACTIVE' using errcode = 'P0001';
  end if;

  if p_service_id is null then
    raise exception 'SERVICE_INVALID' using errcode = 'P0001';
  end if;

  select *
  into v_service
  from public.services
  where id = p_service_id
    and shop_id = v_shop.id
    and is_active = true;

  if not found then
    raise exception 'SERVICE_INVALID' using errcode = 'P0001';
  end if;

  v_first := btrim(coalesce(p_first_name, ''));
  v_last := btrim(coalesce(p_last_name, ''));

  if char_length(v_first) < 1
    or char_length(v_first) > 80
    or char_length(v_last) < 1
    or char_length(v_last) > 80 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '\s+', '', 'g');

  if v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'INVALID_PHONE' using errcode = 'P0001';
  end if;

  v_ends_at := p_starts_at + make_interval(mins => v_service.duration_minutes);

  if p_starts_at < now() + make_interval(mins => v_shop.min_notice_minutes) then
    raise exception 'TOO_LATE' using errcode = 'P0001';
  end if;

  v_local_start := p_starts_at at time zone v_shop.timezone;
  v_local_end := v_ends_at at time zone v_shop.timezone;
  v_today := (now() at time zone v_shop.timezone)::date;

  -- Bugün dahil, booking_window_days kadar takvim günü.
  if v_local_start::date < v_today
    or v_local_start::date >= v_today + v_shop.booking_window_days then
    raise exception 'OUT_OF_WINDOW' using errcode = 'P0001';
  end if;

  if v_local_start::date <> v_local_end::date then
    raise exception 'OUTSIDE_HOURS' using errcode = 'P0001';
  end if;

  v_weekday := (extract(isodow from v_local_start)::integer - 1)::smallint;

  select *
  into v_hours
  from public.working_hours
  where shop_id = v_shop.id
    and weekday = v_weekday;

  if not found
    or v_hours.is_closed
    or v_hours.open_time is null
    or v_hours.close_time is null
    or v_local_start::time < v_hours.open_time
    or v_local_end::time > v_hours.close_time then
    raise exception 'OUTSIDE_HOURS' using errcode = 'P0001';
  end if;

  if v_hours.break_start is not null and v_hours.break_end is not null then
    if v_local_start::time < v_hours.break_end
      and v_local_end::time > v_hours.break_start then
      raise exception 'OUTSIDE_HOURS' using errcode = 'P0001';
    end if;
  end if;

  if exists (
    select 1
    from public.time_off t
    where t.shop_id = v_shop.id
      and t.starts_at < v_ends_at
      and t.ends_at > p_starts_at
  ) then
    raise exception 'OUTSIDE_HOURS' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      v_shop.id::text || ':' || v_phone || ':' || (v_local_start::date)::text,
      0
    )
  );

  if exists (
    select 1
    from public.appointments a
    where a.shop_id = v_shop.id
      and a.phone = v_phone
      and a.status <> 'cancelled'
      and (a.starts_at at time zone v_shop.timezone)::date = v_local_start::date
  ) then
    raise exception 'DUPLICATE_PHONE' using errcode = 'P0001';
  end if;

  insert into public.appointments (
    shop_id,
    service_id,
    first_name,
    last_name,
    phone,
    starts_at,
    ends_at,
    status,
    source
  )
  values (
    v_shop.id,
    v_service.id,
    v_first,
    v_last,
    v_phone,
    p_starts_at,
    v_ends_at,
    'confirmed',
    'online'
  )
  returning id into v_id;

  return v_id;
exception
  when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
end;
$$;

revoke all on function public.get_busy_ranges(text, timestamptz, timestamptz) from public;
revoke all on function public.book_appointment(text, uuid, timestamptz, text, text, text) from public;

grant execute on function public.get_busy_ranges(text, timestamptz, timestamptz) to anon, authenticated, service_role;
grant execute on function public.book_appointment(text, uuid, timestamptz, text, text, text) to anon, authenticated, service_role;
