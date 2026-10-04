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
