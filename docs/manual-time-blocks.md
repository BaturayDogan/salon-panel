# Manuel zaman blokları — gelirden bağımsız kapalı zaman

## Kurulum

İlk üç migration uygulanmış geliştirme projesinde yalnızca `supabase/migrations/202610030004_manual_time_blocks.sql` dosyasını SQL Editor'de bir kez çalıştırın. Önceki migration'ları tekrar çalıştırmayın. Dosya yeni zaman blokları/hesap bağlantısı tablolarını ekler ve çalışma aralığı hesaplamasını genişletir. Mevcut program, izin, çalışan ve hizmet kayıtlarını silmez.

Önceki `get_working_intervals` fonksiyonu private şemaya taşınır; aynı public imzayla yeni SECURITY INVOKER fonksiyon, mevcut program/izin sonucundan blokların birleşimini çıkarır. Dış istemciler aynı public RPC'yi kullanır. Private şema Data API'ye eklenmemelidir. Manuel SQL Editor uygulamasının CLI migration geçmişi sonradan uzlaştırılmalıdır.

## Kullanım

Menü: **Zaman blokları** (`/workspace/<işletme>/blocks`). Şubeyi, çalışanı ve günü seçin. Yeni blokta 15/30/60 dakika kısayolu İstanbul saatine göre formu doldurur; **Zamanı kapat** düğmesi veritabanına kaydeder. Tarih/saat elle de seçilebilir. Kategoriler yemek, acil durum, kişisel zaman ve diğer; serbest metin veya hassas neden toplanmaz.

Bir bloğu erken bitirmek için Düzenle'de bitiş saatini değiştirin; tamamen kaldırmak için durumunu **İptal edildi / açık** yapın. Kayıt fiziksel olarak silinmez. Blok geçmişi ve audit korunur. Aynı gün içinde 00:00–23:59 aralıkları desteklenir; gece yarısını geçen süre iki güne bölünmelidir. Birbirine değen veya üst üste gelen blokların birleşimi müsaitlikten yalnızca bir kez çıkarılır. Program dışı blok saatleri programı genişletmez.

Blok tablosunda müşteri, hizmet, fiyat, tahsilat veya ödeme alanı yoktur. Blok, randevu ya da hasılat kaydı değildir. Gelecekteki takvim bunu ayrı renkte/type=block olarak göstermeli; randevu/hizmet sayısı ve gelir raporları bu tabloyu toplamamalıdır. Gerçek takvim/randevu/gelir modülü henüz geliştirilmedi.

## Çalışanın kendi hesabıyla kullanması

1. Owner, ilgili çalışanın Zaman blokları ekranındaki **Bağlantı kodu oluştur** düğmesine basar. Kodu paylaşacağı hesabın şubesindeki verileri görüntüleme ve kendi bloklarını yönetme yetkisi alacağı ekranda belirtilir.
2. Kod yalnızca o çalışanla paylaşılır. 30 dakika geçerli ve tek kullanımlıktır; yeni kod önceki kullanılmamış kodu iptal eder. Kod URL'ye, audit'e veya loga yazılmaz; DB'de yalnızca SHA-256 özeti tutulur.
3. Çalışan kendi doğrulanmış hesabıyla giriş yapar. Henüz işletmesi yoksa onboarding sayfasındaki **işletme sahibinin bağlantı kodunu girin** bağlantısını kullanır veya `/team/join` adresine gider. Kendi işletmesini oluşturması gerekmez.
4. Kodu kabul edince profil-hesap eşleştirmesi, employee üyeliği (üyelik yoksa) ve gerekli şube erişimi atomik oluşturulur. Mevcut üyeliğin rolü yükseltilmez. Hesap/şube yetkisi veya çalışan aktif değilse blok yazamaz. Manager rolü tek başına başkalarının bloklarını değiştirme yetkisi vermez; owner tüm çalışanların bloklarını yönetir.
5. Başka çalışanın UUID'sini URL veya API'de değiştirmek yazma izni sağlamaz. Bağlantı tablosu istemciden doğrudan değiştirilemez.

Mevcut Supabase varsayılan SMTP kısıtı sürüyor: gerçek ikinci çalışan hesabı için izinli ekip e-postası veya özel SMTP gerekir. Kod, e-posta doğrulamasını atlamaz. Hesap bağlantılarını yeniden atama/üyelik yönetim ekranı bu değişikliğin kapsamı dışında; mevcut bağlantıya yeni kod üretimi engellenir. Yetki iptali, aktif business_members/member_location_access kurallarını anında uygular. İptal edilmiş üyelik kodla tekrar etkinleştirilemez.

## Kabul testi

- Mesaisi açık çalışana 14:00–14:30 blok ekleyin: aralık bölünmeli; Çalışma saatleri > Günlük kontrol de aynı sonucu göstermeli.
- İkinci blok 14:15–14:45: toplam kapalı süre 14:00–14:45 olmalı, iki kez düşülmemeli.
- İlk bloğu iptal edin: yalnızca ikinci blok geçerli kalmalı. İkincisini de iptal edin: saatler geri gelmeli.
- Yanlış/ters saatler reddedilmeli. Aynı isteğin tekrarı çift kayıt/audit oluşturmamalı.
- Çalışan hesabı kendi profilini değiştirebilmeli, başka profil veya başka işletmeyi değiştirememeli.
- Kullanılmış/süresi dolmuş kod reddedilmeli; yeni kod eski kullanılmamış kodu geçersiz kılmalı.

Yerel PostgreSQL testleri ile bunlar doğrulanır; gerçek JWT/Auth/tarayıcı ve çok bağlantılı eşzamanlılık kabulü ayrıca yapılmalıdır. Booking henüz yok: gelecekte randevu yazma fonksiyonu, `availability:<employee uuid>` advisory lock'ını paylaşmalı ve işlem içinde program/izin/blok/çakışma kontrolünü tekrar yapmalıdır. Mevcut bir randevuyla çatışan bloğun müşteriyi otomatik iptal etmemesi ve ayrıca uyarılması, randevu modülünün kabul şartıdır.

Önceki kaynak kopyası `work/before-manual-blocks.tar.gz` altında. Canlı kabul sonrası commit önerisi: `Gelirden bağımsız manuel zaman blokları eklendi`.
