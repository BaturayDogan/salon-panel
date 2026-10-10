# WhatsApp randevu sohbeti — ilk sürüm

## Kurulum

010 daha önce başarıyla uygulandıysa yalnızca
`supabase/migrations/202610100011_whatsapp_conversations.sql` dosyasını Supabase SQL
Editor'da bir kez çalıştırın. Eski dosyaları tekrar çalıştırmayın. Bu güncelleme
panelde yeni ekran açmaz; sohbet durumunu, mesaj işleme sırasını ve yanıt kuyruğunu
ekler. Varsayılan olarak hiçbir işletmede otomasyon açılmaz.

## Müşterinin akışı

RANDEVU → hizmet numarası → çalışan numarası → gün → saat numarası → ad soyad →
özetteki ONAY kodu. Kod doğrulanınca talep işletme onayına bırakılır. Onay kodu
randevuyu kesinleştirmez. İşletme onayı aynı Randevu talepleri ekranındadır.

- Menülerin her sayfasında sekiz seçenek vardır; SONRAKİ / ÖNCEKİ ile gezinilir.
- Tarihler BUGÜN, YARIN veya GG.AA.YYYY; saatler Türkiye saatidir.
- MENÜ başa döner. İPTAL yalnızca taslağı kapatır; mevcut talep/randevuyu iptal etmez.
- YETKİLİ / İNSAN, otomatik adımları durdurur. Mesaj işletmenin mevcut WhatsApp
  gelen kutusunda kalır. Sistem bir çalışanın ne zaman cevap vereceğini vaat etmez.
- İlk sürüm numaralı, kurallı seçimlerdir; serbest konuşmayı yorumlayan AI değildir.
  Ses/görsel anlaşılmaz; metinle devam edilmesi istenir.
- 30 dakika hareketsiz kalan taslak sıfırlanır. Yeni katalog/fiyat/süre veya dolmuş
  saat için tekrar seçim gerekir. Talep kaydında uygunluk tekrar kontrol edilir.

## Kalıcılık ve güvenli tekrar

Gelen imzalı mesaj önce inbox'a kaydedilir. Zamanlayıcı en eski uygun mesajı alır;
aynı müşterinin önceki mesajı bitmeden sonraki ilerlemez. Tek claim token'ı ve
sürüm kontrolü kullanılır. Bir dakika yarım kalan iş yeni token ile geri alınabilir;
eski işçi commit edemez. Talep, yeni sohbet durumu ve yanıt kaydı aynı işlemde
kalıcılaşır. Yanıt gönderimi ayrı kuyruktadır; belirsiz gönderim otomatik tekrarlanmaz.
Eski bir sohbet adımına ait henüz gönderilmemiş yanıtlar geçersizleşir.

İşçi katalog ve saatleri inbox'taki kanaldan türetir. Müşteri veya model tenant,
alıcı telefon veya fiyat yetkisi belirleyemez. Talep oluşturma sırasında DB ayrıca
saklanan özet kodunu müşterinin gerçek gelen mesajıyla karşılaştırır. Telefon
sahipliği SMS ile değil WhatsApp mesaj kaynağıyla ilişkilendirilir; bu resmî kimlik
doğrulaması değildir.

## Canlı bağlantı sırasında

Önce dükkâna ait doğrulanmış kanal ve Meta yetkilendirmesi, HTTPS webhook,
sunucu secret'ları ve kontrollü canlı gönderim testleri tamamlanmalı.
Doğrulanmış kanal için yalnızca güvenilir operatör/service_role
`configure_whatsapp_automation(channel_id, true)` çağırır. Fonksiyon açılış
anından eski bekleyen mesajları yok sayar; önceden gelen mesajlara sürpriz yanıt
göndermez. Kapatmak için aynı işleme false verilir.

Sunucuda `WHATSAPP_AUTOMATION_ENABLED=true` ile sohbet işçisi,
`WHATSAPP_SENDING_ENABLED=true` ile gönderim açılır. İkisi de örnek ayarlarda false.
`POST /api/internal/whatsapp-dispatch` güvenilir zamanlayıcı tarafından önceki
kurulumdaki bearer secret ile çağrılır. İşçi çağrı başına üç gelen mesaj, iki sohbet
yanıtı ve iki karar bildirimi işler. Gönderim zamanlayıcısı bu depoda kurulmuş değildir.
Uzun bir çağrının kesilmesi halinde kalıcı kuyruklar ve lease'ler kurtarma sağlar.

## Henüz yapılmayanlar

Gerçek Meta hesabı bağlanmadı; mesaj gönderilmedi. İki işletmeyle canlı kabul,
zamanlayıcı kurulumu, teslim/okundu/hata webhook takibi, 24 saat sonrası onaylı
şablonlar, randevu değişikliği/iptal sohbeti ve canlı operasyonun hız sınırı,
gizlilik/saklama/izleme düzenlemeleri tamamlanmalı. Bu migration tek başına
WhatsApp'ı kullanıma açmaz.
