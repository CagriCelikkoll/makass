-- 0006'dan önce açılmış dükkân: retention_days sütunu eklenince varsayılan 30 günü almalı.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ee', 'eski@test');
insert into public.shops (owner_id, slug, name) values ('00000000-0000-0000-0000-0000000000ee', 'eski', 'Eski');
