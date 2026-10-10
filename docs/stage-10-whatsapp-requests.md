# Ortak randevu talepleri ve WhatsApp bildirim kuyruğu

## Kurulum

009 daha önce başarıyla uygulandıysa Supabase SQL Editor'da yalnızca
`supabase/migrations/202610100010_whatsapp_booking_requests.sql` dosyasını bir kez
çalıştırın. Önceki dosyaları yeniden çalıştırmayın. Ardından paneli yenileyin.
Mevcut web talepleri korunur; menü adı **Randevu talepleri** olur.

## Bu aşamada tamamlananlar

- Web ve WhatsApp kaynakları aynı talep listesinde etiketlenir. Web bağlantısını
  açmak WhatsApp için zorunlu değildir; WhatsApp talepleri kapalı web sayfasıyla da çalışır.
- Güvenilir sunucu işlemi, imzası doğrulanarak kaydedilmiş WhatsApp mesajından
  işletme/şube/telefonu belirler. Tarayıcı veya model bunları seçemez.
- `submit_whatsapp_booking_request` yalnızca service_role tarafından çağrılabilir.
  Müşterinin son hizmet/saat/fiyat teyidini temsil eden inbox kaydı kullanılmalı;
  aynı mesaj aynı talebi oluşturur. Değişmiş tekrar reddedilir. Müşteri teyidi
  alınmadan çağrılmamalıdır. Bu RPC serbest metni yorumlayan sohbet motoru değildir.
- WhatsApp mesajından gelen numara için web formundaki telefonla arama kutusu gerekmez;
  randevu yine yalnızca işletme sahibi onayıyla takvime yazılır. Mesai, blok,
  çalışan/hizmet eşleştirmesi, fiyat, süre ve çakışma kontrolleri korunur.
- Talep alındı / onaylandı / reddedildi bildirimleri karar ile aynı veritabanı
  işleminde tekilleştirilmiş kuyruğa eklenir. Çakışıp başarısız olan onay, onay mesajı üretmez.
- Panel kuyruk durumunu gösterir. `accepted` yalnızca Meta API kabulüdür, teslim
  edildi anlamına gelmez. Sonucu belirsiz gönderim otomatik tekrarlanmaz.
- Kapalı kanal, süresi dolmuş yanıt penceresi ve artık geçerli olmayan bekleyen/onaylı
  randevu bildirimi gönderilmez. Yanıt penceresi dışında onaylı şablon gerekir;
  şablon gönderimi bu aşamada eklenmedi.

## Gönderim servisi

`POST /api/internal/whatsapp-dispatch` yalnızca en az 32 karakterlik sunucu
`WHATSAPP_DISPATCH_SECRET` ile `Authorization: Bearer ...` başlığı kullanılarak
çağrılır. Anahtar URL'ye yazılmaz ve tarayıcıya gönderilmez. Uç nokta
`WHATSAPP_SENDING_ENABLED=true` yapılmadıkça kapalıdır. Gerçek anahtar girilmedi,
ayar açılmadı ve mesaj gönderilmedi.

Canlı kurulumda güvenilir zamanlayıcı bu uç noktayı periyodik çağırmalıdır;
bu depoda zamanlayıcı kurulmuş değildir. Her çağrı en fazla beş kaydı işler.
Aynı kuyruk kaydını iki işçi alamaz. Gönderim sırasında kesilen iş beş dakika
sonra `unknown` olur; manuel kontrol olmadan yeniden kuyruğa alınmaz.
Meta token'ı, kanal eşleşmeleri, uygulama secret'ı ve Supabase secret'ı yalnızca
sunucu gizli ayarlarında tutulur.

## Hâlâ tamamlanması gerekenler

- Gelen mesajla hizmet/çalışan/tarih/saat seçtiren, müşteri teyidini kaydeden
  kalıcı sohbet akışı. Şu anda webhook mesajı saklar; kendiliğinden randevu talebi oluşturmaz.
- Gerçek dükkânın yetkilendirilmiş Meta bağlantısı ve iki işletmeli canlı kabul.
- Gönderim zamanlayıcısı, teslim/okundu/hata webhook'larının kalıcı işlenmesi,
  onaylı şablonlar ve müşteriye randevu değişikliği/iptal bildirimleri.
- Canlı altyapıda hız sınırı, izleme, gizlilik ve saklama/silme süreçleri.

## Doğrulama

Yerel PGlite testleri gerçek migration'ları çalıştırır: yetki/tenant ayrımı,
web sayfası olmadan WhatsApp talebi, numaranın inbox'tan alınması, çift talep ve
çift onay engeli, onayda çakışma, atomik bildirim, kapalı kanal, yanıt penceresi,
tek claim ve yarım kalan işin yeniden gönderilmemesi sınanır. Gönderici ve
HTTP yetkilendirme testleri sahte taşıyıcı kullanır; gerçek Meta kabulü değildir.
