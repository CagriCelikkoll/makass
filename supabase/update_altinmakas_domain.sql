-- slug = altinmakas: özel alan adı. 0007_custom_domain.sql çalıştıktan sonra çalıştırın; tekrar çalıştırılabilir.
-- Proxy domain eşlemesini 5 dakika önbellekte tutar; değişiklik en geç 5 dakikada görünür.

update public.shops
set custom_domain = 'haltinmakas.com'
where slug = 'altinmakas';
