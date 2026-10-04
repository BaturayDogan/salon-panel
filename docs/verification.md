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
