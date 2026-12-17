-- WhatsApp hatırlatma (Cloud API): yetkiler, sıradaki randevunun seçimi, limit, yeniden deneme. Çalıştırma: scripts/test-db.sh
\set ON_ERROR_STOP on
\set QUIET on
set search_path = public, extensions;

-- o = A'nın sahibi, s = A'da staff, x = B'nin sahibi
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'o@test'),
  ('00000000-0000-0000-0000-00000000000b', 's@test'),
  ('00000000-0000-0000-0000-00000000000c', 'x@test');
insert into public.shops (id, owner_id, slug, name) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'dukkan-a', 'A'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'dukkan-b', 'B');
insert into public.shop_members (shop_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'staff');

insert into public.appointments (id, shop_id, first_name, phone, starts_at, ends_at, source, status, created_at) values
  -- gönderilebilir: 5 ve 6 saat sonra, üç gün önce alınmış
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Bir', '+905551110001', now() + interval '5 hours', now() + interval '5 hours 20 min', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Iki', '+905551110002', now() + interval '6 hours', now() + interval '6 hours 20 min', 'manual', 'confirmed', now() - interval '3 days'),
  -- gönderilmez: geç alınmış, iptal, telefonsuz, çok ileride, başlamak üzere, geçmiş
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', 'Gec', '+905551110003', now() + interval '4 hours', now() + interval '4 hours 20 min', 'manual', 'confirmed', now()),
  ('30000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', 'Iptal', '+905551110004', now() + interval '3 hours', now() + interval '3 hours 20 min', 'manual', 'cancelled', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-00000000000a', 'Telsiz', null, now() + interval '2 hours', now() + interval '2 hours 20 min', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000a6', '10000000-0000-0000-0000-00000000000a', 'Uzak', '+905551110006', now() + interval '40 hours', now() + interval '40 hours 20 min', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000a7', '10000000-0000-0000-0000-00000000000a', 'Simdi', '+905551110007', now() + interval '5 min', now() + interval '10 min', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000a8', '10000000-0000-0000-0000-00000000000a', 'Gecmis', '+905551110008', now() - interval '2 hours', now() - interval '1 hour', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Diger', '+905551110009', now() + interval '5 hours', now() + interval '5 hours 20 min', 'manual', 'confirmed', now() - interval '3 days');

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------
set role anon;
do $$ begin
  begin perform 1 from public.whatsapp_settings; raise exception 'anon ayar okudu'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.whatsapp_messages; raise exception 'anon kayıt okudu'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.whatsapp_failures; raise exception 'anon durum okudu'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.whatsapp_daily_usage; raise exception 'anon sayaç okudu'; exception when insufficient_privilege then null; end;
  begin perform public.claim_whatsapp_reminder(); raise exception 'anon claim çağırdı'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Owner ayarı yazar; otomatik modda şablon adı zorunludur.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \gset ignored_
do $$ begin
  begin
    insert into public.whatsapp_settings (shop_id, provider, mode, manual_template) values ('10000000-0000-0000-0000-00000000000a', 'cloud', 'auto', 'x');
    raise exception 'şablonsuz otomatik mod kabul edildi';
  exception when check_violation then null; end;
  insert into public.whatsapp_settings (shop_id, provider, mode, manual_template) values ('10000000-0000-0000-0000-00000000000a', 'cloud', 'manual', 'Merhaba {ad}');
  begin
    insert into public.whatsapp_settings (shop_id, manual_template) values ('10000000-0000-0000-0000-00000000000b', 'x');
    raise exception 'owner başka dükkâna ayar yazdı';
  exception when insufficient_privilege then null; end;
  begin perform public.claim_whatsapp_reminder(); raise exception 'owner claim çağırdı'; exception when insufficient_privilege then null; end;
  begin perform public.finish_whatsapp_reminder(gen_random_uuid(), 'sent'); raise exception 'owner finish çağırdı'; exception when insufficient_privilege then null; end;
  begin insert into public.whatsapp_daily_usage (shop_id, day) values ('10000000-0000-0000-0000-00000000000a', current_date); raise exception 'owner sayaç yazdı'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Staff ayarı okur, yazamaz; elle hatırlatmayı kaydeder, otomatik kayıt uyduramaz.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \gset ignored_
do $$
declare n int;
begin
  assert (select mode from public.whatsapp_settings) = 'manual', 'staff ayarı okur';
  update public.whatsapp_settings set mode = 'off'; get diagnostics n = row_count;
  assert n = 0, 'staff ayarı değiştiremez';
  insert into public.whatsapp_messages (shop_id, appointment_id, phone, channel, status, created_by) values
    ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a6', '+905551110006', 'manual', 'opened', auth.uid());
  begin
    insert into public.whatsapp_messages (shop_id, appointment_id, phone, channel, status, created_by) values
      ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a6', '+905551110006', 'auto', 'sent', auth.uid());
    raise exception 'staff otomatik kayıt ekledi';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.whatsapp_messages (shop_id, appointment_id, phone, channel, status, created_by) values
      ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a6', '+905559999999', 'manual', 'opened', auth.uid());
    raise exception 'staff başka telefonla kayıt ekledi';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.whatsapp_messages (shop_id, appointment_id, phone, channel, status, created_by) values
      ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000b1', '+905551110009', 'manual', 'opened', auth.uid());
    raise exception 'staff başka dükkânın randevusuna kayıt ekledi';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \gset ignored_
do $$ begin
  assert (select count(*) from public.whatsapp_settings) = 0, 'x: A ayarlarını göremez';
  assert (select count(*) from public.whatsapp_messages) = 0, 'x: A kayıtlarını göremez';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Otomatik gönderim. now() işlem boyunca sabittir; her blok ayrı işlemdir.
-- ---------------------------------------------------------------------------
do $$ begin
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'manuel modda otomatik gönderim yok';
end $$;

update public.whatsapp_settings
set mode = 'auto', template_name = 'randevu_hatirlatma', template_variables = '[{"name":"1","field":"ad"}]',
    daily_limit = 1, send_from = '00:00', send_until = '23:59:59.999';

-- Saat aralığı dışında gönderilmez (aralık şimdiden uzak bir dakikaya alınır).
begin;
update public.whatsapp_settings set
  send_from = case when (now() at time zone 'Europe/Istanbul')::time < '12:00' then '22:00'::time else '01:00'::time end,
  send_until = case when (now() at time zone 'Europe/Istanbul')::time < '12:00' then '22:01'::time else '01:01'::time end;
do $$ begin
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'saat aralığı dışında gönderilmez';
end $$;
rollback;

set role service_role;
do $$
declare r record;
begin
  select * into r from public.claim_whatsapp_reminder();
  assert r.customer_name = 'Bir', format('en yakın uygun randevu seçilir, %s', r.customer_name);
  assert r.to_phone = '+905551110001' and r.shop_name = 'A' and r.meta_template_name = 'randevu_hatirlatma', 'mesaj bilgileri';
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'günlük limit 1';
  -- Kesin hata limitten düşülür; aynı randevu hemen yeniden denenmez, sıradaki alınır.
  perform public.finish_whatsapp_reminder(r.message_id, 'failed', null, '131000', 'hata', true);
  assert (select sent_count from public.whatsapp_daily_usage) = 0, 'başarısız gönderim limitten düşülür';
  select * into r from public.claim_whatsapp_reminder();
  assert r.customer_name = 'Iki', 'sıradaki randevu alınır';
  perform public.finish_whatsapp_reminder(r.message_id, 'sent', 'wamid.1');
  perform public.finish_whatsapp_reminder(r.message_id, 'failed');
  assert (select status from public.whatsapp_messages where id = r.message_id) = 'sent', 'biten kayıt değişmez';
  assert (select sent_count from public.whatsapp_daily_usage) = 1, 'gönderilen sayılır';
  update public.whatsapp_settings set daily_limit = 50;
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'geç, iptal, telefonsuz, uzak, çok yakın, geçmiş randevular alınmaz';
end $$;

-- 30 dakika sonra yeniden denenir; arıza kaydı varken bir saat beklenir, ayar değişince beklenmez.
do $$
declare r record;
begin
  update public.whatsapp_messages set created_at = now() - interval '31 minutes' where status = 'failed';
  insert into public.whatsapp_failures (shop_id, kind, occurred_at) values ('10000000-0000-0000-0000-00000000000a', 'account', now() + interval '1 second');
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'arızadan sonra beklenir';
  update public.whatsapp_failures set occurred_at = now() - interval '1 minute';
  select * into r from public.claim_whatsapp_reminder();
  assert r.customer_name = 'Bir', 'ayar arızadan sonra değiştiyse yeniden denenir';
end $$;

-- Yarıda kesilen gönderim 'unknown' olur ve yeniden denenmez.
do $$ begin
  update public.whatsapp_messages set created_at = now() - interval '11 minutes' where status = 'sending';
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'belirsiz gönderim yeniden denenmez';
  assert exists (select 1 from public.whatsapp_messages where status = 'unknown' and error_code = 'INTERRUPTED'), 'yarıda kalan işaretlenir';
end $$;
reset role;

-- Elle hatırlatılan randevuya otomatik mesaj gitmez.
do $$ begin
  update public.whatsapp_settings set remind_before_minutes = 2880;
  update public.appointments set created_at = now() - interval '5 days';
  delete from public.appointments where first_name in ('Gec', 'Bir', 'Iki');
  assert not exists (select 1 from public.claim_whatsapp_reminder()), 'elle hatırlatılan (Uzak) atlanır';
  assert (select count(*) from public.whatsapp_messages) = 1, 'randevu silinince mesaj kaydı ve telefon da silinir';
  assert (select sent_count from public.whatsapp_daily_usage) = 2, 'günün sayacı korunur';
end $$;

-- Sayacı üye okur, başka dükkânın üyesi göremez.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \gset ignored_
do $$ begin
  assert (select sent_count from public.whatsapp_daily_usage) = 2, 'staff sayacı okur';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \gset ignored_
do $$ begin
  assert (select count(*) from public.whatsapp_daily_usage) = 0, 'x: A sayacını göremez';
end $$;
reset role;

-- Dakika bazlı zaman: süresi gelmeyen randevu alınmaz; p_early_minutes günlük cron'da erken alır.
do $$
declare r record;
begin
  begin
    update public.whatsapp_settings set remind_before_minutes = 29;
    raise exception '30 dakikadan kısa süre kabul edildi';
  exception when check_violation then null; end;
  update public.whatsapp_settings set remind_before_minutes = 30;
  insert into public.appointments (shop_id, first_name, phone, starts_at, ends_at, source, status, created_at) values
    ('10000000-0000-0000-0000-00000000000a', 'Dakika', '+905551110010', now() + interval '31 minutes', now() + interval '50 minutes', 'manual', 'confirmed', now() - interval '1 day');
  assert not exists (select 1 from public.claim_whatsapp_reminder()), '31 dakika kala alınmaz';
  select * into r from public.claim_whatsapp_reminder(5);
  assert r.customer_name = 'Dakika', 'erken pay ile alınır';
  delete from public.whatsapp_messages where id = r.message_id;
  update public.appointments set starts_at = now() + interval '29 minutes' where first_name = 'Dakika';
  select * into r from public.claim_whatsapp_reminder();
  assert r.customer_name = 'Dakika', '29 dakika kala alınır';
end $$;

\echo WHATSAPP TESTLERI GECTI
