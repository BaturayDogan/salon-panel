# Aşama 1 doğrulama — 3 Ekim 2026

## Geçen kontroller

- `pnpm check`: ESLint, rota tipleri + TypeScript, 4 ortam testi ve production build başarılı.
- `pnpm peers check`: bağımlılık uyumsuzluğu yok.
- `pnpm audit --audit-level=high`: tarama anında bilinen güvenlik açığı yok.
- Yerel production sunucusunda `/`, `/dashboard`, `/calendar`, `/appointments`, `/customers`, `/employees`, `/services`, `/revenue`, `/settings`: HTTP 200.
- Bilinmeyen rota: HTTP 404.
- Yanıtlarda `X-Frame-Options`, `X-Content-Type-Options`, temel CSP başlıkları doğrulandı.
- Codex tarayıcısında yedi bölümün menü bağlantıları tek tek açıldı; doğru sayfa başlıkları görüldü.
- 320, 390, 768, 1024, 1440px genişliklerinde sayfa gövdesinde yatay taşma yok.
- Masaüstü ve telefon görünümü ekran görüntüsü üzerinden incelendi. Mobil randevu tablosu kendi alanında kaydırılabilir.
- Tarayıcı konsolunda error/warn bulunmadı.
- `.env.local`, `.env.production`, `.vercel/project.json` Git tarafından dışlanıyor.

## Sınırlar

Bu doğrulama panel kabuğunu kapsar. Auth, tenant isolation, RLS, eşzamanlı randevu, AI ve WhatsApp henüz uygulanmadı veya test edilmedi. Örnek kayıtlar kalıcı veri değildir.

Bağımsız Playwright tarayıcısı yerel çalışma kısıtında başlatılamadı; görsel ve gezinme kontrolleri Codex'in yerleşik tarayıcısıyla tamamlandı. Bu kontroller CI'da çalışan uçtan uca test paketi değildir. CI iş akışı yereldeki kontrolleri içerir; henüz GitHub üzerinde çalıştırılmadı.

Git deposu başlatıldı. İlk commit kullanıcı incelemesinden sonra oluşturulabilir; uzaktaki repo ve production deployment yapılmadı.

## Tasarım güncellemesi doğrulaması

- Güncelleme öncesi kaynak yedeği `work/stage-1-before-design.tar.gz` olarak çalışma alanında saklandı.
- ESLint, TypeScript, 4 ortam testi ve Webpack ile production build geçti.
- Yeni bağımlılık veya dış servis eklenmedi. Secret, veri yazma veya yetkilendirme sınırlarında değişiklik yok.
- Sıradaki müşteri kartı önceliklendirildi; yazılar, kontrast, durum rozetleri ve boşluklar yenilendi.
- Mobilde masaüstü tablo gizlenir, aynı filtrelenmiş kayıtlardan randevu kartları gösterilir.
- Durum filtresi: yaklaşan 3; tamamlanan 2. Yaklaşan + Mert: 1. Bulunmayan arama: 0. Filtreleri temizle: 6. Türkçe `DENİZ` araması: 1.
- Mobil Diğer menüsü açılışı, Ayarlar sayfasına geçiş ve menünün kapanması doğrulandı.
- Menü açıldığında ilk bağlantıya odaklanır; Escape kapanışı odağı Diğer düğmesine geri verir.
- 320, 390, 768, 1024, 1280, 1440px genişliklerinde sayfa gövdesinde taşma yok.
- Masaüstü ve telefon ekran görüntüleri incelendi. Son tarayıcı kontrolünde error/warn yok.
- İlk bölümdeki mobil yatay tablo testi artık geçerli değil; yerine mobil kart listesi ve sabit alt menü kontrolü yapıldı.

## Aşama 2 — yerel doğrulama, hosted kabul bekliyor

- 21 test geçti: ortam/input kontrolleri ve gerçek migration'ı çalıştıran PostgreSQL/RLS izin testleri.
- SQL testleri: tenant A/B ayrımı, tahmin edilen ID ile erişim, owner kapsamı, manager/employee şube kısıtı, anonim erişim reddi, rol yükseltme ve doğrudan DML reddi, tenant foreign key'leri, idempotency, e-posta doğrulama şartı, transaction rollback, üyelik/işletme iptali ve oluşturma limiti.
- PGlite yalnızca test motorudur. Supabase Auth kimlik arayüzü fixture olarak sağlandı. Hosted Auth, JWT, PostgREST, SMTP veya çok bağlantılı eşzamanlılık testi yapılmış sayılmaz.
- Lint, TypeScript ve Webpack production build başarılı. Korunan sayfalar force-dynamic.
- Paket uyumluluk kontrolünde sorun yok; tarama anında bilinen güvenlik açığı yok.
- HTTP kontrolleri: public hesap/demo/kurulum sayfaları 200. Bağlantısız ortamda dashboard/onboarding/reset/workspace sahte çerezle de kuruluma yönlenir; private/no-store başlıkları mevcut. Geçersiz UUID 404; auth callback dış adrese yönlenmez.
- Giriş/kayıt/parola yenileme ekranları arası geçişler, bağlantı yokken submit düğmelerinin kapalı olması, `/demo/*` gezinmesi ve 390px mobil giriş görünümü kontrol edildi.
- Gerçek Supabase bağlantı bilgisi olmadığı için hesap oluşturma, e-posta gönderimi, hosted migration, gerçek kullanıcı oturumu ve API üzerinden tenant izolasyonu henüz doğrulanmadı. Aşama 2 tamamlandı olarak işaretlenmedi; Aşama 3'e geçilmedi.


## Supabase bağlantı kontrolü — 3 Ekim 2026

Kullanıcının verdiği geliştirme proje adresi ve publishable anahtarı Git dışında tutulan `.env.local` dosyasına eklendi. Auth settings isteği HTTP 200 döndü; e-posta sağlayıcısı açık, otomatik doğrulama kapalı. Public organizations sorgusu PGRST205 döndü: tablo API şema önbelleğinde bulunmuyor. İlk migration henüz uygulanmış olarak doğrulanmadı. Bu kontrolde hesap oluşturulmadı, e-posta gönderilmedi ve uzak veritabanına yazılmadı. Hosted kabul testleri bekliyor.


## Hosted kontroller — 3 Ekim 2026 güncellemesi

Kullanıcı SQL Editor başarı sonucunu ve gerçek çalışma alanında işletme/şube görüntüsünü paylaştı; ardından yenileme, çıkış ve yeniden giriş kontrollerini tamamladığını bildirdi. Bu kullanıcı doğrulamasıdır.

Doğrudan canlı Data API üzerinde beş public tablonun oturumsuz SELECT isteği 401/42501 ile reddedildi; private şema isteği 406/PGRST106 ile reddedildi. Sorgular limit=0 ile satır içeriği istemeden yapıldı; uzak veri değiştirilmedi. Sonuçlar `hosted-anonymous-checks.json` dosyasında. Yerel forgot-password sayfası HTTP 200 döndü.

Parola yenilemenin gerçek e-postayla tamamlanması, eski parolanın reddi, iki doğrulanmış hesabın Data API/URL üzerinden karşılıklı izolasyonu ve diğer hosted kabul maddeleri henüz doğrulanmadı. Oturumsuz erişim kontrolü, oturum açmış hesaplar arasındaki izolasyon testinin yerine geçmez.


## İkinci e-posta olmadan hosted RLS testi

Kullanıcı parola yenileme, eski parolanın reddi ve yeni parolayla giriş kontrollerini başarılı bildirdi. İkinci ekip e-postası mevcut değil. `supabase/checks/tenant-isolation-rollback.sql` SQL Editor için hazırlandı: iki rastgele, parolasız/e-postasız test auth kaydıyla authenticated rolünde çift yönlü erişimi ve doğrudan yazma engelini sınar. Başarıda özel exception ile iç işlem geri alınır; başarısızlıkta hata tüm SQL komutunu geri alır. Kalıcı test hesabı, e-posta veya işletme oluşturmaz. Tüm dosya birlikte çalıştırılmalıdır.

Dosyanın kendisi yerel PGlite üzerinde çalıştırıldı; test kayıtlarının geri alınması, mevcut işletmenin korunması ve bilerek eklenen aşırı izinli politikanın tespiti doğrulandı. Hosted SQL Editor çalıştırması henüz bekliyor. Bu test JWT imzasını, iki gerçek Auth oturumunu veya Data API üzerinden kimlik aktarımını test etmez; bu kapsam açık kalır.


## Aşama 3 — çalışan ve hizmet yönetimi

Kullanıcı önceki hosted SQL izolasyon testinin Success sonucu verdiğini bildirdi. Gerçek iki oturumlu tarayıcı/Data API kontrolü bekliyor.

İkinci migration ve yönetim sayfaları yerelde eklendi. Lint, tip kontrolü ve toplam 30 test geçti. Yeni testler owner/manager/employee sınırları, şube/işletme izolasyonu, tahmin edilen ID, RPC dışı yazma engeli, fiyat/süre sınırları, idempotent tekrar, sürüm çakışması, aktif/pasif güncelleme, sabit şube, audit hatasında atomik geri alma ve üyelik iptalini kapsıyor.

İkinci migration canlı projeye bu turda uygulanmadı. Yeni sayfaların gerçek oturum altında görsel/işlevsel kabulü ve çok bağlantılı yarış testi bekliyor. Oturum verisi/şifre veya service-role anahtarı alınmadı. Kaynak geri dönüş arşivi değişiklikten önce oluşturuldu.


## Aşama 3 kullanıcı kabulü — 3 Ekim 2026

Kullanıcı ikinci migration için “Success. No rows returned” sonucu aldığını ve Çalışanlar/Hizmetler menülerinin tam fonksiyonel çalıştığını bildirdi. İkinci migration uygulaması ve temel canlı arayüz kabulü kullanıcı tarafından doğrulandı. Bu bildirim otomatik test veya bağımsız tarayıcı incelemesi olarak sayılmaz.

Aşama 3 temel özellik kabulü tamamlandı. Gerçek iki Auth oturumuyla karşılıklı API/tarayıcı izolasyonu ve çok bağlantılı eşzamanlılık gibi daha önce belirtilen geniş kapsamlı güvenlik kontrolleri ayrıca açık kalır; üretime hazır iddiası yoktur. Sonraki geliştirme: şubeye/çalışana bağlı haftalık çalışma saatleri ve izin istisnaları.


## Aşama 4 — çalışma saatleri

Önceki çalışan sürüm 51ffa0f commit'i ile kullanıcı tarafından GitHub'a yüklendi; kullanıcı depoda dosyaları gördüğünü doğruladı. Değişiklik öncesi kaynak geri dönüş arşivi alındı.

Üçüncü migration, haftalık plan/izin arayüzü ve salt okunur get_working_intervals eklendi. Lint, tip kontrolü, build ve 40 test geçti. Yeni testler iki programın kesişimi, iki tür molanın çıkarılması, Europe/Istanbul dönüşümü, programsız/kapalı/izinli gün, izin iptalinde saatlerin dönmesi, doğrudan API için SQL doğrulaması, owner yetkisi, şube/tenant sınırları, sürüm çakışması, tekrar idempotency, audit hatasında rollback ve pasif kayıtları kapsar.

Görsel kontrol için gerçek sayfa ve form bileşenleri, sahte okuma yanıtlarıyla statik HTML'e render edildi. Uygulamanın gerçek auth kontrolü değiştirilmedi, gerçek cookie/oturum kullanılmadı. Bu kontrol işlevsel canlı test değildir. Üçüncü migration bu turda uzaktan uygulanmadı; kullanıcının SQL Editor uygulaması ve canlı kabul adımları bekliyor.


Aşama 4 görsel kontrolde 390 ve 1280 piksel viewport ayarları kullanıldı (kaydırma çubuğu sonrası içerik genişlikleri 375/1265). Yatay sayfa taşması yoktu; mobil menü iki sütuna düzenlendi. Örnek verili statik QA dosyası kontrolden sonra public klasöründen kaldırıldı. Son CSS değişikliği sonrası derleme tekrar geçti.


## Manuel zaman blokları

Kullanıcı çalışma saatleri aşamasında başka problem olmadığını belirterek çalışanların anlık yemek/acil durum/istisna süreleri kapatabilmesini istedi. Zaman blokları ayrı, tutar/müşteri/hizmet içermeyen kayıt olarak eklendi. Hesabı çalışana güvenli bağlamak için owner tarafından verilen 30 dakikalık tek kullanımlık kod ve doğrulanmış hesapla kabul akışı eklendi. Kullanıcıya e-posta gönderilmedi ve canlı üyelik oluşturulmadı.

10 yeni yerel test: zaman doğrulama, İstanbul anlık saat, tek kullanımlık kod/yenileme/süre/hesap doğrulama, kodun hash olarak tutulması, employee self-only yazma, owner yetkisi, tenant/şube sınırları, çakışan blokların birleşimi, iptalde saat geri açılması, programa değen/dışındaki bloklar, tekrar/idempotency, stale revision, audit rollback ve yetki iptali. Dördüncü migration canlı projeye henüz uygulanmadı; gerçek çalışan oturumu ve kayıt kabulü bekliyor.


Manuel bloklar için toplam 50 yerel test, lint, tip kontrolü ve production build geçti. Gerçek sayfa/form bileşenleri örnek verilerle statik HTML'e render edilerek 390 ve 1280 piksel viewport altında kontrol edildi (içerik 375/1265); yatay taşma yok. Bu görsel test gerçek auth veya etkileşim testi değildir. Geçici public QA dosyası kaldırıldı; uygulamanın oturum kontrolünde bypass eklenmedi.

## Manuel bloklar kullanıcı kabulü — 3 Ekim 2026

Kullanıcı “bloklar tamam. supabasede success yazısını da gördük” diyerek 004 kurulumunu ve blokların temel işlevlerini doğruladı. Bu kullanıcı bildirimidir; gerçek çalışan hesabıyla çapraz erişim testinin bağımsız doğrulaması değildir.

## Aşama 5 — müşteri rehberi ve hizmet eşleştirme

Geri dönüş arşivi alındı. 005 migration, müşteri rehberi ve çalışan–hizmet eşleştirme sayfaları eklendi. Telefon biçimlerinin tek kimliğe dönüşmesi, işletme içi tekillik (pasif dahil), ayrı işletmede aynı telefon, owner-only müşteri verisi, branch-scope eşleştirmeler, çapraz şube FK, idempotent tekrar, eski sürüm, anon/doğrudan DML engeli, audit rollback ve üyelik iptali test edildi. 61 test, lint ve tip kontrolü geçti. Çok bağlantılı eşzamanlı veritabanı testi ve gerçek iki JWT oturumuyla API testi ayrıca bekliyor.

005 uzak Supabase'e uygulanmadı; kullanıcı kabulü `docs/stage-5-setup.md` adımlarıyla yapılmalı. Gerçek müşteri verisi eklenmedi, e-posta/mesaj gönderilmedi. İsim ve telefonlar audit içeriğine veya hata loglarına eklenmedi.

Aşama 5 masaüstü/mobil görünümü gerçek bileşenlerin örnek okumalarla statik render'ı üzerinden kontrol edildi: 1280 ve 390 viewport, içerik genişlikleri 1265 ve 375, yatay taşma yok. Bu gerçek oturum veya etkileşim kabulü değildir. Geçici HTML dosyaları public klasöründen kaldırıldı. Formların hata dönüşünde girilen veriyi koruması için alanlar kontrollü React state kullanıyor. Son lint, tip kontrolü ve derleme geçti.

## Aşama 5 kullanıcı kabulü ve GitHub — 3 Ekim 2026

Kullanıcı dört SQL varlık kontrolünde true sonucunu paylaştı; aynı telefonla ikinci müşteri kaydının reddedildiğini, eşleştirmenin kaydolduğunu ve yenilemede korunduğunu doğruladı. Commit/push sonrası GitHub kontrolünün yeşil olduğunu bildirdi. Bunlar kullanıcı/screenshot doğrulamasıdır.

## Aşama 6 — 4 Ekim 2026

Değişiklik öncesi kaynak arşivi oluşturuldu. 006 migration: appointments, gizli fiyat snapshot, own/owner RLS, save/cancel/available-slots RPC, PostgreSQL exclusion constraint, şube→çalışan kilidi, eski saat/izin/blok girişlerinin private wrapper'a alınması ve mevcut randevu koruması eklendi. Yeni sayfa `/workspace/[organizationId]/calendar`.

Yeni randevu testleri: İstanbul tarihi, girdi sınırları, snapshot, idempotency, doğrudan SQL exclusion constraint, temas eden randevular, mola/blok/program eksikliği, saat/izin/blok değişikliğinde randevu koruması, eski bloğun rollback'i, uygun saatler, aynı işletmede başka çalışandan izolasyon, tenant/IDOR/DML/private fiyat erişimi, taşıma/sürüm/iptal, pasif kayıtlar, geçmiş tarih, audit hatasında atomik geri alma, temas eden mesai aralıklarının birleştirilmesi ve yetki iptali.

Gerçek iki bağlantılı yarış testi için GitHub Actions PostgreSQL servisi ve `tests/postgres-races.sh` eklendi. Yerelde PostgreSQL/psql yok; script sadece `bash -n` kontrolünden geçti. Gerçek yarış testinin GitHub çalıştırması, hosted 006 kurulumu ve canlı kullanıcı kabulü bekliyor. Gerçek müşteri/veri değişikliği veya mesaj gönderimi yapılmadı.

Son lint, tip kontrolü ve production build başarılı. Takvim gerçek bileşenlerin örnek okumalarla statik render'ı üzerinden 1280×900 ve 390×844 ekranlarda kontrol edildi; içerik genişlikleri 1265/375, yatay taşma yok. Gerçek oturum/hidrasyon/etkileşim testi değildir. Geçici QA HTML kaldırıldı, auth bypass eklenmedi. Örnek ekran görüntüsü `outputs/salon-calendar-preview.png`.

## Aşama 6 kullanıcı kabulü — 4 Ekim 2026

Kullanıcı randevuyu oluşturup görüntülediğini, iptal ettikten sonra yeniden oluşturabildiğini ve sorun olmadığını bildirdi. GitHub kontrollerinin onayı geldiğini de belirterek sonraki aşamaya geçilmesini istedi. Bu kullanıcı bildirimidir.

## Aşama 7 — hizmet sonucu ve tahsilat

Değişiklik öncesi kaynak arşivi alındı. 007 migration, tamamlandı/gelmedi, ayrı tahsilat/düzeltme formu ve owner-only hasılat sayfası eklendi. Yerelde 88 test, lint ve tip kontrolü geçti. Yeni testler tahsilat öncesi tamamlanma, terminal durumlar, erken tamamlama aralığı, tekillik/idempotency, snapshot erişimi, correction geçmişi ve sürümü, exact kuruş, İstanbul gece sınırları/ay toplamı, owner/employee/manager/tenant izinleri, geçersiz girdiler ve atomik audit rollback içerir.

GitHub race scriptine tahsilat/düzeltme yarışları eklendi, bash sözdizimi kontrolü geçti. Gerçek PostgreSQL çalıştırması yerelde mümkün değil; yeni GitHub sonucu bekler. 007 hosted kurulum ve gerçek oturum kullanıcı kabulü henüz yapılmadı; agent gerçek tahsilat/müşteri verisi değiştirmedi.

Son production build başarılı. Hasılat ve tahsilat/sonuç formları gerçek bileşenlerin örnek verilerle statik render'ı üzerinden masaüstü ve 390px mobil görünümde kontrol edildi; mobil içerik 375px, yatay taşma yok. Bu canlı oturum/hidrasyon testi değildir. Geçici QA HTML dosyaları kaldırıldı. Örnek ekran görüntüsü `outputs/salon-revenue-preview.png`. .env.local Git dışında kalıyor ve diff boşluk kontrolü temiz.

## Geçiş performansı — 4 Ekim 2026

Kullanıcı 007 SQL'in Success verdiğini bildirdi. Takvimde bağımsız gün/seçili randevu/blok okumaları aynı grupta, tahsilat/uygun saat okumaları aynı grupta çalıştırıldı. Hasılat ve müşterilerde işletme adı okuması diğer okumalarla birleştirildi. Oturum/üyelik kontrolü hâlâ tüm bu sorgulardan önce; owner koşulları, tenant filtreleri ve RLS değişmedi. Kalıcı veri önbelleği eklenmedi. Workspace loading sınırı ve menü/takvim/hasılat bağlantılarında Next useLinkStatus geri bildirimi eklendi.

Lint, tip kontrolü, 88 test ve production build geçti. Gerçek kullanıcı oturumunda önce/sonra süre ölçümü yapılmadı; belirli bir hız artışı yüzdesi iddia edilmiyor. Canlı bağlantı gecikmesi ve hosted sorgu süreleri devam edebilir.

Kullanıcının isteğiyle Açılıyor bağlantı metni ve workspace yükleniyor ekranı kaldırıldı. Standart Next Link geri getirildi; paralel sorgu iyileştirmeleri korundu. Lint ve tip kontrolü geçti.

## Genel bakış — 4 Ekim 2026

Kaynak geri dönüş arşivi alındı. Mevcut RLS altında exact günlük durum sayıları, en yakın beş onaylı randevu ve owner-only gelir RPC'leriyle gerçek genel bakış eklendi. Veri hataları sıfır gibi sunulmaz. Tüm okumalar doğrulanmış üyelikten sonra, tenant filtresiyle; employee/manager için finans RPC'si hiç çağrılmaz. Yeni migration ve gerçek veri değişikliği yok. Sayfa açıldığında alınan veriler gösterilir, realtime değildir.

93 test, lint ve tip kontrolü geçti. Yeni render testleri owner finansı, employee/manager için finans çağrısı yapılmaması, tenant filtreleri, oturum reddinde sıfır okuma, sorgu/null count hataları ve eksik kurulum davranışını kapsıyor. Bu mocked render testleri gerçek Supabase oturum testinin yerine geçmez. Masaüstü ve 390px mobil statik örnek görünüm kontrol edildi; mobil kart düzeni düzeltiliyor.

Mobil kart düzeltmesi tekrar ekran görüntüsüyle doğrulandı. Son production build başarılı. Örnek görsel `outputs/salon-overview-preview.png`; gerçek hesap etkileşimi test edilmedi. Geçici public QA dosyası kaldırıldı.

## Müşteri geçmişi — 7 Ekim 2026

Müşteriler rehberine Geçmiş bağlantısı ve owner-only müşteri kartı eklendi. İlk/son ziyaret ve ziyaret sayısı yalnızca completed durumuna dayanır. Yaklaşan randevular beş kayıtla sınırlı; tüm geçmiş 20 kayıtlık sayfalara ayrılır ve exact count kullanır. Her randevu sorgusu hem organization_id hem customer_id ile sınırlandırılır. Üyelik/owner doğrulaması sorgulardan önce; bulunamayan veya başka işletmedeki müşteri için randevu okuması yapılmaz. Çalışan–şube ilişkisi mevcut FK üzerinden employees(name,locations(name)) ile okunur.

98 test, lint, tip kontrolü ve production build geçti. Yeni testler role/IDOR korumaları, geçersiz parametreler, sayfalama sınırları, tenant+customer filtreleri, İstanbul tarihi ve hata/eksik kurulum ayrımını kapsar. Render testleri mocked okumalar kullanır; canlı kullanıcı kabulü bekliyor. Masaüstü ve 390px mobil statik örnek görünüm kontrol edildi, yatay taşma yok. Örnek ekran outputs/salon-customer-history-preview.png. Geçici public HTML kaldırıldı. Yeni migration, gerçek veri değişikliği veya dış mesaj gönderimi yapılmadı.

## WhatsApp test ingress — 7 Ekim 2026

Kullanıcı Meta uygulaması ve test numarası olmadığını bildirdi. Kaynak yedeği alındı; 008 migration, GET/POST webhook, owner-only gelen mesaj ekranı ve kurulum rehberi hazırlandı. Gerçek hesap/secret/numara eşleştirmesi yapılmadı. Endpoint varsayılan kapalı; yeni SQL hosted ortama uygulanmadı.

110 test, lint ve tip kontrolü geçti. Testler ham gövde HMAC, doğrulama token'ı, kapalı endpoint, payload/batch limitleri, status bildirimleri, tam batch ayrıştırma, medya verisini dışlama, DB hatasında 503 ve veri kaydından sonra ACK, kanal bazlı tenant seçimi, exact retry/changed duplicate, batch rollback, owner/employee/anon yetkileri ve pasif kanal/işletmeyi kapsar. Gerçek PostgreSQL CI scriptine eşzamanlı webhook duplicate testi eklendi; bash sözdizimi geçti, yeni GitHub çalıştırması bekliyor. Yerel SQL PGlite testidir; gerçek Meta/hosted PostgREST kabulü değildir.

Production build başarılı. WhatsApp kapalı durum ekranı gerçek bileşenin statik örnek render'ı ile görsel olarak kontrol edildi. Geçici QA HTML kaldırıldı; ekran görüntüsü outputs/salon-whatsapp-preview.png. Gerçek oturum/Meta testi yapılmadı.
# Dükkân sahibinin hesabıyla WhatsApp hazırlığı — 10 Ekim 2026

Kaynak yedeği work/before-whatsapp-shop-setup.tar.gz alındı. WhatsApp ekranı
işletmeye ait hesabın kurulumunu açıklıyor; gerçek Meta bağlantısı iddia etmiyor.
İşletmeye özel credential eşleştirme, owner yetkili yanıt hazırlama ve varsayılan
kapalı Cloud API taşıma modülü eklendi. Yeni migration veya bağımlılık yok.

120 test, lint, strict tip kontrolü ve production build geçti. Yeni 10 test;
işletme/kanal/WABA/telefon eşleşmesi, eksik/bozuk/çift secret tanımları, owner
yetkisi ve sorgu filtreleri, alıcının DB kaydından belirlenmesi, 24 saat sınırı,
kapalı gönderim, sabit ağ hedefi, yönlendirme reddi, kabul/teslimat ayrımı ve
belirsiz gönderimde otomatik tekrar yapılmamasını kapsıyor. Gönderim testleri
fake fetch kullanır: gerçek mesaj, Meta hesabı veya secret kullanılmadı.
UI testi mocked server render'dır; gerçek kullanıcı etkileşimi değildir.

Evolution/n8n/Docker yolu beklemeye alındı. Canlı gönderim route'u, outbox,
status işleme, otomatik müşteri bağlama (Embedded Signup), AI asistanı ve
üretim kabul testleri henüz tamamlanmadı. Rehber: docs/whatsapp-shop-onboarding.md.


## Online randevu — 10 Ekim 2026

132 test, lint, tip kontrolü ve production build geçti. Yeni kontroller yayımlama, anonim erişim sınırı, tenant/rol ayrımı, çalışma saatleri/bloklar, tekrar gönderim, kota, müşteri kimliği, talep onayı, çakışmada atomik geri alma ve süre aşımını kapsar. SQL kontrolleri PGlite üzerinde çalıştı. PostgreSQL yarış scriptinin sözdizimi doğrulandı; gerçek PostgreSQL CI koşusu bekliyor.

Gerçek müşteri bileşeninin örnek verilerle statik görünümü masaüstü ve 390px telefonda incelendi; taşma görülmedi. Form gönderimi bu görsel örnekte kapalıydı. Geçici QA HTML kaldırıldı. Gerçek Supabase 009 kurulumu ve oturumlu uçtan uca kabul henüz yapılmadı.

## Online talep otomatik güncelleme

İşletme menüsü 15 saniyede bir yalnızca owner yetkisiyle bekleyen talep sayısını kontrol eder. Talepler ekranı değişiklikte router.refresh ile güncellenir; diğer sayfalar yenilenmeden rozet güncellenir. Sekme gizliyken kontrol durur, tekrar odaklanınca başlar. Hata eski sayıyı sıfırlamaz ve güncellik uyarısı gösterir. Yeni SQL/Realtime yayını gerekmez. Üç ek test; doğrulanmış owner yetkisi, tenant filtreleri, kişisel veri dışlaması, cache engeli, değişiklikte yenileme, gizli sekme ve temizlik davranışını doğrular.

## Ortak talepler ve WhatsApp karar kuyruğu — 10 Ekim 2026

143 test geçti. Lint, tip kontrolü ve production build başarılı. Yeni SQL testleri
web sayfası olmadan WhatsApp talebi, service_role sınırı, inbox kaynaklı kimlik,
tekrar/çakışma, onaydan önce takvime yazmama, atomik bildirim, yanıt penceresi,
kapalı kanal, tek claim ve kesilen işin otomatik yeniden gönderilmemesini kapsar.
Worker ve HTTP yetki testleri gerçek ağ göndermez. Sayfa render testi kaynak
etiketini ve kabul/teslim ayrımını doğrular. Yeni PostgreSQL eşzamanlı talep/claim
CI testleri eklendi, bash sözdizimi geçti; gerçek PostgreSQL koşusu bekliyor.

010 migration Supabase'e uygulanmadı. Gerçek WhatsApp hesabı/token/scheduler
bağlanmadı, gönderim bayrağı açılmadı. Sohbet motoru ve teslim durumları ayrı kalan
işlerdir. Bu aşama gerçek WhatsApp'ta uçtan uca test edildi anlamına gelmez.

## Beş dakika bekleyen talep uyarısı

Bekleyen taleplerin sunucu saatine göre en az beş dakika önce oluşturulmuş olanları,
owner/tenant filtreleriyle sayılır. Menü altındaki uyarı tüm işletme sayfalarında
aynı 15 saniyelik sorgudan beslenir; ikinci zamanlayıcı yoktur. Onay/ret sonrası
sonraki kontrolde sayı ve uyarı güncellenir. Bağlantı hatası eski uyarıyı sessizce
kaldırmaz; güncellik açıklaması gösterir. Gizli sekmede sorgu durur, geri dönünce
yenilenir. Tarayıcı/panel kapalıyken sistem bildirimi göndermez.

145 test, lint, tip kontrolü ve build geçti. Ek testler sunucu kesim zamanını,
pending/tenant filtrelerini, uyarı görünürlüğünü, talep bağlantısını ve eski veri
uyarısını kapsar. Yeni migration gerekmez.

## Kalıcı WhatsApp sohbeti — 011

155 test, lint, tip kontrolü ve production build geçti. Yeni örnek konuşma
kontrolleri; numaralı menü/sayfalama, Türkiye tarihi, hatalı tarih, fiyat/çalışan
bilgisi değişimi, dolmuş saat, özete özel kod, taslak iptali ve insan desteğine
geçişi kapsar. PGlite üzerinde gerçek migration/RPC ve JS işçisi birlikte test
edildi: ayrı mesajlar arasında state saklama, doğru koddan tek pending talep,
owner onayından randevu, son anda dolan saatte atomik geri alma, geç mesajı yok
sayma, süre dolunca taslak sıfırlama, eski lease reddi ve tek kalıcı yanıt.
Kanal opt-in öncesindeki inbox mesajları işlenmez. Üretimde kullanılan JS modülüyle
üretilen örnek konuşma docs/whatsapp-conversation-example.md dosyasındadır.

PostgreSQL CI scriptine eşzamanlı mesaj claim/commit retry eklendi; bash sözdizimi
geçti. Gerçek PostgreSQL CI koşusu, Supabase 011 kurulumu ve gerçek Meta uçtan uca
kabul henüz yapılmadı. Hesap/secret bağlanmadı, bayraklar açılmadı, mesaj gönderilmedi.
