-- Özel alan adı biçimi ve tekilliği. Çalıştırma: scripts/test-db.sh
\set ON_ERROR_STOP on
\set QUIET on
set search_path = public, extensions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'o@test');

insert into public.shops (id, owner_id, slug, name, custom_domain) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'dukkan-a', 'A', 'dukkan-a.com'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', 'dukkan-b', 'B', null),
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'dukkan-c', 'C', null);

do $$
declare
  bad text;
begin
  assert (select custom_domain from public.shops where slug = 'dukkan-a') = 'dukkan-a.com';

  begin
    update public.shops set custom_domain = 'dukkan-a.com' where slug = 'dukkan-b';
    raise exception 'aynı domain iki dükkâna verildi';
  exception when unique_violation then null;
  end;

  foreach bad in array array['Dukkan-B.com', 'www.dukkan-b.com', 'https://dukkan-b.com', 'dukkan-b.com/', 'dukkanb', ''] loop
    begin
      update public.shops set custom_domain = bad where slug = 'dukkan-b';
      raise exception 'geçersiz domain kabul edildi: %', bad;
    exception when check_violation then null;
    end;
  end loop;

  update public.shops set custom_domain = 'sub.dukkan-b.com.tr' where slug = 'dukkan-b';
  -- Domainsiz dükkânlar (null) unique kısıtına takılmaz.
  assert (select custom_domain from public.shops where slug = 'dukkan-c') is null;
end $$;

-- Anonim rol domain eşlemesini okuyabilir (proxy anon anahtarla sorgular).
set role anon;
do $$ begin
  assert (select slug from public.shops where custom_domain = 'dukkan-a.com') = 'dukkan-a';
end $$;
reset role;
\echo 'custom_domain: tamam'
