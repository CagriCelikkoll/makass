-- WhatsApp randevu hatırlatması: dükkân ayarları, gönderim kayıtları, günlük sayaç ve otomatik gönderimin durumu.
-- Otomatik gönderim WhatsApp Business Cloud API ile yapılır (app/api/cron/whatsapp). Erişim anahtarı
-- veritabanında değil, sunucunun ortam değişkenlerindedir.
-- Ayarlar shops tablosuna eklenmez: shops anonim rolün okuyabildiği bir tablodur.

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

-- Satırı olmayan dükkân için mod 'off' sayılır.
create table public.whatsapp_settings (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  mode text not null default 'off',
  daily_limit integer not null default 30,
  send_from time not null default '10:00',
  send_until time not null default '20:00',
  remind_before_hours integer not null default 24,
  -- Elle hatırlatma (wa.me) metni.
  manual_template text not null,
  -- Otomatik hatırlatma: Meta'da onaylı şablonun adı, dili ve değişken eşlemesi.
  -- template_variables: [{"name": "1", "field": "ad"}, ...]
  template_name text,
  template_language text not null default 'tr',
  template_variables jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint whatsapp_settings_mode check (mode in ('off', 'manual', 'auto')),
  constraint whatsapp_settings_daily_limit check (daily_limit between 1 and 200),
  constraint whatsapp_settings_window check (send_from < send_until),
  constraint whatsapp_settings_remind_before check (remind_before_hours between 1 and 72),
  constraint whatsapp_settings_manual_template check (char_length(btrim(manual_template)) between 1 and 1000),
  constraint whatsapp_settings_template_name check (template_name is null or (template_name ~ '^[a-z0-9_]+$' and char_length(template_name) <= 512)),
  constraint whatsapp_settings_template_language check (template_language ~ '^[a-z]{2,3}(_[A-Z]{2})?$'),
  constraint whatsapp_settings_template_variables check (jsonb_typeof(template_variables) = 'array'),
  constraint whatsapp_settings_auto_template check (mode <> 'auto' or template_name is not null)
);

-- Telefon kişisel veridir: randevu silinince (elle ya da saklama süresi dolunca) kayıt da silinir.
-- status: opened  = panelden WhatsApp açıldı (gönderilip gönderilmediği bilinemez)
--         sending = otomatik gönderim sürüyor
--         sent    = Cloud API mesajı kabul etti
--         failed  = gönderilmedi
--         unknown = yanıt alınamadı; gitmiş olabilir, bu yüzden yeniden denenmez
create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  phone text not null,
  channel text not null,
  status text not null,
  error_code text,
  error_message text,
  retryable boolean not null default false,
  provider_message_id text,
  -- Günlük limitte sayıldığı gün (dükkân saat dilimi); yalnızca otomatik gönderimde dolu.
  usage_day date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint whatsapp_messages_channel_status check (
    (channel = 'manual' and status = 'opened')
    or (channel = 'auto' and status in ('sending', 'sent', 'failed', 'unknown'))
  )
);

create index whatsapp_messages_appointment_idx
  on public.whatsapp_messages (appointment_id, created_at);
create index whatsapp_messages_shop_idx
  on public.whatsapp_messages (shop_id, created_at);

-- Bir randevuya en fazla bir otomatik mesaj gider; yalnızca 'failed' olan yeniden denenebilir.
create unique index whatsapp_messages_one_auto_idx
  on public.whatsapp_messages (appointment_id)
  where channel = 'auto' and status <> 'failed';

-- Kişisel veri içermez; randevu silinse de günün sayısı korunur.
create table public.whatsapp_daily_usage (
  shop_id uuid not null references public.shops (id) on delete cascade,
  day date not null,
  sent_count integer not null default 0,
  primary key (shop_id, day),
  constraint whatsapp_daily_usage_nonnegative check (sent_count >= 0)
);

-- Satır varsa otomatik gönderim çalışmıyordur; ilk başarılı gönderimde silinir.
-- kind: account (anahtar, hesap, ödeme, bağlantı) | rate (Meta limiti) | template (dükkânın şablon ayarı)
create table public.whatsapp_failures (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  kind text not null,
  error_code text,
  error_message text,
  occurred_at timestamptz not null default now(),
  constraint whatsapp_failures_kind check (kind in ('account', 'rate', 'template'))
);

create or replace function public.touch_whatsapp_settings()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger whatsapp_settings_touch
  before update on public.whatsapp_settings
  for each row execute function public.touch_whatsapp_settings();

-- ---------------------------------------------------------------------------
-- RLS: ayarları üye okur, owner yazar. Kayıtları üye okur; elle hatırlatmayı üye ekler.
-- ---------------------------------------------------------------------------

alter table public.whatsapp_settings enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_daily_usage enable row level security;
alter table public.whatsapp_failures enable row level security;

create policy whatsapp_settings_member_read
  on public.whatsapp_settings for select to authenticated
  using (public.is_shop_member(shop_id));

create policy whatsapp_settings_owner_write
  on public.whatsapp_settings for all to authenticated
  using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

create policy whatsapp_messages_member_read
  on public.whatsapp_messages for select to authenticated
  using (public.is_shop_member(shop_id));

-- Otomatik kayıtları yalnızca servis yazar. Telefon ve dükkân randevudakiyle aynı olmalıdır.
create policy whatsapp_messages_member_insert_manual
  on public.whatsapp_messages for insert to authenticated
  with check (
    channel = 'manual'
    and created_by = auth.uid()
    and public.is_shop_member(shop_id)
    and exists (
      select 1
      from public.appointments a
      where a.id = whatsapp_messages.appointment_id
        and a.shop_id = whatsapp_messages.shop_id
        and a.phone = whatsapp_messages.phone
    )
  );

create policy whatsapp_failures_member_read
  on public.whatsapp_failures for select to authenticated
  using (public.is_shop_member(shop_id));

revoke all on table
  public.whatsapp_settings,
  public.whatsapp_messages,
  public.whatsapp_daily_usage,
  public.whatsapp_failures
from anon, authenticated;

grant select, insert, update on table public.whatsapp_settings to authenticated;
grant select, insert on table public.whatsapp_messages to authenticated;
grant select on table public.whatsapp_failures to authenticated;

grant all on table
  public.whatsapp_settings,
  public.whatsapp_messages,
  public.whatsapp_daily_usage,
  public.whatsapp_failures
to service_role;

-- ---------------------------------------------------------------------------
-- Otomatik gönderim: sıradaki randevuyu alır, 'sending' kaydını açar, günün sayacını artırır.
-- Gönderilecek randevu yoksa satır dönmez. Aynı anda çalışan iki cron aynı randevuyu alamaz.
-- ---------------------------------------------------------------------------
create or replace function public.claim_whatsapp_reminder()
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
    and a.starts_at > now() + interval '15 minutes'
    and a.starts_at <= now() + make_interval(hours => w.remind_before_hours)
    -- Hatırlatma saati geçtikten sonra alınan randevu hatırlatılmaz.
    and a.created_at <= a.starts_at - make_interval(hours => w.remind_before_hours)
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

-- Gönderimin sonucunu yazar. Kesin gönderilemeyen mesaj günlük limitten düşülür.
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
      provider_message_id = p_provider_message_id,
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

revoke all on function public.claim_whatsapp_reminder() from public, anon, authenticated;
revoke all on function public.finish_whatsapp_reminder(uuid, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.touch_whatsapp_settings() from public, anon, authenticated;
grant execute on function public.claim_whatsapp_reminder() to service_role;
grant execute on function public.finish_whatsapp_reminder(uuid, text, text, text, text, boolean) to service_role;
