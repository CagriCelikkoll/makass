-- Demo dükkân. Migration'dan sonra çalıştır.
-- Supabase'de oluşturduğun kullanıcının id'sini buraya yaz.

insert into public.shops (owner_id, slug, name, phone, address)
values (
  'f8a3cc52-c4ef-4df0-91f6-38464043182f', -- Supabase'de oluşturduğun kullanıcının id'sini buraya yaz
  'demo-berber',
  'Demo Berber',
  '+905551112233',
  'İstanbul'
);

insert into public.services (shop_id, name, duration_minutes, price, sort_order)
select shops.id, service.name, service.duration_minutes, service.price, service.sort_order
from public.shops
cross join (
  values
    ('Saç', 30, 350.00, 1),
    ('Sakal', 20, 200.00, 2),
    ('Saç+Sakal', 45, 500.00, 3)
) as service(name, duration_minutes, price, sort_order)
where shops.slug = 'demo-berber';

insert into public.working_hours (
  shop_id,
  weekday,
  is_closed,
  open_time,
  close_time,
  break_start,
  break_end
)
select
  shops.id,
  day.weekday,
  day.weekday = 6,
  case when day.weekday = 6 then null else time '09:00' end,
  case when day.weekday = 6 then null else time '20:00' end,
  case when day.weekday = 6 then null else time '13:00' end,
  case when day.weekday = 6 then null else time '14:00' end
from public.shops
cross join generate_series(0, 6) as day(weekday)
where shops.slug = 'demo-berber';
