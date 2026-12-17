-- WhatsApp sağlayıcı seçimi ve Baileys: dükkânın kendi numarası QR ile bağlanır, mesajları worker/ gönderir.
-- Servis (service_role) bu tablolara yalnızca aşağıdaki fonksiyonlarla yazar. Her numarayı tek servis kullanır:
-- numaranın kilidi (lease) 60 saniyedir, kilidi olmayan servis oturum yazamaz ve randevu alamaz.

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Sağlayıcı. Bugün otomatik modda olan dükkânlar Cloud API'de kalır.
-- ---------------------------------------------------------------------------
alter table public.whatsapp_settings add column provider text not null default 'baileys';
update public.whatsapp_settings set provider = 'cloud' where mode = 'auto';
update public.whatsapp_settings set daily_limit = 50 where provider = 'baileys' and daily_limit > 50;

alter table public.whatsapp_settings
  add constraint whatsapp_settings_provider check (provider in ('baileys', 'cloud')),
  -- Kişisel numarada yüksek gönderim numaranın kapatılma riskini artırır.
  add constraint whatsapp_settings_baileys_limit check (provider <> 'baileys' or daily_limit <= 50),
  drop constraint whatsapp_settings_auto_template,
  add constraint whatsapp_settings_auto_template
    check (mode <> 'auto' or provider <> 'cloud' or template_name is not null);

-- Baileys'in gönderdiği metin: alıcının telefonu mesajı çözemezse aynı metin yeniden iletilir.
-- Randevuyla birlikte silinir.
alter table public.whatsapp_messages add column body text;
create index whatsapp_messages_provider_id_idx
  on public.whatsapp_messages (shop_id, provider_message_id)
  where provider_message_id is not null;

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

-- desired: panelin isteği. connected = bağlı kalsın, paused = servis durdurdu, removed = numara kaldırılsın.
-- status:  servisin yazdığı gerçek durum.
create table public.whatsapp_connections (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  desired text not null default 'connected',
  status text not null default 'connecting',
  phone text,
  reason text,
  requested_at timestamptz not null default now(),
  lease_owner text,
  lease_until timestamptz,
  updated_at timestamptz not null default now(),
  constraint whatsapp_connections_desired check (desired in ('connected', 'paused', 'removed')),
  constraint whatsapp_connections_status
    check (status in ('disconnected', 'connecting', 'pairing', 'connected', 'reconnecting', 'stopped'))
);

-- QR'ı okutan kişi numarayı bağlar; bu yüzden ayrı tablodadır ve yalnızca owner okur.
create table public.whatsapp_pairing (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  qr text not null,
  expires_at timestamptz not null
);

-- WhatsApp oturum anahtarları. Değerleri servis şifreler (WHATSAPP_SESSION_KEY); panel hiçbirini okuyamaz.
create table public.whatsapp_session_keys (
  shop_id uuid not null references public.shops (id) on delete cascade,
  key_type text not null,
  key_id text not null,
  value text not null,
  primary key (shop_id, key_type, key_id)
);

alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_pairing enable row level security;
alter table public.whatsapp_session_keys enable row level security;

create policy whatsapp_connections_member_read
  on public.whatsapp_connections for select to authenticated
  using (public.is_shop_member(shop_id));

create policy whatsapp_pairing_owner_read
  on public.whatsapp_pairing for select to authenticated
  using (public.is_shop_owner(shop_id));

revoke all on table
  public.whatsapp_connections,
  public.whatsapp_pairing,
  public.whatsapp_session_keys
from anon, authenticated;

grant select on table public.whatsapp_connections, public.whatsapp_pairing to authenticated;

grant all on table
  public.whatsapp_connections,
  public.whatsapp_pairing,
  public.whatsapp_session_keys
to service_role;

-- ---------------------------------------------------------------------------
-- Panel: owner numarayı bağlar ya da kaldırır
-- ---------------------------------------------------------------------------
create function public.request_whatsapp_connection(p_shop_id uuid, p_desired text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_shop_owner(p_shop_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_desired = 'connected' then
    insert into public.whatsapp_connections as c (shop_id) values (p_shop_id)
    on conflict (shop_id) do update set
      desired = 'connected',
      status = case when c.status in ('disconnected', 'stopped') then 'connecting' else c.status end,
      reason = null,
      requested_at = now(),
      updated_at = now();
  elsif p_desired = 'removed' then
    update public.whatsapp_connections
    set desired = 'removed', requested_at = now(), updated_at = now()
    where shop_id = p_shop_id and desired <> 'removed';
    delete from public.whatsapp_pairing where shop_id = p_shop_id;
  else
    raise exception 'INVALID_DESIRED';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Servis: numara kilidi ve durum
-- ---------------------------------------------------------------------------
create function public.holds_whatsapp_lease(p_shop_id uuid, p_worker text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.whatsapp_connections
    where shop_id = p_shop_id and lease_owner = p_worker and lease_until > now()
  );
$$;

-- Servisin kilitlerini uzatır, sahipsiz numaraları alır ve servisin yürüteceği numaraları döner.
create function public.lease_whatsapp_connections(p_worker text)
returns table (leased_shop_id uuid, wanted text)
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.whatsapp_connections
  set lease_owner = null, lease_until = null
  where lease_owner = p_worker
    and not (desired = 'connected' or (desired = 'removed' and status <> 'disconnected'));

  return query
  update public.whatsapp_connections c
  set lease_owner = p_worker, lease_until = now() + interval '60 seconds'
  where (c.lease_owner = p_worker or c.lease_until is null or c.lease_until < now())
    and (c.desired = 'connected' or (c.desired = 'removed' and c.status <> 'disconnected'))
  returning c.shop_id, c.desired;
end;
$$;

-- Servis kapanırken (deploy) kilitleri bırakır; yeni kopya beklemeden devralır.
create function public.release_whatsapp_leases(p_worker text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.whatsapp_connections
  set lease_owner = null,
      lease_until = null,
      status = case when status = 'connected' then 'reconnecting' else status end
  where lease_owner = p_worker;
$$;

-- p_stop: servis kendiliğinden yeniden bağlanmaz, owner'ın yeniden bağlaması gerekir.
create function public.set_whatsapp_connection(
  p_shop_id uuid,
  p_worker text,
  p_status text,
  p_phone text default null,
  p_reason text default null,
  p_stop boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.whatsapp_connections
  set status = p_status,
      phone = coalesce(p_phone, phone),
      reason = p_reason,
      desired = case when p_stop and desired = 'connected' then 'paused' else desired end,
      updated_at = now()
  where shop_id = p_shop_id and lease_owner = p_worker and lease_until > now();
  if not found then
    return false;
  end if;
  if p_status <> 'pairing' then
    delete from public.whatsapp_pairing where shop_id = p_shop_id;
  end if;
  return true;
end;
$$;

create function public.set_whatsapp_qr(p_shop_id uuid, p_worker text, p_qr text, p_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.set_whatsapp_connection(p_shop_id, p_worker, 'pairing') then
    return false;
  end if;
  insert into public.whatsapp_pairing (shop_id, qr, expires_at)
  values (p_shop_id, p_qr, now() + make_interval(secs => p_seconds))
  on conflict (shop_id) do update set qr = excluded.qr, expires_at = excluded.expires_at;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Servis: oturum anahtarları
-- ---------------------------------------------------------------------------

-- {"kimlik": "şifreli değer"}; tek jsonb döner, API'nin satır sınırına takılmaz.
create function public.load_whatsapp_session(p_shop_id uuid, p_type text, p_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(key_id, value), '{}'::jsonb)
  from public.whatsapp_session_keys
  where shop_id = p_shop_id and key_type = p_type and key_id = any (p_ids);
$$;

create function public.list_whatsapp_session_ids(p_shop_id uuid, p_type text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(key_id), '[]'::jsonb)
  from public.whatsapp_session_keys
  where shop_id = p_shop_id and key_type = p_type;
$$;

-- p_rows: [{"t": tür, "i": kimlik, "v": şifreli değer ya da null (sil)}]. Hepsi tek işlemde yazılır.
create function public.save_whatsapp_session(p_shop_id uuid, p_worker text, p_rows jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.holds_whatsapp_lease(p_shop_id, p_worker) then
    raise exception 'LEASE_LOST';
  end if;
  delete from public.whatsapp_session_keys k
  using jsonb_to_recordset(p_rows) as r (t text, i text, v text)
  where k.shop_id = p_shop_id and k.key_type = r.t and k.key_id = r.i and r.v is null;

  insert into public.whatsapp_session_keys (shop_id, key_type, key_id, value)
  select p_shop_id, r.t, r.i, r.v
  from jsonb_to_recordset(p_rows) as r (t text, i text, v text)
  where r.v is not null
  on conflict (shop_id, key_type, key_id) do update set value = excluded.value;
end;
$$;

-- Numara kaldırıldı (p_reason null) ya da WhatsApp oturumu kapattı: anahtarlar silinir, yeniden QR gerekir.
create function public.remove_whatsapp_session(p_shop_id uuid, p_worker text, p_reason text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.holds_whatsapp_lease(p_shop_id, p_worker) then
    return false;
  end if;
  delete from public.whatsapp_session_keys where shop_id = p_shop_id;
  delete from public.whatsapp_pairing where shop_id = p_shop_id;
  update public.whatsapp_connections
  set status = case when p_reason is null then 'disconnected' else 'stopped' end,
      desired = case when p_reason is null or desired = 'removed' then desired else 'paused' end,
      reason = p_reason,
      phone = null,
      lease_owner = null,
      lease_until = null,
      updated_at = now()
  where shop_id = p_shop_id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Gönderim
-- ---------------------------------------------------------------------------
-- p_shop_id null: Cloud API cron'u. Dolu: o dükkânın numarasını kilitli tutan Baileys servisi.
drop function public.claim_whatsapp_reminder(integer);

create function public.claim_whatsapp_reminder(
  p_early_minutes integer default 0,
  p_shop_id uuid default null,
  p_worker text default null
)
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
  meta_template_variables jsonb,
  free_text_template text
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
    w.template_name, w.template_language, w.template_variables, w.manual_template,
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
    and (
      (p_shop_id is null and w.provider = 'cloud' and w.template_name is not null)
      or (
        w.shop_id = p_shop_id
        and w.provider = 'baileys'
        and public.holds_whatsapp_lease(p_shop_id, p_worker)
        and exists (
          select 1 from public.whatsapp_connections c
          where c.shop_id = p_shop_id and c.desired = 'connected' and c.status = 'connected'
        )
      )
    )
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
    v.starts_at, v.template_name, v.template_language, v.template_variables, v.manual_template;
end;
$$;

-- Baileys mesajı göndermeden hemen önce çağırır: randevu hâlâ geçerli mi, otomatik mod hâlâ açık mı?
-- Değilse kayıt geri alınır (limitten düşülür) ve false döner; mesaj gönderilmez.
create function public.confirm_whatsapp_reminder(
  p_message_id uuid,
  p_worker text,
  p_provider_message_id text,
  p_body text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
begin
  update public.whatsapp_messages m
  set provider_message_id = p_provider_message_id, body = p_body
  from public.appointments a, public.whatsapp_settings w
  where m.id = p_message_id
    and m.status = 'sending'
    and a.id = m.appointment_id
    and a.status = 'confirmed'
    and a.phone = m.phone
    and a.starts_at > now()
    and w.shop_id = m.shop_id
    and w.mode = 'auto'
    and w.provider = 'baileys'
    and public.holds_whatsapp_lease(m.shop_id, p_worker);
  if found then
    return true;
  end if;

  delete from public.whatsapp_messages m
  where m.id = p_message_id and m.status = 'sending'
  returning m.shop_id, m.usage_day into v;
  if found then
    update public.whatsapp_daily_usage d
    set sent_count = greatest(d.sent_count - 1, 0)
    where d.shop_id = v.shop_id and d.day = v.usage_day;
  end if;
  return false;
end;
$$;

-- 0008'dekiyle aynı; onayı gelmeyen Baileys mesajının kimliği silinmez (yeniden iletmek için gerekir).
create or replace function public.finish_whatsapp_reminder(
  p_message_id uuid,
  p_status text,
  p_provider_message_id text default null,
  p_error_code text default null,
  p_error_message text default null,
  p_retryable boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v record;
begin
  if p_status not in ('sent', 'failed', 'unknown') then
    raise exception 'INVALID_STATUS';
  end if;

  update public.whatsapp_messages m
  set status = p_status,
      provider_message_id = coalesce(p_provider_message_id, m.provider_message_id),
      error_code = p_error_code,
      error_message = left(p_error_message, 500),
      retryable = p_status = 'failed' and p_retryable,
      finished_at = now()
  where m.id = p_message_id and m.status = 'sending'
  returning m.shop_id, m.usage_day into v;

  if found and p_status = 'failed' then
    update public.whatsapp_daily_usage d
    set sent_count = greatest(d.sent_count - 1, 0)
    where d.shop_id = v.shop_id and d.day = v.usage_day;
  end if;
end;
$$;

-- p_kind null: arıza kaydı silinir (mesaj gitti).
create function public.set_whatsapp_failure(
  p_shop_id uuid,
  p_kind text default null,
  p_code text default null,
  p_message text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind is null then
    delete from public.whatsapp_failures where shop_id = p_shop_id;
    return;
  end if;
  insert into public.whatsapp_failures (shop_id, kind, error_code, error_message, occurred_at)
  values (p_shop_id, p_kind, p_code, left(p_message, 500), now())
  on conflict (shop_id) do update set
    kind = excluded.kind,
    error_code = excluded.error_code,
    error_message = excluded.error_message,
    occurred_at = excluded.occurred_at;
end;
$$;

create function public.get_whatsapp_message_body(p_shop_id uuid, p_provider_message_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select body from public.whatsapp_messages
  where shop_id = p_shop_id and provider_message_id = p_provider_message_id
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'request_whatsapp_connection(uuid, text)',
    'holds_whatsapp_lease(uuid, text)',
    'lease_whatsapp_connections(text)',
    'release_whatsapp_leases(text)',
    'set_whatsapp_connection(uuid, text, text, text, text, boolean)',
    'set_whatsapp_qr(uuid, text, text, integer)',
    'load_whatsapp_session(uuid, text, text[])',
    'list_whatsapp_session_ids(uuid, text)',
    'save_whatsapp_session(uuid, text, jsonb)',
    'remove_whatsapp_session(uuid, text, text)',
    'claim_whatsapp_reminder(integer, uuid, text)',
    'confirm_whatsapp_reminder(uuid, text, text, text)',
    'set_whatsapp_failure(uuid, text, text, text)',
    'get_whatsapp_message_body(uuid, text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end;
$$;
revoke all on function public.request_whatsapp_connection(uuid, text) from service_role;
grant execute on function public.request_whatsapp_connection(uuid, text) to authenticated;
