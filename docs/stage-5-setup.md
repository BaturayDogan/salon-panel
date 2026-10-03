# Aşama 5 — müşteri rehberi ve hizmet eşleştirme

Ön koşul: 001–004 migration dosyaları uygulanmış olmalı. Kullanıcı 004 için SQL başarısını ve blokların çalıştığını doğruladı.

## Kurulum

Supabase SQL Editor → New query: `supabase/migrations/202610030005_customers_and_assignments.sql` dosyasının tamamını bir kez çalıştırın. Başarı sonucu `Success. No rows returned` olmalıdır. Bu dosya mevcut müşteri/işletme kayıtlarını silmez; iki yeni tablo, izinler ve kayıt fonksiyonları ekler. Uzak projeye agent tarafından uygulanmadı.

Uygulamayı yenileyin. İşletme menüsüne Müşteriler ve Hizmet eşleştirme eklendi. Kurulum uygulanmadan bu sayfalar kurulum beklediğini açıkça gösterir.

## Kullanıcı kontrolü

1. Müşteriler → test amaçlı ad ve size ait bir telefon ekleyin. 05xx, 5xx, +90 ve 0090 yazımları aynı +90 numarasına çevrilir. Yabancı numara +ülke koduyla girilir. Bu yalnızca biçim kontrolüdür, numaranın sahipliği veya mesaj alabilmesi doğrulanmaz.
2. Yenileyin, kaydın kaldığını görün; ad veya telefonla arayın. Arama adres çubuğuna taşınmaz.
3. Aynı telefonu farklı yazımla eklemeyi deneyin; ikinci kayıt reddedilmeli. Pasif müşteriler de telefonlarını korur. Farklı işletmeler aynı telefonu kendi ayrı müşterileri olarak kaydedebilir.
4. Müşteriyi düzenleyin, pasife alın, pasif filtresinde bulun ve tekrar etkinleştirin.
5. Hizmet eşleştirme → aynı şubeden bir çalışan ve hizmet seçip kaydedin. Yinelenen çift reddedilmeli. Pasif kaydı listeden yeniden etkinleştirin.
6. İlgili çalışanı veya hizmeti pasife aldığınızda eşleştirme Kullanılamaz olarak görünmeli; tekrar aktifken kullanılabilir hale gelmeli. Pasif katalog kaydına bağlı eşleştirmeyi kapatabilirsiniz ancak yeniden açamazsınız.
7. Aynı kaydı iki sekmede açın; birinde kaydedip diğerinde farklı bir değişiklik yapınca eski sürüm uyarısı görünmeli.

Kontrol tamamlanınca GitHub Desktop'ta `.env.local` görünmediğini kontrol edip aşamayı commit edin; `Push origin` ile yükleyin. Önerilen mesaj: `Müşteri rehberi ve çalışan hizmet eşleştirmesi eklendi`.

## Kapsam ve sınırlar

- Müşteri ad/telefonu işletme sahibine özeldir. Manager/employee müşteri rehberini okuyamaz veya değiştiremez; ileride kendi randevusundaki gerekli müşteri bilgileri ayrı yetkiyle açılacak.
- Müşteriler işletmeye bağlıdır; şubeye bağlı olmayan rehberde işletme içinde tek telefon ilkesi uygulanır. Müşteri şube yetkileri henüz açılmadı.
- Hizmet eşleştirmesini sadece owner değiştirir; atanmış şube üyeleri kendi şubelerindeki eşleştirmeleri okuyabilir.
- Çalışana özel fiyat/süre yoktur; hizmet kataloğundaki süre ve fiyat geçerlidir. Bunlar tahsilat değildir.
- Randevu, ziyaret geçmişi, gelir, WhatsApp gönderimi veya pazarlama izni oluşturulmaz. Ek kişisel veri veya serbest not toplanmaz.
- Listeler 1.000 kayıtla sınırlıdır; fazlasında eksik liste sunmak yerine hata verir. Büyük müşteri rehberi için sunucu tarafı sayfalama sonraki ölçeklendirme işidir.
- Pasife alma silme değildir. Veri silme/saklama ve hukuki süreçler henüz tamamlanmadı.
- Telefon değiştirilmesi eski numarayı yeniden kullanılabilir yapar; kimlik birleştirme ve numara geçmişi bu aşamada yok.
- Randevu kaydı eklendiğinde aktif çalışan/hizmet/eşleştirme, süre, müsaitlik ve zaman blokları veritabanında aynı işlemde tekrar kontrol edilecek. Bu migration randevu çakışma korumasının yerine geçmez.
