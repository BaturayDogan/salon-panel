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

## Tahsilat ve hasılat (007)

Transactions SELECT sadece aktif owner'a açık; manager/employee API'de satır göremez, finans RPC'leri 42501 döner. Tabloda doğrudan DML yok. Randevu FK'sı org-scope, her randevuda unique tahsilat, yalnızca completed durumunda owner RPC üzerinden yazılır. Randevu FOR UPDATE kilidi farklı ödeme UUID'lerinin yarışını, transaction advisory kilidi aynı ID yazımlarını korur. Tutar kuruş tamsayı, yöntem allowlist; tarih server now(), istemci belirleyemez. Exact retry ikinci audit/ödeme oluşturmaz; eski sürüm farklı değişiklikleri reddeder.

Düzeltmeler private.transaction_revisions içine önceki tutar/yöntem/sürüm ve aktörle birlikte atomik kaydedilir. Audit başarısızsa finansal satır, geçmiş ve sonuç değişiklikleri birlikte geri alınır. Genel audit yalnızca ID ve eylem tutar. Fonksiyonlar sabit boş search_path, PUBLIC/anon execute kapalı. Hasılat raporu owner kontrolünden sonra tenant, received_at İstanbul gün sınırları ve completed durumuyla hesaplanır. Manager/employee randevu sonucu okuyabilse de tahsilat formu/verisi istemciye gönderilmez.

## WhatsApp test ingress

Webhook varsayılan kapalı. GET yalnızca doğrulama token'ını, POST ham gövdenin HMAC-SHA256 imzasını doğrular. 1 MiB gövde ve 100 mesaj sınırı; token/imza karşılaştırmaları timingSafeEqual. Gönderici profil adı, medya dosyası/URL ve ham payload saklanmaz/loglanmaz. Sadece mesaj kimliği, gönderen, tür, text body, gönderim/alım zamanı saklanır. Endpoint hata yanıtları veri/anahtar/SQL ayrıntısı içermez.

Server-only cookie-free secret-key client yalnızca receive_whatsapp_messages RPC'sini çağırır. Bu fonksiyon anon/authenticated tarafından çağrılamaz. WABA+Phone Number ID eşleştirmesi DB'de operatör tarafından doğrulanır; mesajdaki organization_id dikkate alınmaz. Aktif kanal/işletme/şube zorunludur. Kanal+message_id tekilliği ve içerik eşitliğiyle exact retry idempotent; batch işlemi atomiktir. Tabloların authenticated yazma izni yok; SELECT sadece aktif owner RLS. Bu aşamada otomatik müşteri/randevu yazması ve outgoing mesaj yok.

Gerçek müşterili deployment yapılmadı. Secret key yüksek yetkilidir; yalnızca geliştirme/staging sunucusunda, ayrı ortamda tutulmalı. Üretim öncesi retention/silme, altyapı rate limiting, monitoring/dead-letter, tüketici/outbox ve gerçek Meta+çoklu oturum testleri açık işlerdir.
# WhatsApp — işletmeye özel Cloud API hazırlığı (10 Ekim 2026)

Gönderim anahtarları sadece sunucuda, kanal/işletme/WABA/telefon kimlikleri tam
eşleşerek çözülür; UI'ya yalnızca hazırlık durumu döner. Owner yanıt hazırlığı
üyeliği kontrol eder ve iki sorguyu da organization_id ile sınırlar. Alıcı
gelen mesaj kaydından belirlenir. Metin yanıtı son 24 saatle sınırlıdır.
Taşıma modülü varsayılan kapalıdır ve hiçbir route/action/worker'a bağlanmadı.
Sabit Graph HTTPS hostu, yönlendirme reddi, timeout ve hata gövdesi maskeleme vardır.
Gönderim belirsizse otomatik tekrar yoktur; accepted teslimat anlamına gelmez.
Canlıya bağlamadan önce outbox, status webhook, güvenli token yaşam döngüsü ve
Meta müşteri yetkilendirmesi tamamlanmalıdır. Bkz. docs/whatsapp-shop-onboarding.md.


## Online randevu — 009

Anon erişim yalnızca açık şube kataloğu, boş saatler ve talep oluşturma RPC’leriyle sınırlıdır. Tablolara anon erişim yoktur. Talepleri yalnızca ilgili işletme sahibi okuyup değerlendirebilir. Onay mevcut randevu kontrollerini ve kilit sırasını kullanır; müşteri oluşturma ve onay aynı işlemde geri alınabilir. Dış form mevcut müşteri adını değiştiremez. Bekleyen talepler takvimi bloke etmez. Şube/telefon günlük kotaları DB’de uygulanır. Telefon doğrulaması ve IP/CAPTCHA koruması henüz yoktur; canlı yayın öncesi eklenmelidir. Yayınlama başlangıçta kapalı ve açık bilgi paylaşımı onayına bağlıdır.

## WhatsApp talep ve bildirim kuyruğu — 010

Talep oluşturma ve outbox claim/finish yalnızca service_role RPC'leridir; owner dahi doğrudan gönderim/alıcı seçimi yapamaz. Tenant/şube/alıcı imzalı ingress kaydından türetilir. Karar bildirimi owner onayıyla aynı transaction içinde yazılır; tekrarlar unique(request_id,event) ile sınırlanır. İşçi satır kilidiyle tek claim alır. Belirsiz veya yarım kalmış gönderim otomatik yeniden kuyruğa alınmaz. Dispatch endpoint ayrı, en az 32 karakterlik sunucu bearer secret ve kapalı başlayan gönderim bayrağı gerektirir. Teslim webhook'u ve müşteri teyidini saklayan sohbet motoru canlı kullanım öncesi eksiktir.

## WhatsApp sohbeti — 011

Sohbet anahtarı kanala ve inbox göndericisine bağlıdır. Katalog/saat/claim/commit RPC’leri service_role ile sınırlıdır. State JSON boyutu, metin boyutu, müşteri başına günlük işleme sınırı ve 30 dakika taslak süresi uygulanır. Commit, lease token'ı ve sürümü doğrular; son özet kodunu gerçek inbox mesajıyla karşılaştırmadan talep oluşturmaz. Geç gelen mesaj eski adıma döndüremez. Kanal otomasyonu ayrıca ve varsayılan kapalıdır; güvenilir operatörün açma işlemi geçmiş bekleyen mesajları dışlar. Taslak iptali kesinleşmiş randevuları değiştirmez. Mesajlar hiçbir kod/komut olarak çalıştırılmaz; ilk sürüm LLM kullanmaz.
