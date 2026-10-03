# Aşama 4 — çalışma saatleri, molalar ve izinler

## Etkinleştirme

İlk iki migration'ın uygulandığı mevcut **geliştirme** projesinde yalnızca `supabase/migrations/202610030003_working_hours.sql` dosyasının tamamını SQL Editor'de bir kez çalıştırın. Önceki migration'ları tekrar çalıştırmayın. Bu dosya yeni çalışma programı/izin tablolarını ve fonksiyonlarını ekler; mevcut kayıtları silmez/değiştirmez. Hata halinde satırları silerek tekrar çalıştırmayın; hata mesajını inceleyin.

`/workspace/<işletme kimliği>/hours` veya menüdeki **Çalışma saatleri**. Migration uygulanmadan bölüm “henüz etkinleştirilmedi” mesajı gösterir.

SQL Editor ile manuel uygulama CLI migration geçmişini güncellemez. 001/002/003 sürümleri CLI geçişinde uzlaştırılmalıdır.

## Kullanım

1. Şubeyi seçip **Şubenin saatleri** altında açık günleri ve saatleri girin. Hazır Pzt–Cmt 09:00–18:00 düğmesi yalnızca formu doldurur; **Programı kaydet** ayrıca gereklidir.
2. Mola için örneğin 09:00–12:00 ve 13:00–18:00 girin. En fazla dört sıralı/çakışmayan aralık; 00:00–23:59, aynı gün içinde. Gece yarısını geçen mesai desteklenmez.
3. Çalışanın adına tıklayıp onun haftalık mesaisini de kaydedin. Şube saatleri çalışana otomatik kopyalanmaz. Her iki program yoksa çalışma aralığı oluşmaz.
4. Çalışan seçiliyken **Günlük kontrol** belirli tarihte şube ve çalışan saatlerinin kesişimini gösterir. Molalar çıkarılır. Bu, randevu boşluğu veya rezervasyon kontrolü değildir.
5. **İstisna ekle** ile seçili şube için kapalı tarih veya seçili çalışan için izin oluşturun. Başlangıç/son gün dahildir, tam gün uygulanır. En fazla 366 gün; izin nedeni/sağlık bilgisi toplanmaz.
6. Mevcut istisnanın **Düzenle** bağlantısıyla tarihleri veya durumunu değiştirin. İptal edilen istisna yeniden etkinleştirilebilir; kayıt silinmez.

Saat dilimi Europe/Istanbul. Haftanın başlangıcı Pazartesi (ISO 1), bitişi Pazar (7). Program tüm haftalara uygulanır; tarih istisnaları daha önceliklidir. Haftalık planların ileri tarihli sürümleri ve yarım günlük izinler sonraki kapsamdır.

## Yetki ve bütünlük

Yalnızca owner program/izin kaydeder. Diğer roller erişebildikleri şubenin programlarını/izin tarihlerini okur. Çalışan-şube-işletme bağlantısı RPC'de kontrol edilir. İstemciden gelen ID, yetki kanıtı değildir. Doğrudan DML yok; RLS etkin; SQL fonksiyonlarında sabit search_path kullanılır.

JSON planı veritabanında da kontrol edilir: yedi gün, doğru sıra, pozitif süre, sıralı/çakışmayan aralıklar, en fazla dört aralık. Sürüm kontrolü eski formların yeni bilgileri ezmesini önler; tam tekrar ikinci kayıt/audit oluşturmaz. Yazma ve audit tek transaction'dır. Program ve izin değişiklikleri için advisory lock kullanılır. İşlem yarışı testleri gerçek çok bağlantılı PostgreSQL üzerinde ayrıca yapılacak.

Aktif olmayan çalışan/şube için mesai hesaplanmaz ve bu arayüz üzerinden yeni program/izin yazılmaz. Eski izin kayıtları korunur; düzenlemek gerekiyorsa önce ilgili kayıt yeniden aktif olmalıdır. Saat kayıtları ve istisnaları rezervasyon anında ayrıca denetleyecek randevu yazma fonksiyonu henüz yoktur.

## Canlı kabul testi

- Şube Pazartesi 09:00–12:00 / 13:00–18:00, çalışan 10:00–14:00 / 15:00–19:00: Pazartesi kontrolde **10:00–12:00, 13:00–14:00, 15:00–18:00** görünmeli.
- Kapalı gün veya kaydedilmemiş çalışan programı: çalışma aralığı yok.
- Çalışana o Pazartesi izin ekle: aralık yok. İzni iptal et: aralıklar geri gelir.
- Aynı tarihte şubeye kapanış ekle: tüm çalışanlar için aralık yok.
- Çakışan saatler veya ters tarih aralığı: hata; veritabanı değişmemeli.
- İki sekmede aynı programın farklı değişiklikleri: ikinci eski sürüm kaydı çakışma mesajı vermeli.
- Yenileme/yeniden girişte kayıtların korunması; telefon boyutunda form kullanılabilirliği.

Yerel 40 test geçti. Hosted üçüncü migration ve gerçek oturumlu işlev testi henüz bekliyor. Örnek verilerle gerçek sayfa bileşenlerinden üretilmiş statik görsel test, canlı Supabase veya etkileşim testi sayılmaz.

Önceki sürüm kaynak arşivi `work/before-stage-4.tar.gz` altında; `.env.local` dahil edilmedi. Canlı kabul sonrasında GitHub Desktop'ta commit mesajı: `Çalışma saatleri ve izin yönetimi eklendi`, ardından Push origin.
