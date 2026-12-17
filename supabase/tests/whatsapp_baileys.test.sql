-- Baileys: sağlayıcı ayarı, QR yetkisi, numara kilidi, oturum anahtarları, gönderim. Çalıştırma: scripts/test-db.sh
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
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Bir', '+905551110001', now() + interval '5 hours', now() + interval '5 hours 20 min', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Iki', '+905551110002', now() + interval '6 hours', now() + interval '6 hours 20 min', 'manual', 'confirmed', now() - interval '3 days'),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Diger', '+905551110009', now() + interval '5 hours', now() + interval '5 hours 20 min', 'manual', 'confirmed', now() - interval '3 days');

-- Ayar: varsayılan Baileys, üst sınır 50, şablon adı gerekmez.
do $$ begin
  insert into public.whatsapp_settings (shop_id, mode, manual_template, send_from, send_until)
  values ('10000000-0000-0000-0000-00000000000a', 'auto', 'Merhaba {ad}', '00:00', '23:59:59.999');
  assert (select provider from public.whatsapp_settings) = 'baileys', 'varsayılan Baileys';
  begin
    update public.whatsapp_settings set daily_limit = 51; raise exception '50 üstü kabul edildi';
  exception when check_violation then null; end;
  begin
    update public.whatsapp_settings set provider = 'cloud'; raise exception 'şablonsuz Cloud API kabul edildi';
  exception when check_violation then null; end;
  insert into public.whatsapp_settings (shop_id, mode, provider, template_name, manual_template, send_from, send_until)
  values ('10000000-0000-0000-0000-00000000000b', 'auto', 'cloud', 'sablon', 'x', '00:00', '23:59:59.999');
end $$;

-- Staff ve yabancı bağlantı isteyemez; owner ister.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \gset ignored_
do $$ begin
  begin perform public.request_whatsapp_connection('10000000-0000-0000-0000-00000000000a', 'connected'); raise exception 'staff bağladı'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \gset ignored_
do $$ begin
  begin perform public.request_whatsapp_connection('10000000-0000-0000-0000-00000000000b', 'connected'); raise exception 'owner başka dükkânı bağladı'; exception when insufficient_privilege then null; end;
  perform public.request_whatsapp_connection('10000000-0000-0000-0000-00000000000a', 'connected');
  begin update public.whatsapp_connections set status = 'connected'; raise exception 'owner durum yazdı'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.whatsapp_session_keys; raise exception 'owner oturum okudu'; exception when insufficient_privilege then null; end;
  begin perform public.lease_whatsapp_connections('x'); raise exception 'owner kilit aldı'; exception when insufficient_privilege then null; end;
  begin perform public.save_whatsapp_session('10000000-0000-0000-0000-00000000000a', 'x', '[]'); raise exception 'owner oturum yazdı'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Tek servis kilitler; kilidi olmayan yazamaz.
set role service_role;
do $$
declare a uuid := '10000000-0000-0000-0000-00000000000a';
begin
  assert (select count(*) from public.lease_whatsapp_connections('w1')) = 1, 'w1 kilitler';
  assert (select count(*) from public.lease_whatsapp_connections('w2')) = 0, 'w2 alamaz';
  assert (select count(*) from public.lease_whatsapp_connections('w1')) = 1, 'w1 uzatır';
  assert not public.set_whatsapp_connection(a, 'w2', 'connected'), 'w2 durum yazamaz';
  begin perform public.save_whatsapp_session(a, 'w2', '[]'); raise exception 'w2 oturum yazdı'; exception when raise_exception then assert sqlerrm = 'LEASE_LOST', sqlerrm; end;
  perform public.save_whatsapp_session(a, 'w1', '[{"t":"creds","i":"","v":"x"},{"t":"session","i":"1","v":"s"}]');
  perform public.save_whatsapp_session(a, 'w1', '[{"t":"creds","i":"","v":"y"},{"t":"session","i":"1","v":null}]');
  assert public.load_whatsapp_session(a, 'creds', array['']) = '{"":"y"}', 'anahtar güncellenir';
  assert public.list_whatsapp_session_ids(a, 'session') = '[]', 'null değer siler';
  assert public.set_whatsapp_qr(a, 'w1', 'data:qr', 60), 'QR yazılır';
end $$;
reset role;

-- QR'ı owner görür, staff ve yabancı görmez; durumu staff da görür.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \gset ignored_
do $$ begin assert (select qr from public.whatsapp_pairing) = 'data:qr', 'owner QR görür'; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false) \gset ignored_
do $$ begin
  assert (select count(*) from public.whatsapp_pairing) = 0, 'staff QR göremez';
  assert (select status from public.whatsapp_connections) = 'pairing', 'staff durumu görür';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false) \gset ignored_
do $$ begin
  assert (select count(*) from public.whatsapp_pairing) = 0, 'yabancı QR göremez';
  assert (select count(*) from public.whatsapp_connections) = 0, 'yabancı durumu göremez';
end $$;
reset role;

-- Gönderim: bağlı değilken verilmez, Cloud cron'u Baileys dükkânını almaz, iptal edilen randevu geri alınır.
set role service_role;
do $$
declare a uuid := '10000000-0000-0000-0000-00000000000a'; r record;
begin
  assert not exists (select 1 from public.claim_whatsapp_reminder(0, a, 'w1')), 'bağlı değilken randevu verilmez';
  assert public.set_whatsapp_connection(a, 'w1', 'connected', '+905550000000'), 'bağlandı';
  assert (select count(*) from public.whatsapp_pairing) = 0, 'bağlanınca QR silinir';
  assert not exists (select 1 from public.claim_whatsapp_reminder(0, a, 'w2')), 'kilidi olmayana verilmez';
  select * into r from public.claim_whatsapp_reminder();
  assert r.customer_name = 'Diger', 'cron yalnızca Cloud API dükkânını alır';

  select * into r from public.claim_whatsapp_reminder(0, a, 'w1');
  assert r.customer_name = 'Bir' and r.free_text_template = 'Merhaba {ad}', 'Baileys randevuyu serbest metinle alır';
  update public.appointments set status = 'cancelled' where first_name = 'Bir';
  assert not public.confirm_whatsapp_reminder(r.message_id, 'w1', 'M1', 'Merhaba Bir'), 'iptal edilen gönderilmez';
  assert not exists (select 1 from public.whatsapp_messages where shop_id = a), 'kayıt geri alınır';
  assert (select sent_count from public.whatsapp_daily_usage where shop_id = a) = 0, 'limitten düşülür';

  select * into r from public.claim_whatsapp_reminder(0, a, 'w1');
  assert r.customer_name = 'Iki', 'sıradaki alınır';
  assert public.confirm_whatsapp_reminder(r.message_id, 'w1', 'M2', 'Merhaba Iki'), 'geçerli randevu onaylanır';
  perform public.finish_whatsapp_reminder(r.message_id, 'unknown', null, 'NO_ACK');
  assert public.get_whatsapp_message_body(a, 'M2') = 'Merhaba Iki', 'onaysız mesajın metni kalır';
  assert not exists (select 1 from public.claim_whatsapp_reminder(0, a, 'w1')), 'belirsiz mesaj yeniden gönderilmez';
end $$;

-- Arıza kaydı eklenir ve silinir.
do $$
declare a uuid := '10000000-0000-0000-0000-00000000000a';
begin
  perform public.set_whatsapp_failure(a, 'account', '463', 'kısıt');
  perform public.set_whatsapp_failure(a, 'account', '463', 'kısıt');
  assert (select count(*) from public.whatsapp_failures) = 1, 'arıza yazılır';
  perform public.set_whatsapp_failure(a);
  assert (select count(*) from public.whatsapp_failures) = 0, 'arıza silinir';
end $$;

-- Deploy: kilit bırakılınca başka servis alır. Süresi dolan kilit de alınır.
do $$
declare a uuid := '10000000-0000-0000-0000-00000000000a';
begin
  perform public.release_whatsapp_leases('w1');
  assert (select status from public.whatsapp_connections) = 'reconnecting', 'bırakılan numara bağlı görünmez';
  assert (select count(*) from public.lease_whatsapp_connections('w2')) = 1, 'w2 devralır';
  update public.whatsapp_connections set lease_until = now() - interval '1 second';
  assert not public.set_whatsapp_connection(a, 'w2', 'connected'), 'süresi dolan kilitle yazılmaz';
  assert (select count(*) from public.lease_whatsapp_connections('w1')) = 1, 'süresi dolan kilit alınır';
  -- Durduruldu: kimse kendiliğinden yeniden bağlamaz.
  assert public.set_whatsapp_connection(a, 'w1', 'stopped', null, 'REPLACED', true), 'durdurulur';
  assert (select count(*) from public.lease_whatsapp_connections('w1')) = 0, 'durdurulan numara alınmaz';
  assert (select lease_owner from public.whatsapp_connections) is null, 'kilidi bırakılır';
end $$;
reset role;

-- Owner kaldırınca servis oturumu siler.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false) \gset ignored_
do $$ begin perform public.request_whatsapp_connection('10000000-0000-0000-0000-00000000000a', 'removed'); end $$;
reset role;
set role service_role;
do $$
declare a uuid := '10000000-0000-0000-0000-00000000000a';
begin
  assert (select wanted from public.lease_whatsapp_connections('w1')) = 'removed', 'kaldırma isteği servise gider';
  assert public.remove_whatsapp_session(a, 'w1'), 'oturum silinir';
  assert not exists (select 1 from public.whatsapp_session_keys), 'anahtar kalmaz';
  assert (select status from public.whatsapp_connections) = 'disconnected', 'bağlı değil';
  assert (select count(*) from public.lease_whatsapp_connections('w1')) = 0, 'iş bitti';
end $$;
reset role;

\echo BAILEYS TESTLERI GECTI
