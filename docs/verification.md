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
