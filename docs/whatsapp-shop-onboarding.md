# Güncel sohbet akışı

011, kalıcı numaralı seçim sohbetini ve zamanlayıcı işçisine bağlantısını ekler. Sohbet motorunun eksik olduğu aşağıdaki eski aşama notlarının yerine [güncel kurulum](stage-11-whatsapp-conversation.md) geçerlidir. Gerçek Meta hesabı, zamanlayıcı ve teslim durumu takibi hâlâ canlı kabul gerektirir.

# Güncel ilerleme

010 aşaması ortak talepleri, kalıcı bildirim kuyruğunu ve varsayılan kapalı gönderim uç noktasını ekler. Aşağıdaki ilk hazırlık notlarında geçen outbox eksikliği bu aşamada giderildi. Güncel kurulum ve kalan işler: [stage-10-whatsapp-requests.md](stage-10-whatsapp-requests.md). Sohbet motoru, teslim durumu işleme ve canlı zamanlayıcı henüz tamamlanmadı.

# Dükkân sahibinin hesabıyla WhatsApp kurulumu

## Seçilen yön — 10 Ekim 2026

WhatsApp Business hesabı (WABA) ve numara dükkân sahibine ait olacak.
Salon Panel bu hesaba verilen yetkiyle hizmet sunacak. Şimdilik bağlantı
kapalı; kişisel numara, Evolution/Baileys veya n8n kurulumu yapılmayacak.
Docker bu mimarinin gereği değildir. `infra/evolution` dosyaları yalnızca
önceki yerel deneyin kullanılmayan hazırlığı olarak korunuyor.

Meta'nın müşteriden istediği işletme/numara doğrulaması ile yazılım sağlayıcısı
uygulamasının izinleri ayrı işlerdir. Müşterinin doğrulanmış hesabı bizim
uygulamamızı otomatik olarak yetkilendirmez. Çok işletmeli satışta Tech Provider,
App Review / gerekli erişim izinleri ve Embedded Signup süreci değerlendirilip
tamamlanmalıdır. Bunlar kod testlerinden veya bir WABA ID girmekten ibaret değildir.

## Hazır olan kod

- Mevcut 008 şeması işletme + şube + WABA + Phone Number ID eşleştirmesini tutar.
  Tek telefon kimliği iki işletmeye bağlanamaz; mesaj yönlendirmesi payload içindeki
  organization_id üzerinden yapılmaz. Kanal başlangıçta pasiftir.
- `/api/webhooks/whatsapp` ham gövde imzasını kontrol edip mesajı atomik,
  tekrarları tekilleştirerek kaydeder. Varsayılan kapalıdır.
- İşletme sahibine açık ekran bağlantı hazırlığını ve son mesajları gösterir.
  Yapılandırma tamam olsa bile 'canlı test gerekli' der; Meta onayını varsaymaz.
- `channel-config.mjs` sunucu anahtarlarını kanal, işletme, WABA ve numara
  kimliğiyle tam eşleştirir. Yanlış eşleştirme ve çift tanım hata üretir.
- `ownerReplyPreview` önce owner üyeliğini doğrular; gelen mesajı ve kanalı
  aynı işletme altında okur. Alıcı telefonunu tarayıcı girdisinden almaz.
- `cloud-client.mjs` metin yanıtının Cloud API taşıma modülüdür. Varsayılan
  kapalıdır; canlı endpoint/Server Action/worker tarafından çağrılmaz.
  Yalnızca son 24 saat içindeki gelen mesaja yanıt hazırlar; teslim tarihi değil
  mesajın sent_at zamanı kullanılır. Daha yeni mesaj olsa bile eski bir mesajı
  seçmek kapalı sonuç verir; gelecek UI en yeni uygun mesajı seçmelidir.
  Bu kontrol fiyat veya ücretsiz gönderim garantisi değildir.
- Gönderim tek istek yapar. API kabulü 'accepted'dır, 'delivered' değildir.
  Timeout/5xx/geçersiz başarı cevabı 'unknown' olur; otomatik yeniden gönderilmez.

## Sunucu bilgileri

İlk kontrollü pilot için `WHATSAPP_CHANNEL_CREDENTIALS_JSON`, yalnızca sunucunun
secret deposunda JSON dizi olarak tutulur. Her kayıt şu alanları içerir:
`channel_id`, `organization_id`, `waba_id`, `phone_number_id`, `access_token`.
Gerçek değerler `.env.example`, Git, tarayıcı, log veya sohbet içine konmaz.
En fazla 100 tanımlı kanal destekleyen bu yapı pilot içindir; Embedded Signup
ile ölçekli kurulum öncesi şifreli token deposu/rotasyon/iptal yönetimi gerekir.

Örnek yalnızca kurgusal değerlerle:

```json
[
  {
    "channel_id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "organization_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "waba_id": "100",
    "phone_number_id": "200",
    "access_token": "EXAMPLE_ONLY_REPLACE_IN_SECRET_STORE"
  }
]
```

`WHATSAPP_GRAPH_VERSION` staging sırasında desteklenen sürüme ayarlanmalı.
Otomatik sürüm seçimi yoktur. Tek Meta uygulaması ve `META_APP_SECRET` kullanan
çok işletmeli model hazırlanmıştır; her müşteriye ayrı Meta uygulaması açıp
tek webhook'a farklı imzalar gönderme bu sürümde desteklenmez.

## Satış/pilot kurulumu sırasında

1. Müşterinin kendi WABA ve numarası üzerinde yetkisi, gereken Meta doğrulamaları,
   bizim uygulamanın erişim izinleri ve ilgili mesaj kullanım amacı doğrulanır.
2. Canlı HTTPS callback, gizli anahtarlar, `messages` aboneliği ve token erişimi
   ayrı staging ortamında hazırlanır. Müşterinin Facebook şifresi alınmaz.
3. Yetkilendirilmiş operatör doğru organization/location kaydını doğrular;
   WABA ve Phone Number ID'nin müşteriye ait olduğunu Meta tarafında kontrol eder.
   Kanal önce pasif oluşturulur. Bir tarayıcı formundan rastgele ID'yle bağlantı yoktur.
4. Gerçek müşteri mesajları bağlanmadan önce aşağıdaki üretim eksikleri tamamlanır.
5. İki farklı işletme ile mesaj alma, yanıt, teslim/hata, erişim iptali ve
   bağlantı kapatma kabul testleri yapılır. Anahtarların varlığı onay değildir.

## Canlı gönderim açılmadan önce kalan işler

- Kalıcı outbox, tek iş talebi kimliği, eşzamanlı işlem kilidi ve başarısız/
  belirsiz gönderimleri ayırt eden operatör akışı. Şu an taşıma modülünü doğrudan
  UI'ya bağlamayın; iki tıklama iki gönderime dönüşebilir.
- İmzalı teslim durumlarının işlenmesi; mevcut ingress status olaylarını saklamaz.
- Onaylı şablonlar/hatırlatmalar, müşteri izinleri ve güncel Meta ücretleri.
- İçerik saklama/silme süresi, erişim denetimi, izleme ve altyapı istek sınırları.
- Embedded Signup'ın gerçek akışı, güvenli token yaşam döngüsü ve koparma işlemi.
- AI randevu asistanı ve kontrollü randevu araçları ayrı geliştirme aşamasıdır.

Yeni migration gerekmez; bu geliştirme mevcut 008'i kullanır. 008 hosted ortamda
kurulmadıysa sadece o dosya bir kez uygulanır, önceki tablolar tekrar oluşturulmaz.
Bu aşama 'yalnızca anahtar gir ve satışa çık' seviyesinde değildir: hesap beklemeden
test edilen entegrasyon temeli ve açık bir canlıya geçiş planıdır.

## Kaynaklar

- Meta örnek Tech Provider uygulaması ve ön koşulları:
  https://github.com/fbsamples/business-messaging-sample-tech-provider-app
- Meta Embedded Signup:
  https://www.postman.com/meta/whatsapp-business-platform/collection/du6gzjv/embedded-signup
- Meta Cloud API:
  https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api
