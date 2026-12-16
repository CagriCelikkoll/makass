-- WhatsApp hatırlatma zamanı dakika bazlı olur ve panelin günlük listesi sayacı okuyabilir.

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Hatırlatma zamanı: saat yerine dakika (30 dakika – 3 gün)
-- ---------------------------------------------------------------------------
alter table public.whatsapp_settings add column remind_before_minutes integer not null default 1440;
update public.whatsapp_settings set remind_before_minutes = greatest(remind_before_hours * 60, 30);
alter table public.whatsapp_settings
  add constraint whatsapp_settings_remind_before_minutes check (remind_before_minutes between 30 and 4320);
alter table public.whatsapp_settings drop column remind_before_hours;

-- ---------------------------------------------------------------------------
-- Günlük liste "Bugün gönderilen 12 / 30" yazar: üye kendi dükkânının sayacını okur.
-- ---------------------------------------------------------------------------
create policy whatsapp_daily_usage_member_read
  on public.whatsapp_daily_usage for select to authenticated
  using (public.is_shop_member(shop_id));

grant select on table public.whatsapp_daily_usage to authenticated;

-- ---------------------------------------------------------------------------
-- Sıradaki randevu. 0008'deki fonksiyonun dakika bazlı hâli.
-- p_early_minutes: günde bir kez çalışan cron'da iki çalışma arası 24 saatten uzun olabilir; arada kalan
-- randevu kaçmasın diye hatırlatma en fazla bu kadar erken gönderilir.
-- ---------------------------------------------------------------------------
drop function public.claim_whatsapp_reminder();

create function public.claim_whatsapp_reminder(p_early_minutes integer default 0)
returns table (
  message_id uuid,
  claimed_shop_id uuid,
  to_phone text,
  customer_name text,
  shop_name text,
  shop_timezone text,
  service_name text,
  appointment_starts_at timestamptz,
  meta_template_name text,
  meta_template_language text,
  meta_template_variables jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
  v_message_id uuid;
begin
  -- Seçim, sayaç ve kayıt tek sırada yapılır; limit aşılmaz, çift mesaj gitmez.
  perform pg_advisory_xact_lock(hashtext('claim_whatsapp_reminder'));

  -- Yarıda kesilen gönderim: mesaj gitmiş olabilir, yeniden denenmez.
  update public.whatsapp_messages m
  set status = 'unknown', error_code = 'INTERRUPTED', finished_at = now()
  where m.channel = 'auto' and m.status = 'sending' and m.created_at < now() - interval '10 minutes';

  select
    a.id as appointment_id, a.shop_id, a.phone, a.first_name, a.starts_at,
    s.name as shop_name, s.timezone, sv.name as service_name,
    w.template_name, w.template_language, w.template_variables,
    (now() at time zone s.timezone)::date as day
  into v
  from public.whatsapp_settings w
  join public.shops s on s.id = w.shop_id
  join public.appointments a on a.shop_id = w.shop_id
  left join public.services sv on sv.id = a.service_id
  left join public.whatsapp_daily_usage u
    on u.shop_id = w.shop_id and u.day = (now() at time zone s.timezone)::date
  left join public.whatsapp_failures f on f.shop_id = w.shop_id
  where w.mode = 'auto'
    and w.template_name is not null
    and s.is_active
    and (now() at time zone s.timezone)::time >= w.send_from
    and (now() at time zone s.timezone)::time < w.send_until
    and coalesce(u.sent_count, 0) < w.daily_limit
    -- Arızadan sonra bir saat beklenir; ayar değiştiyse beklenmez.
    and (f.shop_id is null or f.occurred_at < now() - interval '1 hour' or f.occurred_at < w.updated_at)
    and a.status = 'confirmed'
    and a.phone is not null
    -- Saat aralığı dışına düşen hatırlatma aralık açılınca gider; 15 dakikadan az kaldıysa hiç gitmez.
    and a.starts_at > now() + interval '15 minutes'
    and a.starts_at <= now() + make_interval(mins => w.remind_before_minutes + greatest(p_early_minutes, 0))
    -- Hatırlatma saati geçtikten sonra alınan randevu hatırlatılmaz.
    and a.created_at <= a.starts_at - make_interval(mins => w.remind_before_minutes)
    and not exists (
      select 1 from public.whatsapp_messages m
      where m.appointment_id = a.id
        and (m.status <> 'failed' or not m.retryable or m.created_at > now() - interval '30 minutes')
    )
    and (select count(*) from public.whatsapp_messages m where m.appointment_id = a.id) < 3
  order by a.starts_at, a.id
  limit 1;

  if not found then
    return;
  end if;

  insert into public.whatsapp_daily_usage as d (shop_id, day, sent_count)
  values (v.shop_id, v.day, 1)
  on conflict (shop_id, day) do update set sent_count = d.sent_count + 1;

  insert into public.whatsapp_messages (shop_id, appointment_id, phone, channel, status, usage_day)
  values (v.shop_id, v.appointment_id, v.phone, 'auto', 'sending', v.day)
  returning id into v_message_id;

  return query select
    v_message_id, v.shop_id, v.phone, v.first_name, v.shop_name, v.timezone, v.service_name,
    v.starts_at, v.template_name, v.template_language, v.template_variables;
end;
$$;

revoke all on function public.claim_whatsapp_reminder(integer) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_reminder(integer) to service_role;
