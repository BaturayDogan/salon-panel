# Aşama 6 — manuel randevu ve günlük takvim

## Kurulum

001–005 kurulumları tamamlanmış olmalı. Kullanıcı 005 müşteri tekilliği, eşleştirme ve yenilemede kalıcılık kontrollerini başarılı bildirdi; önceki sürüm GitHub kontrolü de kullanıcı bildirimine göre yeşil.

Supabase SQL Editor'da **yeni, boş sorgu** açın. Yalnızca `supabase/migrations/202610040006_appointments.sql` dosyasının tamamını bir kez çalıştırın. İlk yeni tablo `public.appointments` olmalıdır. Önceki 004/005 dosyalarını tekrar çalıştırmayın. Başarı: `Success. No rows returned`.

Migration tümüyle transaction içindedir. Yeni randevu tablosu ve özel liste fiyatı snapshot'ı ekler. Eski saat/izin/blok komutlarını aynı imzayla sarmalayarak mevcut randevuları korur; eski girişler private şemaya taşınır ve istemci execute yetkileri kaldırılır. Önceki tablolardaki veriler silinmez. Uzak veritabanına agent tarafından uygulanmadı.

Paneli yenileyin → Takvim. Gün, şube, çalışan ve hizmeti seçip Göster'e basın. Form üzerinde kullanılan çalışanın/hizmetin adı görünür. Tüm çalışanlar seçiliyken yeni kayıt formu listedeki ilk aktif çalışanı kullanır; belirli kişiye kayıt için çalışan filtresini seçin. Tüm şubeler seçiliyken liste görüntülenir, yeni randevu için bir şube seçilmelidir.

## Canlı kabul

Gerçek müşteri yerine size ait bir test müşteri kaydı kullanın; hiçbir otomatik mesaj gönderilmez.

1. Şubenin ve çalışanın haftalık mesaisi, aktif hizmet eşleştirmesi ve aktif müşterisi olsun.
2. İleride bir gün seçin. Önerilen uygun saatlerden birine tıklayıp randevuyu kaydedin; takvimde başlangıç/bitiş ve müşteri görünmeli. Yenileyince korunmalı.
3. Aynı çalışan ve saate farklı bir randevu eklemeyi deneyin: reddedilmeli. Bir randevunun tam bitişinde başlayan sonraki randevu, mesai uygunsa kabul edilmeli.
4. Molaya, izne veya zaman bloğuna denk gelen ya da bunların üzerinden geçen randevu reddedilmeli. Çalışma planı eksikse öneri gelmemeli ve kayıt engellenmeli.
5. Mevcut randevunun Yönet bağlantısıyla başka uygun saate taşıyın. Önceki saat açılmalı. Dolu saate taşıma reddedildiğinde ilk kayıt korunmalı.
6. Dolu randevu saatine zaman bloğu/izin eklemeyi veya o saati mesai dışına çıkarmayı deneyin: uyarıyla reddedilmeli, eski program korunmalı. Önce randevuyu taşıyın veya iptal edin.
7. Yönet → iptal onay kutusu → Randevuyu iptal et. Kayıt İptal görünmeli ve saat yeniden seçilebilir olmalı.
8. İki sekmede aynı randevuyu açın. İlkinde değiştirip diğerinde eski sürümle farklı değişiklik yapınca uyarı gelmeli.
9. Hesabı bağlı çalışan yalnızca kendi randevularını görmeli; başkasının randevu ID'si/işletme URL'siyle erişememeli. Çalışan randevu oluşturamaz, taşıyamaz veya iptal edemez. Müşteri rehberine veya özel fiyat snapshot'ına erişemez.

## Sınırlar

- Günlük liste biçiminde takvim; haftalık sürükle-bırak yok.
- Bu aşamada durumlar Onaylı ve İptal. Tamamlandı, gelmedi, tahsilat ve gelir raporu sonraki aşama.
- Oluşturma ve saat taşıma yalnızca geleceğe yapılır. Başlamış randevu taşınamaz; owner iptal edebilir. İptal geri alınmaz; yeni uygun randevu oluşturulur.
- Taşıma aynı müşteri/çalışan/hizmet üzerinde tarih-saat değiştirir. Farklı çalışan veya hizmet için eski randevuyu iptal edip yenisini ekleyin.
- Süre, müşteri/hizmet adı ve liste fiyatı oluşturma anında saklanır; katalog değişince eski randevu değişmez. Liste fiyatı tahsilat değildir, employee okuyamaz. Telefon snapshot'ı alınmaz.
- Katalog/çalışanı pasife almak mevcut randevuyu otomatik iptal etmez; takvimden yönetilmelidir. Yeni kayıt/taşıma aktif kayıtlar gerektirir.
- Öneriler 15 dakika aralıkla; elle dakika girilebilir. Öneri rezervasyon değildir; kayıt anında tekrar kontrol edilir. Gün sonu/geceye taşan randevu yok.
- İstanbul saat dilimi. Şube ve çalışan planlarının kesişimi, izinler, bloklar ve mevcut randevular kontrol edilir. Bitiş saati diğer randevunun başlangıcına eşit olabilir.
- Şube bazında saat değişiklikleri ve rezervasyonlar ortak kilit sırası kullanır. Exclusion constraint eşzamanlı randevu çakışmasını ayrıca engeller. Tekrar aynı kimlikle gelirse aynı kayıt döner; audit çoğalmaz.
- Takvimde bloklar ayrı gösterilir. Molalar/izinler önerilen saat hesabında vardır; her mola ayrıca takvim kartı olarak gösterilmez.
- Listelerde 1.000 kayıt sınırı; aşıldığında sessiz eksik liste yerine hata. Canlı otomatik güncelleme yok, değişiklikler sonrası veya başka kullanıcının kaydı için yenileme gerekir.

## Doğrulama ve Git

Yerel PostgreSQL motorunda yetki, kayıt kuralları, exclusion constraint ve işlem geri alma testleri mevcut. `tests/postgres-races.sh`, boş `salon_test` adlı gerçek PostgreSQL üzerinde iki ayrı bağlantıyla randevu/randevu, aynı isteğin tekrarı ve her iki sırada blok/randevu yarışını sınar. Bilgisayarda PostgreSQL sunucusu/istemcisi olmadığından bu script burada çalıştırılamadı; yalnızca shell sözdizimi kontrol edildi. GitHub Actions'a `postgres-races` işi eklendi. Commit ve push sonrası **Project checks içindeki iki işin de** yeşil olması kontrol edilmeli. Bu iş gerçek Supabase JWT/API izolasyon testinin yerine geçmez.

Canlı kabul sonrası önerilen commit: `Manuel randevu takvimi ve çakışma koruması eklendi`.
