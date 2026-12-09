-- Saklama süresi ve randevu silme yetkileri. Çalıştırma: scripts/test-db.sh
-- Migration'lardan sonra, 0006'dan önce açılmış 'eski' dükkânı ile çalışır (bkz. test-db.sh).
\set ON_ERROR_STOP on
\set QUIET on
set search_path = public, extensions;

-- o = A'nın sahibi, s = A'da staff, x = B'nin sahibi
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'o@test'),
  ('00000000-0000-0000-0000-00000000000b', 's@test'),
  ('00000000-0000-0000-0000-00000000000c', 'x@test');

-- A: varsayılan (30 gün), B: kapalı (null), C: 1 gün
insert into public.shops (id, owner_id, slug, name) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'dukkan-a', 'A');
insert into public.shops (id, owner_id, slug, name, retention_days) values
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'dukkan-b', 'B', null),
  ('10000000-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-00000000000c', 'dukkan-c', 'C', 1);
insert into public.shop_members (shop_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'staff');

do $$ begin
  assert (select retention_days from public.shops where slug = 'eski') = 30, 'mevcut dükkân varsayılan 30 gün alır';
  assert (select retention_days from public.shops where slug = 'dukkan-a') = 30, 'yeni dükkân varsayılanı 30 gün';
  begin
    update public.shops set retention_days = 14 where slug = 'dukkan-a';
    raise exception '14 gün kabul edildi';
  exception when check_violation then null;
  end;
end $$;

-- p = geçmiş, f = gelecek. Ad soyad telefon kişisel veri.
insert into public.appointments (id, shop_id, first_name, last_name, phone, starts_at, ends_at, source) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Eski', 'Kayıt', '+905551110001', now() - interval '40 days 30 min', now() - interval '40 days', 'manual'),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Yeni', 'Gecmis', '+905551110002', now() - interval '10 days 30 min', now() - interval '10 days', 'manual'),
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'Dun', 'Gecmis', null, now() - interval '1 day 30 min', now() - interval '1 day', 'manual'),
  ('30000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'Gelecek', null, null, now() + interval '1 day', now() + interval '1 day 30 min', 'manual'),
  ('30000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'Staff', 'Siler', null, now() - interval '2 hours', now() - interval '90 min', 'manual'),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Kapali', 'Saklama', null, now() - interval '400 days 30 min', now() - interval '400 days', 'manual'),
  ('30000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000cc', 'Iki', 'Gun', null, now() - interval '2 days 30 min', now() - interval '2 days', 'manual'),
  ('30000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-0000000000cc', 'Yarim', 'Gun', null, now() - interval '12 hours 30 min', now() - interval '12 hours', 'manual');
insert into public.time_off (shop_id, starts_at, ends_at) values
  ('10000000-0000-0000-0000-00000000000a', now() - interval '41 days', now() - interval '40 days'),
  ('10000000-0000-0000-0000-00000000000a', now() - interval '6 days', now() - interval '5 days'),
  ('10000000-0000-0000-0000-00000000000b', now() - interval '401 days', now() - interval '400 days');

-- ---------------------------------------------------------------------------
-- Otomatik silme fonksiyonunu yalnızca zamanlanmış iş (postgres) çağırır.
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \gset ignored_
do $$ begin
  perform public.delete_expired_appointments();
  raise exception 'owner delete_expired_appointments çağırabildi';
exception when insufficient_privilege then null;
end $$;
reset role;
set role anon;
do $$ begin
  perform public.delete_expired_appointments();
  raise exception 'anon delete_expired_appointments çağırabildi';
exception when insufficient_privilege then null;
end $$;
reset role;

do $$
declare r record;
begin
  select * into r from public.delete_expired_appointments();
  assert r.deleted_appointments = 2, format('silinen randevu 2 olmalı (A 40 gün, C 2 gün), %s', r.deleted_appointments);
  assert r.deleted_time_off = 1, format('silinen kapatma 1 olmalı (A 40 gün), %s', r.deleted_time_off);
  assert not exists (select 1 from public.appointments where id in ('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000c1')), 'süresi dolanlar silindi';
  assert exists (select 1 from public.appointments where id = '30000000-0000-0000-0000-0000000000a2'), '30 gün dolmayan kaldı';
  assert exists (select 1 from public.appointments where id = '30000000-0000-0000-0000-0000000000c2'), '1 gün dolmayan kaldı';
  assert exists (select 1 from public.appointments where id = '30000000-0000-0000-0000-0000000000b1'), 'otomatik silme kapalı dükkânda 400 günlük kayıt kaldı';
  assert exists (select 1 from public.appointments where id = '30000000-0000-0000-0000-0000000000a4'), 'gelecek randevu kaldı';
  assert (select count(*) from public.time_off where shop_id = '10000000-0000-0000-0000-00000000000b') = 1, 'kapalı dükkânın kapatması kaldı';
  select * into r from public.delete_expired_appointments();
  assert r.deleted_appointments = 0 and r.deleted_time_off = 0, 'ikinci çalıştırma bir şey silmez';
end $$;

-- ---------------------------------------------------------------------------
-- Elle silme yetkileri
-- ---------------------------------------------------------------------------

-- Başka dükkânın sahibi (x): A'nın randevusunu silemez.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \gset ignored_
do $$
declare n int;
begin
  delete from public.appointments where shop_id = '10000000-0000-0000-0000-00000000000a'; get diagnostics n = row_count;
  assert n = 0, 'x: A randevularını silemez';
  update public.shops set retention_days = null where slug = 'dukkan-a'; get diagnostics n = row_count;
  assert n = 0, 'x: A saklama süresini değiştiremez';
end $$;
reset role;

-- Staff (s): kendi dükkânının geçmiş randevusunu siler, saklama süresini değiştiremez.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \gset ignored_
do $$
declare n int;
begin
  delete from public.appointments where id = '30000000-0000-0000-0000-0000000000a5'; get diagnostics n = row_count;
  assert n = 1, 'staff: geçmiş randevuyu siler';
  delete from public.appointments where shop_id = '10000000-0000-0000-0000-00000000000b'; get diagnostics n = row_count;
  assert n = 0, 'staff: başka dükkânın randevusunu silemez';
  update public.shops set retention_days = 90 where slug = 'dukkan-a'; get diagnostics n = row_count;
  assert n = 0, 'staff: saklama süresini değiştiremez';
end $$;
reset role;

-- Owner (o): saklama süresini değiştirir; "geçmişi temizle" bugünden önce bitenleri siler.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \gset ignored_
do $$
declare n int;
begin
  update public.shops set retention_days = 7 where slug = 'dukkan-a'; get diagnostics n = row_count;
  assert n = 1, 'owner: saklama süresini değiştirir';
  update public.shops set retention_days = null where slug = 'dukkan-a'; get diagnostics n = row_count;
  assert n = 1, 'owner: otomatik silmeyi kapatır';
  -- clearPastAppointments ile aynı sorgu (sınır: dükkân saat diliminde bugünün başı)
  delete from public.appointments
  where shop_id = '10000000-0000-0000-0000-00000000000a'
    and ends_at <= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul');
  get diagnostics n = row_count;
  assert n = 2, format('owner: bugünden önceki 2 randevu (10 gün, 1 gün) silinmeli, %s', n);
  assert (select count(*) from public.appointments where shop_id = '10000000-0000-0000-0000-00000000000a') = 1, 'owner: gelecek randevu kaldı';
  assert (select count(*) from public.appointments where shop_id = '10000000-0000-0000-0000-00000000000b') = 0, 'owner: B görünmez';
end $$;
reset role;

-- Anonim: randevu tablosuna dokunamaz; /kvkk için saklama süresini okur.
set role anon;
select set_config('request.jwt.claim.sub', '', false) \gset ignored_
do $$ begin
  begin
    delete from public.appointments;
    raise exception 'anon randevu silebildi';
  exception when insufficient_privilege then null;
  end;
  assert (select retention_days from public.shops where slug = 'dukkan-c') = 1, 'anon: saklama süresini okur';
  assert (select retention_days from public.shops where slug = 'dukkan-b') is null, 'anon: kapalı süreyi okur';
end $$;
reset role;

\echo RETENTION TESTLERI GECTI
