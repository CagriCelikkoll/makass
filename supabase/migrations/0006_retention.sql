-- Geçmiş randevuların saklama süresi (KVKK: kişisel veriyi gereğinden uzun tutmama).
-- retention_days: randevu bittikten kaç gün sonra kalıcı silineceği. null = otomatik silme kapalı.
-- Silme her gece 03:00'te (Europe/Istanbul) pg_cron ile çalışır. pg_cron yoksa migration
-- yine başarılı olur; README'deki adımla açıp bu dosyanın en altındaki bloğu tekrar çalıştırın.

set search_path = public, extensions;

alter table public.shops
  add column retention_days integer default 30,
  add constraint shops_retention_days_allowed
    check (retention_days is null or retention_days in (1, 7, 30, 90));

-- Süresi dolan randevular (müşteri adı ve telefonuyla birlikte) ve kapatmalar kalıcı silinir.
-- Yalnızca zamanlanmış iş ve SQL Editor çağırır; anon ve authenticated çağıramaz.
create or replace function public.delete_expired_appointments()
returns table (deleted_appointments bigint, deleted_time_off bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_appointments bigint;
  v_time_off bigint;
begin
  with gone as (
    delete from public.appointments a
    using public.shops s
    where s.id = a.shop_id
      and s.retention_days is not null
      and a.ends_at < now() - make_interval(days => s.retention_days)
    returning 1
  )
  select count(*) into v_appointments from gone;

  with gone as (
    delete from public.time_off t
    using public.shops s
    where s.id = t.shop_id
      and s.retention_days is not null
      and t.ends_at < now() - make_interval(days => s.retention_days)
    returning 1
  )
  select count(*) into v_time_off from gone;

  return query select v_appointments, v_time_off;
end;
$$;

revoke all on function public.delete_expired_appointments() from public, anon, authenticated;
grant execute on function public.delete_expired_appointments() to service_role;

-- Randevu silme: appointments_member_all (0004) dükkân üyelerine (owner ve staff) delete yetkisi verir.
-- Panel yalnızca bitmiş randevuyu siler; bu kural server action'dadır.

-- ---------------------------------------------------------------------------
-- pg_cron: her gece 03:00 Europe/Istanbul = 00:00 UTC (Türkiye yıl boyu UTC+3).
-- pg_cron zamanları UTC yorumlar. Aynı adla tekrar zamanlamak işi günceller.
-- ---------------------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron açılamadı (%): otomatik silme zamanlanmadı. README > Geçmiş randevuların silinmesi.', sqlerrm;
  end;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $cmd$
      select cron.schedule(
        'delete-expired-appointments',
        '0 0 * * *',
        'select public.delete_expired_appointments()'
      )
    $cmd$;
  end if;
end;
$$;
