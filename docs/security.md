# Aşama 1 güvenlik incelemesi

## Uygulananlar

- Gerçek müşteri verisi, API anahtarı, veri yazan endpoint veya dış entegrasyon yok.
- `.env*` dosyaları ve hosting ayarları Git'ten dışlanır; `.env.example` yalnızca güvenli örnekler içerir.
- Ortam değerleri açık allowlist ile alınır. URL kimlik bilgisi, script protokolü ve uzak düz HTTP reddedilir.
- Server-only ortam modülü. HTML içeriği React tarafından escape edilir; ham HTML/render edilen kullanıcı metni yok.
- Clickjacking, MIME sniffing, referrer ve kullanılmayan cihaz izinleri için başlıklar.
- CSP şu an sadece `frame-ancestors`, `base-uri`, `object-src` sınırlar. Script/XSS koruması tamamlanmış sayılmaz; dinamik Auth aşamasında nonce tabanlı politika tasarlanacak.
- Örnek kayıtlar açıkça etiketli, yeni randevu devre dışı. Gizli bir demo giriş bypass'ı yok.
- Bağımlılık lockfile'ı, lint, strict tip kontrolü, ortam testleri, build ve bağımlılık audit kontrolü.

## Henüz yapılmayanlar — production öncesi zorunlu

- Auth, oturum iptali, üyelik ve şube kapsamı, RLS, IDOR testleri.
- CSRF/origin kontrolleri, sunucu girdi doğrulama, ortak hız sınırı: veri yazma endpoint'leri eklenirken.
- Webhook imzası ve tekrarlar, DB eşzamanlılığı ve işlem idempotency'si.
- Tam CSP, secret rotasyonu, log maskeleme, iş denetim kayıtları.
- İzleme, alarmlar, yedekleme/geri yükleme ve veri saklama/silme süreçleri.
- Üretim alan adında HTTPS/HSTS yapılandırması.

Auth eklenmeden bu kabuğa gerçek veri bağlanmamalıdır. `robots: noindex` erişim kontrolü değildir.

Hukuki inceleme gerektiren başlıklar: aydınlatma, veri işleyen/veri sorumlusu rolleri, aktarım, saklama ve WhatsApp iletişim izinleri. Bu dosya hukuki uyum beyanı değildir.

# Aşama 2 incelemesi

- Demo `/demo/*` altına taşındı. Gerçek ekranlara örnek randevu veya gelir verilmez.
- Supabase public anahtarıyla server-side istemci; ayrı service-role istemcisi yok.
- Auth HttpOnly, SameSite=Lax çerezleri kullanır; HTTPS ortamında Secure. Tarayıcı Supabase istemcisi bu aşamada yok. Realtime eklenirken HttpOnly/session paylaşımı ayrıca tasarlanmalıdır.
- Proxy yalnızca token yeniler; yetki kaynağı değildir. Her korunan sayfa/işlem `getUser()` ve aktif DB üyeliğini doğrular. Üyelik rolü user metadata'dan alınmaz.
- Korunan sayfalar force-dynamic, yanıtlarda private/no-store. Kullanıcı verisi ortak önbelleğe konmaz.
- Formlarda Next Server Actions origin korumasına ek olarak yapılandırılmış origin ile birebir karşılaştırma var.
- Callback/confirm dönüş adresleri sabit ve uygulama origin'i içinde; kullanıcıdan gelen `next` adresi kullanılmaz. Ham token veya sağlayıcı hatası loglanmaz.
- SQL: anon erişimi yok; authenticated için seçili SELECT grant'leri + RLS. Doğrudan DML kapalı; bu aşamada INSERT/UPDATE politikası gerekmiyor. Yeni yazma işlemleri kontrollü RPC veya açık USING/WITH CHECK ile eklenecek.
- Tenant foreign key'leri, konuma atanmış manager/employee erişimi, aktiflik ve owner-only audit okuması doğrulanır.
- `create_organization` doğrulanmış Auth kimliğinden owner üretir; formdan user_id/role/organization_id kabul etmez. Atomik, idempotent, günde kullanıcı başına 3 yeni işletme ile sınırlı.
- SECURITY DEFINER fonksiyonları sabit search_path ve dar EXECUTE izinleri kullanır. private schema dış Data API'ye açılmamalı.
- Üye daveti/rol değiştirme henüz yok. Bu nedenle kullanıcı son owner'ı silemez veya kendi rolünü değiştiremez. Yeni yönetim RPC'lerinde bu kural tekrar test edilmelidir.
- Yerel SQL/RLS testleri hosted Auth, SMTP, PostgREST veya eşzamanlı oturum testi sayılmaz. Production öncesi tam CSP, Supabase rate-limit/CAPTCHA, SMTP, izleme, yedekler ve KVKK süreçleri hâlâ bekliyor.


## Çalışan ve hizmet yazmaları

İşletme sahibi kontrolü hem Server Action hem save_catalog_item RPC içinde; tablo RLS okumaları şube üyeliğine bağlı. Fonksiyon fixed search_path kullanır ve yalnızca iki allowlist tabloya erişir. Şube/işletme composite FK, değiştirilemez kayıt şubesi, sürüm denetimi, transaction advisory lock ve atomik audit uygulanır. İstemcinin tenant/id değerleri yetki kanıtı sayılmaz. Çalışan profili Auth üyeliği yaratmaz. Doğrudan INSERT/UPDATE/DELETE client yetkileri verilmez.

Hosted ikinci migration, gerçek oturumlu arayüz kabulü ve çok bağlantılı yarış testleri pending. Güvenilir gerçek DB kabulü olmadan bu aşama production-ready sayılmaz.


## Çalışma saatleri

Owner-only yazma, şube üyeliğine bağlı RLS okuma, SQL içinde gün/saat/durum/tarih doğrulaması ve employee/branch/tenant eşleşmesi. İzin nedeni toplanmaz. RPC ve audit atomik; idempotent tekrar ve revision guard var. Müsaitlik fonksiyonu SECURITY INVOKER ile çağıranın RLS yetkisi altında çalışır; plan eksikse veya şube/çalışan pasifse saat döndürmez.

Bu yalnızca çalışma aralığı hesaplamasıdır: randevu çakışma kontrolü veya rezervasyon garantisi değildir. İleride randevu yazma transaction'ı mesai/izin denetimini ve yarış önlemlerini birlikte uygulamalıdır. Hosted JWT/tarayıcı rol testleri ve çok bağlantılı eşzamanlılık testleri açık kalır.


## Manuel zaman blokları ve hesap bağlama

Çalışan profili tek bir business_members kaydına bağlanır; owner veya aktif şube erişimi olan eşleşmiş kullanıcı blok yazabilir. Sadece employee rolüne sahip olmak, başka bir çalışanın zamanını yönetme izni vermez. Yeni bağlantı kodları iki rastgele UUID'den üretilir (~244 bit entropi), SHA-256 hash olarak private tabloda saklanır, 30 dakikada biter ve tek kullanımlıdır. Kod verme/kabul etme akışları aynı employee lock'ını kullanır; üyelik/profile eşleştirmesi/audit aynı transaction içinde tamamlanır. Kod kullanıcıyı doğrulamaz; Supabase getUser ve SQL confirmed-email şartı sürer. Rol yükseltme veya iptal edilen üyeliği yeniden açma yok.

Kod kabulü atanmış şubeye veri okuma ve kendi bloklarını yönetme yetkisi verir; owner arayüzünde bu açıkça belirtilir. Uygulama kodu kimseye otomatik göndermez. Private şema PostgREST'e açılmaz. Bekleyen kodu veren owner üyeliği iptal edilirse kod kabul edilmez. Audit'te kod veya açıklayıcı hassas izin nedeni yoktur.

Public çalışma-aralığı fonksiyonu RLS altında blokların multirange birleşimini çıkarır; gerçek randevu yazma/çakışma/gelir modülleri henüz yoktur. Hosted kabul ve çok bağlantılı yarış testleri pending.

## Müşteri rehberi ve hizmet eşleştirme (005)

Müşteri SELECT politikası sadece aktif işletmedeki owner'a izin verir. Manager/employee dizini okuyamaz. Telefon canonical +ülke kodu formatında ve işletme içinde unique; audit sadece hedef UUID/action tutar. Telefon numarası doğrulanmış kimlik değildir. Browser araması URL'ye yazmaz; tüm rehber yalnızca owner'a gönderilir. Server Actions origin, üyelik, input doğrular; SQL RPC bağımsız yetki kontrolü yapar. Public/anon fonksiyon yetkisi ve doğrudan authenticated DML kapalıdır. Fixed search_path ve atomik audit kullanılır.

Employee-services üçlü FK'lar şube/işletme karışmasını engeller. Owner-only RPC; SELECT atanmış şubelerle sınırlı. Aktifleştirme aktif katalog/şube gerektirir, pasife alma eski katalog pasifken de mümkündür. Versiyon ve advisory kilit aynı kaydın yarışını; unique constraint aynı çiftin/telefonun farklı UUID ile tekrarını engeller. Çok bağlantılı yarış yük testi henüz yapılmadı. Gelecek randevu yazımı eşleştirmenin ve tüm ilişkilerin etkinliğini kendi atomik işleminde kontrol etmelidir.

## Manuel randevu (006)

Randevularda owner tüm işletmeyi; bağlı hesap yalnızca kendi aktif çalışan/şube randevularını okuyabilir. Müşteri adı randevuda snapshot olarak bulunur; telefon ve rehber açılmaz. Liste fiyatı private tablodadır, authenticated rolüne SELECT/execute yolu yoktur. Server actions same-origin ve owner kontrolü; SQL bağımsız owner, kimlik/şube, aktif müşteri/hizmet/atama doğrular. Fiyat, bitiş, süre ve source istemciden kabul edilmez.

Randevu çakışması GiST exclusion constraint ile korunur. Tüm saat/izin/blok ve booking RPC'leri şube hours kilidini ilk alır; booking/block ardından employee availability kilidini alır. Saat planı değişikliği sonrası gelecekte veya sürmekte olan randevuların programa sığması aynı transaction içinde yeniden kontrol edilir; başarısızsa değişiklik ve audit geri alınır. Eski RPC'lerin private kopyalarından authenticated execute kaldırılmıştır. İptal saat boşaltır; stale revision, kaydı değiştirmeden hata verir. Kesin yarış doğrulaması ayrı GitHub PostgreSQL job'unda bekler; PGlite tek bağlantı testi buna eşdeğer sayılmaz.
