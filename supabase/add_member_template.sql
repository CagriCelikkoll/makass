-- Bir kullanıcıyı e-postasına göre bir dükkâna üye yapar (Supabase SQL Editor'de çalıştır).
-- Önce kullanıcı Supabase Auth'ta oluşturulmuş olmalı (Authentication > Users > Add user).
-- Aynı kişi tekrar eklenirse hata vermez, yalnızca rolü güncellenir.
-- Roller: 'owner' = her şeyi yönetir; 'staff' = randevular ve saat kapatma, ayarlara erişemez.

insert into public.shop_members (shop_id, user_id, role)
select shops.id, users.id, 'staff'                    -- ← ROL: 'staff' ya da 'owner'
from public.shops
cross join auth.users
where shops.slug = 'altinmakas'                       -- ← DÜKKÂN: dükkânın kısa adı (slug)
  and lower(users.email) = lower('calisan@ornek.com') -- ← E-POSTA: eklenecek kullanıcı
on conflict (shop_id, user_id) do update
  set role = excluded.role
returning shop_id, user_id, role;

-- Hiç satır dönmediyse e-posta ya da slug yanlıştır.

-- Üyeliği kaldırmak için:
-- delete from public.shop_members
-- where shop_id = (select id from public.shops where slug = 'altinmakas')
--   and user_id = (select id from auth.users where lower(email) = lower('calisan@ornek.com'));
