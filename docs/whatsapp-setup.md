# WhatsApp — yalnızca test mesajı alma aşaması

**10 Ekim 2026 güncellemesi:** Bağlantı dükkân sahibinin kendi hesabıyla satış/pilot
aşamasında kurulacak. [Güncel model ve kalan işler](whatsapp-shop-onboarding.md).
Bu belge ilk 008 mesaj alma kurulumunu anlatır; yeni Meta test hesabı açmak için
tekrar tekrar deneme yapılması gerekmez. Hesaba özel doğrulama engelleri ayrıca ele alınır.

Bu aşama imzalı gelen mesajı kalıcı olarak kaydeder. AI, yanıt gönderme, müşteri kaydı, randevu yazma, medya indirme veya hatırlatma yapmaz. Sadece test hesabı ve kişisel test mesajları kullanın; gerçek müşterileri bağlama aşaması değildir.

## Şimdi yapılabilecekler

1. Supabase geliştirme projesinde SQL Editor → **yeni sorgu** açın.
2. Yalnızca `supabase/migrations/202610070008_whatsapp_inbox.sql` dosyasının tamamını bir kez çalıştırın. Eski migration dosyalarını tekrar çalıştırmayın.
3. Panelde WhatsApp menüsünü açın. “WhatsApp bağlantısı henüz açılmadı” ve boş gelen mesaj listesi beklenir. Bu, Meta bağlantısının kurulduğu anlamına gelmez.

## Meta hesabı hazır değilse

[Meta Developers](https://developers.facebook.com/) üzerinden hesabınıza giriş yapın. WhatsApp kullanımını destekleyen bir uygulama oluşturup WhatsApp kurulum bölümüne ilerleyin. Meta'nın uygulama panelinde sağladığı test numarasıyla başlayın. Kurulum akışı hesap türüne göre değişebilir; sıradaki ekran üzerinden devam edebiliriz. Uygulama oluştururken gerçek işletmenin çalışan numarasını taşımanız gerekmez.

[Meta başlangıç belgesi](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started).

Bize gerekenler: uygulama, test WhatsApp Business Account ID (WABA ID), test Phone Number ID. Son ikisi telefon numarasının kendisi değildir. Bunlar gizli erişim anahtarı değildir; App Secret, access token ve Supabase secret key ise gizlidir. Gizli değerleri sohbete, GitHub'a veya ekran görüntülerine eklemeyin.

## Bir sonraki bağlantı adımı

Meta webhook için dışarıdan erişilebilir HTTPS adresi gerektirir. `127.0.0.1` Meta sunucularından erişilemez. Staging veya geçici test adresi ayrıca hazırlanmalı; bu aşamada yayınlama/tünel açma yapılmadı. Gerçek müşteri uygulamasını doğrudan yayınlamayın.

Sunucu ortamında (yerelde Git dışındaki `.env.local`; staging'de sunucunun secret ayarları):

- `WHATSAPP_WEBHOOK_ENABLED=false`: tüm kurulum bitene kadar kapalı tutun.
- `WHATSAPP_VERIFY_TOKEN`: en az 32 karakterlik rastgele doğrulama değeri; aynı değer Meta webhook kurulumunda kullanılır.
- `META_APP_SECRET`: Meta uygulamasının gizli anahtarı. Access token ile karıştırmayın.
- `SUPABASE_SECRET_KEY`: ayrı geliştirme projesinin sunucu secret/service-role anahtarı. Bu anahtar yüksek yetkilidir; hiçbir `NEXT_PUBLIC_` alanına konmaz. Mevcut publishable key yerine yazılmaz. Yalnızca webhook sunucu modülü kullanır.

Henüz bu değerlerin hiçbirini üretmedik, değiştirmedik veya kullanıcıdan almadık. Meta access token mesaj ALMA için kullanılmıyor; gönderme sonraki aşamadır.

## Numara–işletme eşleştirmesi

Bir numaranın hangi işletmeye ait olduğu yalnızca doğrulanmış operatör eşleştirmesiyle belirlenir. Tarayıcıdan numara ID'si girerek bağlama yetkisi verilmedi. Meta panelindeki WABA/Phone Number ID sahipliği doğrulandıktan sonra operatör, geliştirme DB'sine `whatsapp_channels` kaydı ekler. `organization_id`, `location_id`, `waba_id`, `phone_number_id` birlikte kontrol edilir; kayıt başlangıçta pasiftir. Bu kontrol yapılmadan `active=true` yapmayın.

Endpoint: `/api/webhooks/whatsapp`. Doğrulama isteği GET, mesaj bildirimi POST. Meta'da `messages` aboneliği kullanılacak. Doğrulama GET isteğinin başarılı olması mesaj alımının çalıştığını tek başına kanıtlamaz.

## Kabul kontrolü (Meta ve test adresi hazır olduğunda)

1. 008 kuruldu, test numarası doğrulandı/eşleştirildi ve sunucu ayarları tamamlandıktan sonra etkinleştirin.
2. Meta'da webhook doğrulamasını tamamlayın; test numarasına kişisel test mesajı gönderin.
3. WhatsApp panelini yenileyin; metin ve gönderici yalnızca doğru işletmenin owner hesabında görünmeli.
4. Aynı webhook yeniden gönderildiğinde ikinci kayıt oluşmamalı. Farklı içeriğin aynı mesaj kimliğiyle gelmesi eski kaydı değiştirmemeli.
5. Hatalı imza 401; kurulum kapalıyken 503; DB hatası/eşlenmeyen numara 503 olmalı. Başarılı mesaj kaydı tamamlanmadan 200 verilmez. Teslim durum bildirimleri bu aşamada yan etkisiz 200 alır.
6. Medya indirilmez. Metin dışı olay için yalnızca tür/gönderici/mesaj kimliği/zaman kaydedilir.

Yerel testler gerçek Meta bağlantısını doğrulamaz. Test verileri RLS altında kalıcı saklanır; otomatik silme/retention, iş kuyruğu tüketimi, dead-letter/izleme, altyapı rate limiting ve outbox bu aşamada yok. Gerçek müşterili üretim öncesinde bu işler, iki gerçek hesapla izolasyon ve staging kabulü tamamlanmalı. Replay koruması kanal+Meta mesaj ID'si tekilliğine dayanır; geç teslim edilen mesajlar sırf eski olduğu için düşürülmez.

## Teknik kaynaklar

- [Meta webhook imza/doğrulama açıklaması](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/api-reference/webhooks/start/) (SDK arşivlenmiş; paket kurulmadı, protokol açıklaması için kullanıldı).
- [Meta WhatsApp payload referansı](https://www.postman.com/meta/whatsapp-business-platform/folder/tduohwq/webhook-payload-reference).
