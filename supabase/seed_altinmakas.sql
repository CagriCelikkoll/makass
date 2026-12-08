-- 0003_site.sql çalıştıktan sonra. slug = altinmakas dükkânı için site içeriği.

insert into public.shop_sites (shop_id, theme, content, show_prices)
select
  shops.id,
  jsonb_build_object(
    'bg', '#0A0F18',
    'surface', '#111A2B',
    'border', '#1E2A40',
    'text', '#EEE6D8',
    'muted', '#9AA3B2',
    'brand', '#C6A15B',
    'brandForeground', '#0A0F18',
    'brandSoft', '#E3C98F'
  ),
  jsonb_build_object(
    'hero', jsonb_build_object(
      'eyebrow', '2006''DAN BERİ',
      'titleLine1', 'Çıraklıktan',
      'titleLine2', 'Ustalığa',
      'subtitle', 'Aceleye getirmeden, özenle ve hijyenle. Koltuğumuz sizi bekliyor.'
    ),
    'stats', jsonb_build_array(
      jsonb_build_object('value', '2006', 'label', 'Mesleğe başlangıç'),
      jsonb_build_object('value', '2020', 'label', 'Dükkânımızın açılışı'),
      jsonb_build_object('value', '7/24', 'label', 'Mobil hizmet')
    ),
    'about', jsonb_build_object(
      'title', 'Hikayemiz',
      'short', $short$2006'da makasla ve usturayla kurduğum bağ, bugün hâlâ ilk günkü heyecanını koruyor. 15 yaşında kalfa oldum; 24 yaşına kadar süren kalfalık yıllarım bana tekniğin yanında sabrı, saygıyı ve gerçek esnaflığı öğretti.

2020'de H.Altınmakas'ın kapılarını açtım. Amacım bir dükkândan fazlası: insanların kendini rahat ve güvende hissettiği bir buluşma noktası.$short$,
      'full', $full$Çıraklıktan Ustalığa, Dükkanımızdan Kapınıza Uzanan Emek: H.Altınmakas

2006 yılında başladığım bu meslekte, makasla ve usturayla kurduğum ilk bağ bugün hala ilk günkü heyecanını koruyor. Henüz 15 yaşında kalfalık mertebesine ulaştığım bu yolda, 24 yaşına kadar süren kalfalık yıllarım bana yalnızca tekniği değil; sabrı, saygıyı ve gerçek esnaflığı öğretti. Her adımda işin mutfağından gelmenin, emeğin kıymetini bilmenin sorumluluğunu omuzlarımda taşıdım.

2020 yılında H.Altınmakas'ın kapılarını açmak nasip olduğunda, hedefim yalnızca bir işletme kurmak değil; insanların kendini özel, rahat ve güvende hissedeceği bir buluşma noktası yaratmaktı. Bugün yılların birikimiyle hizmet veren dükkanımızda her misafirimizi aceleye gelmeyen bir özenle, güler yüzle ve samimiyetle karşılıyoruz.

Bizim için erkek bakımı, yalnızca saç ve sakal şekillendirmekten ibaret değildir. Koltuğumuza oturan her misafirimize gösterdiğimiz değerin en temel parçası temizlik ve hijyendir. Kullanılan ekipmanların özenli dezenfeksiyonundan kişiye özel tek kullanımlık ürün hassasiyetine, çalışma alanımızın ferahlığından işlem sonrası yıkama ve bakıma kadar her detayı kendi sağlığımız kadar önemsiyoruz.

Zamanla misafirlerimizin farklı anlara ve programlara göre değişen beklentilerine özel olarak H.AltınmakasVIP anlayışını hayata geçirdik. Hayatın en heyecanlı ve unutulmaz günlerinden biri olan damat tıraşı sürecinde, düğün telaşı içinde zaman kaybetmeden, sakin ve özenli bir hazırlık sunmak için yanınızdayız. Bununla birlikte yoğun temposu, özel organizasyonu veya saati fark etmeksizin profesyonel hizmet almak isteyenler için 7/24 mobil hizmet sunarak ustalığımızı ve titizliğimizi bulunduğunuz noktaya taşıyoruz.

İster H.Altınmakas dükkanımızda sıcak bir esnaf sohbeti eşliğinde koltuğumuza oturun, ister H.AltınmakasVIP ayrıcalığıyla en özel gününüzde ya da 7/24 mobil hizmetimizle dilediğiniz yerde ağırlanalım; değişmeyen tek şey emeğimiz, hijyen çizgimiz ve misafirimize duyduğumuz saygıdır.$full$,
      'highlight', 'Değişmeyen tek şey emeğimiz, hijyen çizgimiz ve misafirimize duyduğumuz saygıdır.'
    ),
    'hygiene', jsonb_build_object(
      'title', 'Hijyen önceliğimiz',
      'items', jsonb_build_array(
        'Her işlem sonrası ekipman dezenfeksiyonu',
        'Kişiye özel, tek kullanımlık ürünler',
        'Ferah ve temiz çalışma alanı',
        'İşlem sonrası yıkama ve bakım'
      )
    ),
    'vip', jsonb_build_object(
      'title', 'H.Altınmakas VIP',
      'intro', 'Farklı anlara ve programlara özel hizmet.',
      'items', jsonb_build_array(
        jsonb_build_object(
          'title', 'Damat tıraşı',
          'text', 'Düğün telaşında zaman kaybetmeden, sakin ve özenli bir hazırlık.'
        ),
        jsonb_build_object(
          'title', '7/24 mobil hizmet',
          'text', 'Yoğun tempo, özel organizasyon ya da saat fark etmeksizin; ustalığımızı bulunduğunuz yere getiriyoruz.'
        )
      )
    ),
    'contact', jsonb_build_object(
      'phone', '+905010121729',
      'whatsapp', '+905010121729',
      'instagramUrl', 'https://www.instagram.com/h.altinmakasvip/'
    ),
    'closing', jsonb_build_object(
      'quote', 'Zamanınız bizim için de değerli, siz arayın biz gelelim.',
      'ctaTitle', 'Koltuğunuz hazır',
      'ctaText', 'Size uygun saati seçin, gerisini bize bırakın.'
    )
  ),
  false
from public.shops
where shops.slug = 'altinmakas'
on conflict (shop_id) do update
set
  theme = excluded.theme,
  content = excluded.content,
  show_prices = excluded.show_prices,
  updated_at = now();

update public.services as service
set description = copy.description
from public.shops
join (
  values
    ('Saç kesimi', 'Yüz hattınıza ve tarzınıza uygun kesim.'),
    ('Sakal', 'Sakal şekillendirme ve ustura ile düzeltme.'),
    ('Yıkama', 'Yıkama ve şekillendirme.'),
    ('Boya', 'Saç ve sakal boyama.'),
    ('Bakım / maske', 'Cilt bakımı ve maske uygulaması.')
) as copy(name, description) on true
where shops.slug = 'altinmakas'
  and service.shop_id = shops.id
  and service.name = copy.name;
