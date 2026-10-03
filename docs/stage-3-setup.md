# Çalışan ve hizmet yönetimi — geliştirme kurulumu

## Ön koşul ve kurulum

İlk işletme migration'ı zaten uygulanmış olmalı. Aynı boş olmayan geliştirme projesinde **yalnızca** `supabase/migrations/202610030002_employees_and_services.sql` dosyasının tamamını SQL Editor'de bir kez çalıştırın. İlk migration'ı veya test dosyasını yeniden çalıştırmayın. Bu ek migration iki tablo, RLS politikaları ve kontrollü kayıt fonksiyonu ekler; mevcut veriyi silmez/değiştirmez. İsim çakışması hatasında satır silerek devam etmeyin.

Manuel SQL Editor uygulaması Supabase CLI migration geçmişini güncellemez. Sonraki CLI geçişinde uygulanan 001 ve 002 sürümlerinin migration geçmişi ayrıca uzlaştırılmalıdır.

Sayfa: `/workspace/<işletme kimliği>/employees` veya `/services`. Genel bakış sayfasında iki bağlantı bulunur. Migration olmadan bu sayfalar kurulumun henüz etkinleştirilmediğini belirtir; gerçek kayıt gibi demo veri göstermez.

## Kapsam ve kararlar

- Çalışan: ad, şube, aktif/pasif durumu. Bir çalışan profili otomatik Auth hesabı veya üyelik oluşturmaz.
- Hizmet: ad, şube, süre (5–480 dakika), liste fiyatı (0–100.000 TL), aktif/pasif durumu.
- Fiyat kuruş olarak integer saklanır. `450,50` → `45050`; ondalık yuvarlama ve bilimsel gösterim kabul edilmez.
- İşletme sahibi tüm şubelerde değişiklik yapar. Manager ve employee, yalnızca erişebildikleri şubenin kataloğunu okur. Yetki hem sunucuda hem SQL fonksiyonunda kontrol edilir.
- Kayıt şubesi sonradan değişmez; ileride randevu referanslarının şubeler arası taşınması ayrı iş kuralı gerektirir.
- Silme yok; pasife alma/yeniden aktifleştirme var. Çalışan-hizmet ataması, mesai, davet, takvim ve rezervasyon bu aşamanın kapsamı dışında.
- Tüm yazmalar dar kapsamlı RPC'den geçer. Doğrudan DML yetkisi yok. Audit ile kayıt aynı transaction'da tamamlanır.
- İstemcinin ürettiği kayıt UUID'si ve sürüm numarası tam tekrarları zararsız kılar. Aynı sürümle farklı değişiklik yapılırsa çakışma hatası döner. Advisory transaction lock aynı kaydın eşzamanlı komutlarını sıraya alır.
- Liste arama/şube/durum filtreleri sunucuda yapılır. 1000 üstü erişilebilir kayıt sessizce kesilmez; hata durumuna geçilir. Mevcut MVP için sayfalama ertelendi.

## Manuel kabul testi (migration sonrasında)

1. Owner olarak Çalışanlar'a girin; bir test çalışanı ekleyin. Yenilemede kalmalı.
2. Düzenle ile adı değiştirin, pasife alın. Pasif filtresinde göründüğünü doğrulayın, tekrar aktifleştirin.
3. Hizmetler'de `Saç kesimi`, `30` dakika, `450,50` TL ekleyin. Fiyatın aynı kaldığını doğrulayın.
4. Süre/fiyat değiştirin; arama ve şube/durum filtrelerini deneyin.
5. Aynı kaydı iki sekmede açın. Birinde değişiklik kaydedin. Diğer sekmede farklı değişiklik kaydetmeye çalışın: yenileme isteyen çakışma mesajı görünmeli.
6. Mobil genişlikte listeler ve form kullanılabilir olmalı.
7. Bağlantı kesildiğinde başarı mesajı gösterilmemeli. Tekrarlanan aynı istek ikinci kayıt/audit oluşturmamalı.

Ayrı üyeliklerle hosted A/B izolasyonu ve rol testleri, gerçek çok bağlantılı eşzamanlılık ve mobil görsel kabul ayrıca yapılacak. Yerel PGlite testleri bunların yerine geçtiği iddiası taşımaz.

## Geri dönüş

Değişiklik öncesi kaynak kopyası `work/before-stage-3.tar.gz` altında. Veriler oluştuğunda tabloları silerek geri dönüş yapmayın; önce kaynak sürümüne dönüp veri koruyan düzeltme migration'ı hazırlayın. Çalışan aşamada Git commit alın; `.env.local` commit dışında kalmalı.
