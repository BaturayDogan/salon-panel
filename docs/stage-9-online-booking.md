# Online randevu: işletme onayı

## Kurulum

Önceki 001–008 kurulumları bulunan Supabase projesinin SQL Editor ekranında yalnızca `supabase/migrations/202610100009_online_booking.sql` dosyasını bir kez çalıştırın. Eski migration dosyalarını tekrar çalıştırmayın. 009 henüz uzak veritabanına uygulanmadı.

İşletme sahibi olarak panelde **Online randevu** menüsünü açın. İlgili şubede yayımlanacak bilgileri okuyup onaylayın ve **Talep bağlantısını aç** düğmesine basın. Başlangıçta tüm bağlantılar kapalıdır. Bağlantı, işletme/şube adı, aktif hizmetlerin fiyat ve süresi, atanmış çalışan adları ve boş saatleri herkese açar; müşteri listesi ve mevcut randevu bilgileri yayımlanmaz.

`127.0.0.1` bağlantısı yalnızca uygulamanın çalıştığı bilgisayarda kullanılabilir. Gerçek müşterilere dağıtmak için HTTPS yayını ve doğru uygulama adresi gerekir.

## Akış ve kabul kontrolü

1. Bağlantıyı açın; hizmet, çalışan, gün ve boş saat seçerek bir deneme talebi bırakın. Ekranda **Talebiniz alındı** görünmeli.
2. Talep henüz takvime randevu veya hasılata gelir eklememeli. Bekleyen talepler saat ayırmaz.
3. İşletme sahibi panelinde talebi görün. Müşteriyle görüşüp hizmeti ve saati teyit ettikten sonra kutuyu işaretleyip **Onayla ve takvime ekle** düğmesine basın.
4. Takvimde randevuyu ve müşteri rehberinde kaydı kontrol edin. Aynı telefon mevcutsa yeni müşteri oluşturulmaz; mevcut müşterinin adı dışarıdan gelen adla değiştirilmez.
5. Aynı saate iki talep bırakıp birini onaylayın. İkincisinin onayı çakışma nedeniyle reddedilmeli. Mesai, mola, izin ve zaman blokları onay sırasında tekrar denetlenir.
6. Bir talebi reddedin; takvim ve gelir değişmemeli. Bağlantıyı kapatın; müşteri sayfası artık erişilememeli.

Talepler 24 saatten sonra veya başlangıç saati geçmişse onaylanamaz. Hizmet bilgisi değişmişse yeni talep gerekir. Talep ve onay işlemlerinin aynı kimlikle tekrar gönderilmesi çift kayıt oluşturmaz. Onaylı randevu dahi tahsilat kaydedilmeden hasılata girmez.

## Bu aşamanın sınırları

Telefon sahipliği OTP ile doğrulanmaz; işletme sahibinin iletişim teyidi gerekir. Otomatik SMS/WhatsApp/e-posta ve müşterinin çevrimiçi talep takibi yoktur. Talep başına ödeme alınmaz.

Veritabanı aynı şubeye 24 saatte en fazla 100, aynı telefona en fazla 3 talep kabul eder. Formda tuzak alan bulunur; bunlar genel kötüye kullanımı tek başına önlemez. İnternete açılmadan önce IP bazlı hız sınırı/CAPTCHA, işletmeye uygun gizlilik metni ve veri saklama/silme süreci tamamlanmalıdır.

Yerel testler gerçek Supabase kurulumu ve gerçek kullanıcı kabulünün yerini tutmaz. Gerçek PostgreSQL eşzamanlı onay testleri CI çalıştırması bekler.
