# Salon — Çalışma saatleri ve manuel zaman blokları

Berber/kuaför SaaS'ı: Next.js, TypeScript, Tailwind CSS, Supabase Auth/PostgreSQL.

**Yerelde uygulanan:** tasarım, demo paneli, hesap ekranları, server-side Auth entegrasyonu, işletme/şube oluşturma, RLS migration'ı ve PostgreSQL izin testleri.

**Doğrulanan:** Supabase bağlantısı, ilk migration, kullanıcı tarafından giriş/işletme oluşturma/yeniden giriş/parola yenileme ve SQL izolasyon testi. Oturumsuz API erişim engeli doğrudan kontrol edildi.

**Yeni:** şubeye bağlı çalışan ve hizmet yönetimi; 30 yerel test ve derleme geçti. `docs/stage-3-setup.md` içindeki ikinci migration uygulaması ve canlı arayüzün çalışması kullanıcı tarafından doğrulandı. İki gerçek oturumla Data API/tarayıcı izolasyonu ve çok bağlantılı yarış testleri henüz tamamlanmadı. Production'a hazır değildir.

**Çalışma saatleri:** haftalık şube/çalışan programı, molalar, tam günlük izin/kapanışlar ve günlük çalışma aralığı hesabı eklendi. `docs/stage-4-setup.md` içindeki üçüncü migration ve canlı kabul testi bekliyor. Yerel test sayısı, manuel blok testleriyle birlikte 50.

**Manuel zaman blokları:** hasılat/randevu oluşturmayan saat kapatma, iptal etme ve tek kullanımlık kodla çalışan hesabı eşleştirme eklendi. Dördüncü migration ve canlı kabul için `docs/manual-time-blocks.md`.

## Başlatma

Node.js 24, pnpm 11.25.0 ve Git gerekir.

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm check
pnpm start --hostname 127.0.0.1
```

Giriş ekranı: http://127.0.0.1:3000/login

Demo: http://127.0.0.1:3000/demo/dashboard

`pnpm dev` geliştirme içindir. Bu çalışma ortamında Turbopack'in yerel IPC portu kısıtı nedeniyle production build desteklenen Webpack seçeneğiyle çalışır. Codex'teki hazır Node/pnpm araçları bilgisayarın genel PATH ayarını değiştirmez.

## Supabase bağlantısı

Yalnızca ayrı bir geliştirme projesinin URL ve publishable/anon anahtarı gerekir. Service-role/secret anahtarı veya DB parolası istemiyoruz.

Ayrıntılı adımlar: **docs/supabase-setup.md**. İki bağlantı alanı boşken form alanları yazılabilir, hesap işlemi düğmesi devre dışıdır; korunan sayfalar kuruluma yönlenir. Kısmi veya secret anahtarlı yapılandırma hata verir. Ortamı değiştirdikten sonra yeniden build alın.

## Adresler

- `/login`, `/signup`, `/forgot-password`: hesap akışları.
- `/reset-password`: doğrulanmış oturum gerektirir.
- `/dashboard`: oturum ve üyeliğe göre gerçek workspace veya onboarding'e yönlendirir.
- `/onboarding`: işletme ve ilk şube kaydı.
- `/workspace/[organizationId]`: üyelik ve RLS denetimli gerçek kayıtlar.
- `/workspace/[organizationId]/employees` ve `/services`: şubeye bağlı çalışan/hizmet listeleri ve owner düzenleme formları.
- `/workspace/[organizationId]/hours`: haftalık çalışma saatleri, molalar ve tarih istisnaları.
- `/workspace/[organizationId]/blocks`: gün içi manuel zaman kapatma.
- `/team/join`: doğrulanmış hesapla tek kullanımlık çalışan bağlantı kodunu kabul etme.
- `/demo/*`: sadece kurgusal kayıtlar; gerçek Auth/DB akışından ayrıdır.
- `/setup`: geliştirme bağlantısının nasıl tamamlanacağını açıklar.

## Kontroller

```sh
pnpm check
pnpm peers check
pnpm audit --audit-level=high
```

Lint, strict tip kontrolü, ortam/input testleri, SQL/RLS testleri ve build. GitHub Actions dosyası hazır; GitHub üzerinde henüz çalıştırılmadı.

Yerel DB testleri PGlite kullanır. Üretim migration'ı gerçek PostgreSQL motorunda, ayrı anon/authenticated rolleriyle çalıştırılır. Auth kimlik arayüzü fixture'dır; hosted Auth/PostgREST/e-posta testi değildir. Eşzamanlılık testleri gerçek çok bağlantılı geliştirme ortamında ayrıca yapılacak.

## Tasarımı kontrol etme

Demo panelinde durum filtresi, çalışan seçimi ve Türkçe arama çalışır. Mobilde randevu kartları ve alttaki menü kullanılır. Diğer menüsü Escape ile kapanır. Yeni randevu hâlâ kapalı; örnek rakamlar gerçek işletme ekranında kullanılmaz.

## Güvenlik ve Git

Secrets sunucuda kalır; `.env*` dosyaları `.env.example` dışında dışlanır. Auth server-side çerezlerle yürür. Formlarda origin denetimi, doğrulanmış kullanıcı ve giriş doğrulaması uygulanır. Client tarafındaki filtreler yetkilendirme değildir.

Git deposu başlatıldı. Çalışan aşamayı gözden geçirdikten sonra commit oluşturun:

```sh
git status
git add .
git commit -m "feat: add authentication and tenant foundation"
```

Kod değişikliklerinden önce `work/before-stage-2.tar.gz` kaynak geri dönüş noktası alındı. Uzak repo, production deployment ve gerçek müşteri verisi işlemi yapılmadı.

Mimari: docs/architecture.md. Güvenlik: docs/security.md. Doğrulama: docs/verification.md.

## Aşama 5: müşteriler ve hizmet eşleştirme

Müşteri ekleme/düzenleme/aktif-pasif, ad/telefon arama ve aynı şubedeki çalışan–hizmet eşleştirmesi hazır. Müşteri rehberi owner'a özel. Kurulum ve kullanıcı kabul adımları: [docs/stage-5-setup.md](docs/stage-5-setup.md). Supabase'de 005 migration uygulanması bekleniyor; 004 blok kurulumunun çalıştığı kullanıcı tarafından doğrulandı.

## Aşama 6: manuel randevu takvimi

005 aşaması kullanıcı tarafından doğrulandı. Günlük takvim, uygun saat önerileri, manuel kayıt, tarih/saat taşıma ve iptal eklendi. Randevu çakışması veritabanında engellenir; mesai/izin/blok düzenlemeleri mevcut randevuyu korur. Kurulum: [docs/stage-6-setup.md](docs/stage-6-setup.md). Yalnızca yeni `202610040006_appointments.sql` dosyasını uygulayın; önceki dosyaları yeniden çalıştırmayın. Hosted kabul ve yeni GitHub `postgres-races` job sonucu bekliyor.

## Aşama 7: sonuç, tahsilat ve hasılat

006 kullanıcı kabulü tamamlandı. Başlangıcı gelmiş randevuyu tamamlandı/gelmedi olarak kapatma, tamamlanan randevuya alınan ücreti kaydetme/düzeltme ve owner-only günlük/aylık hasılat eklendi. Yeni kurulum ve kabul: [docs/stage-7-setup.md](docs/stage-7-setup.md). Yalnızca `202610040007_payments.sql` uygulanmalı. Tahsilat kaydı banka/POS işlemi yapmaz; 007 hosted kabul ve yeni GitHub finans yarış testleri bekler.

## Genel bakış

Gerçek verilerle bugünkü durum sayıları, devam eden/yaklaşan beş randevu, hızlı erişimler ve yalnızca işletme sahibine günlük/aylık tahsilat özeti eklendi. Yeni migration gerekmez; mevcut 006/007 tabloları ve RLS kullanılır. Veriler sayfa açılışında yenilenir; canlı abonelik değildir.

## Müşteri geçmişi

Müşteriler listesindeki Geçmiş bağlantısı ilk/son tamamlanan ziyaret, tamamlanan ziyaret sayısı, yaklaşan beş randevu ve sayfalı tüm randevu listesini açar. Yalnızca owner erişebilir. Mevcut müşteriler ve randevular kullanılır; yeni SQL gerekmez.

## WhatsApp test mesajı alma

Kapalı başlayan webhook doğrulaması, server-only ingestion, atomik/tekilleştirilmiş gelen mesaj kaydı ve owner-only WhatsApp ekranı eklendi. Yeni 008 migration ve Meta test hesabı gerekiyor. [Kurulum adımları](docs/whatsapp-setup.md). Otomatik yanıt/AI/randevu yazma henüz yok; secret key veya Meta hesabı bağlanmadı, staging yayınlanmadı.

### Dükkân sahibinin hesabıyla bağlantı hazırlığı

Güncel yön: satış/pilot aşamasında dükkân sahibinin WABA ve numarası bağlanacak.
İşletmeye özel sunucu anahtarı eşleştirmesi, owner yetkili yanıt hazırlama ve
varsayılan kapalı Cloud API metin taşıma modülü eklendi. Sahte ağ ile test edilir;
gerçek mesaj göndermez. Evolution/n8n/Docker kurulumu beklemede.
[Kurulum modeli ve canlı gönderim öncesi kalan işler](docs/whatsapp-shop-onboarding.md).

## Online randevu talepleri

İşletme sahibinin açtığı şube bağlantısından müşteri talep bırakabilir. Talepler owner onayından sonra takvime eklenir; beklerken saat ayırmaz veya hasılat oluşturmaz. Kurulum ve kabul: [docs/stage-9-online-booking.md](docs/stage-9-online-booking.md). Yalnızca yeni 009 migration uygulanmalı; uzak kurulum henüz yapılmadı.

## WhatsApp kaynaklı talepler ve karar bildirimleri

010 güncellemesi Randevu talepleri ekranında Web/WhatsApp kaynaklarını, güvenilir WhatsApp talep RPC’sini ve tekilleştirilmiş karar bildirimi kuyruğunu ekler. Gönderim uç noktası varsayılan kapalıdır. Gerçek Meta bağlantısı, sohbet akışı ve zamanlayıcı henüz bağlı değildir. [Kurulum ve sınırlar](docs/stage-10-whatsapp-requests.md).

## WhatsApp numaralı randevu sohbeti

011; hizmet, çalışan, gün, saat ve isim seçiminden sonra özete özel ONAY koduyla talep oluşturan kalıcı sohbet akışını ekler. Gerçek gönderim ve kanal otomasyonu varsayılan kapalıdır. [Kurulum](docs/stage-11-whatsapp-conversation.md) · [Örnek konuşma](docs/whatsapp-conversation-example.md).
