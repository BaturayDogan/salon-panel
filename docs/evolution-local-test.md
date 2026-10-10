# Evolution yerel test hazırlığı

**Beklemede:** 10 Ekim 2026'da dükkân sahibinin Meta hesabıyla resmî Cloud API
modeline dönüldü. Bu dosyalar aktif kurulum değildir; Docker/QR adımlarını
uygulamayın. Güncel plan: `whatsapp-shop-onboarding.md`.

Durum: Kurulum dosyaları hazır; Docker bulunmadığı için servis çalıştırılmadı.
QR bağlantısı, mesaj alma ve panel entegrasyonu henüz tamamlanmadı.
Meta bağlantısı ve Supabase şeması değiştirilmedi.

## Kurulum sırası

1. Docker Desktop for Mac kurup açın: https://docs.docker.com/desktop/setup/install/mac-install/
2. `infra/evolution/.env.example` dosyasından aynı klasörde `.env` oluşturun.
   API anahtarı ve veritabanı parolası için ayrı ayrı 32 rastgele bayttan
   üretilmiş hex değerler kullanın. Dosya izinleri 600 olmalı.
   `.env` Git tarafından dışlanır; anahtarları sohbete veya ekran görüntüsüne koymayın.
3. Bu klasörde `docker compose config --quiet` ile yapılandırmayı kontrol edin.
   Anahtarları yazdıracağı için düz `docker compose config` çıktısını paylaşmayın.
4. Resmî imajı indirip bilgisayar mimarisiyle uyumluluğunu doğrulayın.
   Çözümlenen RepoDigest değerini `.env` içindeki EVOLUTION_IMAGE olarak sabitleyin.
   `latest` yalnızca ilk imajı bulmak içindir, telefon eşleştirmeden önce sabitlenmelidir.
5. `docker compose up -d` ardından `docker compose ps` ile servisleri kontrol edin.
   API yalnızca 127.0.0.1:8080 üzerinden erişilir. PostgreSQL ve Redis için dış port yoktur.

## Telefon bağlamadan önce kalan işler

- Seçilen sürümün instance ayarlarında geçmiş senkronizasyonunu, otomatik okundu
  işaretlerini, sürekli çevrimiçi görünmeyi ve otomatik yanıtları kapatın.
- Önce sentetik olaylarla ayrı Evolution alıcısını oluşturup doğrulayın:
  kimlik doğrulama, sabit instance eşleşmesi, tek test sohbeti izin listesi,
  boyut sınırı, tekrar mesaj kontrolü. Gelen payload işletme kimliğini belirlememeli.
- Sadece yeni gelen metin mesajlarını işleyin. Gruplar, durumlar, geçmiş,
  gönderilmiş mesajlar ve medya işlenmemeli. Baileys LID kimliklerini telefon
  numarası gibi varsaymayın; seçilen sürümle eşleşmeyi doğrulayın.
- İzin listesi eksikse hiçbir mesaj kabul edilmemeli. Filtre geçmeyen mesajların
  içeriği veya göndereni loglanmamalı, Supabase'e veya yapay zekâya aktarılmamalı.
- Bunlar doğrulandıktan sonra kullanıcı QR kodu telefonundaki Bağlı Cihazlar
  bölümünden kendisi okutur. QR/oturum bilgilerini paylaşmayın.

Bu ayarlar Evolution'ın diğer sohbetleri teknik olarak görmesini engellemez.
Bağlı cihaz tüm hesaba erişebilir. Saklama seçeneklerinin kapatılması tam bir
veri izolasyonu garantisi değildir; ayrı test numarası daha iyi izolasyon sağlar.
Şimdiki yapılandırma hiçbir sohbeti panele bağlamaz, mesaj göndermez ve AI içermez.

Yerel denemeyi durdurmak için bu klasörde `docker compose stop` kullanılır.
Telefonun Bağlı Cihazlar bölümünden çıkış yapmak hesap bağlantısını sonlandırır.
Veri silen `down -v` komutu rutin durdurma işlemi olarak kullanılmamalıdır.

## Kaynaklar

- https://github.com/evolution-foundation/evolution-api
- https://raw.githubusercontent.com/EvolutionAPI/evolution-api/main/docker-compose.yaml
- https://raw.githubusercontent.com/EvolutionAPI/evolution-api/main/.env.example

Kaynak ayarları 10 Ekim 2026 tarihinde incelendi. Çalışma zamanı ve kişisel
hesapla kabul testi yapılmadı; Docker kurulduktan sonra devam edilmelidir.
