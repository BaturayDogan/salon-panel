# Aşama 7 — hizmet sonucu, tahsilat ve hasılat

## Kurulum

Kullanıcı 006 randevu oluşturma, görüntüleme, iptal ve aynı saate yeniden kayıt kontrollerinin başarılı olduğunu bildirdi. Sonraki GitHub kontrolü için de onay verdi.

Supabase SQL Editor → **New query / boş sorgu**. Yalnızca `supabase/migrations/202610040007_payments.sql` dosyasının tamamını bir kez çalıştırın. Önceki 006 veya diğer dosyaları yeniden çalıştırmayın. Başarı: `Success. No rows returned`.

Migration yeni transactions tablosunu, düzeltme geçmişini ve owner-only fonksiyonları ekler. Randevu durumlarına completed/no_show ekler ve çakışma kuralını tamamlanmış randevunun kalan planlı süresini de koruyacak şekilde günceller. Eski kayıtlar silinmez. Bu dosya agent tarafından uzak veritabanına uygulanmadı.

## Kullanım ve kabul testi

1. Paneli yenileyin → Takvim → başlangıç saati gelmiş bir test randevusunda **Yönet**. **Hizmet sonucu → Tamamlandı** seçip onay kutusunu işaretleyerek kaydedin. Başlamamış randevu kapatılamaz; başlangıç saati geçince sayfayı yenileyin.
2. Kaydın Tamamlandı / Tahsilat bekliyor olduğunu görün. Bu noktada hasılat artmamalı.
3. **Alınan ücreti kaydet** formuna örneğin test için `450,50`, Nakit girip onaylayın. Bu işlem karttan para çekmez veya banka/POS'a bağlanmaz. Canlı gerçek kayıt yerine test müşterisini kullanın.
4. **Hasılat** bölümünde bugünün toplamı 450,50 TL artmalı; nakit ve ilgili çalışan/hizmet toplamları aynı artışı göstermeli. Yenileyince kayıt korunmalı. Randevu dün olsa bile bugün kaydedilen tahsilat bugüne yazılır.
5. Tahsilatın **İncele / düzelt** bağlantısıyla `475,25`, Kart olarak düzeltin; nedeni ve onayı seçin. Toplam 925,75 değil **475,25 TL** olmalı. İlk kayıt tarihi korunur; önceki değer özel geçmiş tablosuna kaydolur.
6. Başlangıcı geçmiş başka test randevusunu **Gelmedi** yapın. Hasılat artmamalı; tahsilat formu açılmamalı. Aynı kural iptal ve zaman blokları için geçerlidir.
7. Aynı tahsilatı iki sekmede açıp birinde değiştirin; diğerinden farklı tutarla kaydetmek eski sürüm uyarısı vermeli. İsteği tekrar göndermek ikinci tahsilat oluşturmamalı.
8. Çalışan/yönetici hesabı Hasılat sayfasında yetki mesajı görmeli. API üzerinden transactions, report ve fiyat fonksiyonu da kapalıdır. Çalışan kendi randevusunun sonucunu görebilir ama tahsilat bilgilerini göremez.

## Kararlar ve sınırlar

- Yalnızca owner durum ve tahsilat değiştirir. Tamamlandı ve Gelmedi kapalı sonuçlardır; bu aşamada tekrar onaylıya döndürme yok. Sonucu kaydetmeden açık onay kutusu gerekir.
- Hizmet tamamlanması ve tahsilat ayrı işlemlerdir. Ücret alınmadıysa ödeme formu kaydedilmez. Sıfır tutar ücretsiz hizmet olarak kaydedilebilir; işlem sayısına girer, toplama sıfır ekler.
- Her tamamlanmış randevuya tek toplam tahsilat kaydı vardır. Kısmi ödeme, birden fazla ödeme yöntemi, kapora, iade/ödeme silme veya banka doğrulaması yok. Yanlış tutar/yöntem düzeltmesi, iade değildir.
- Gerçekte alınan tutar 0–100.000 TL; kuruş tamsayı. Liste fiyatından bağımsızdır. Randevu anındaki eski liste fiyatı korunarak yalnızca owner'a gösterilir.
- Hasılatın günü sunucunun kaydettiği tahsilat zamanına göre, Europe/Istanbul sınırlarıyla belirlenir. Geri tarihli ödeme girişi yok. Geçmiş bir tahsilatın tutar/yöntem düzeltmesi ilk kayıt gününün raporunu değiştirir; düzeltme tarihini tahsilat tarihi olarak kullanmaz.
- Günlük ve seçili ay toplamı, günlük ödeme yöntemi/çalışan/hizmet kırılımları ve ortalama işlem gösterilir. Rapor tüm işletmeyi kapsar; şube filtresi yok. Katalog adı değişirse hizmet snapshot adları ayrı rapor satırlarında görünebilir.
- Hasılat kayıtlara dayanır; muhasebe/vergi raporu veya banka bakiyesi değildir.
- Tamamlandı erken işaretlense de planlanan bitişe kadar saat dolu tutulur. Gelmedi kalan aralığı açar. Saat/izin/blok değişiklikleri tamamlanan hizmetin geçmişini değiştirmez.
- Günlük işlem listesi 1.000 kaydı geçerse hata verir; sessiz eksik liste veya eksik toplam sunulmaz. Rapor toplamları veritabanında hesaplanır. Yenileme gerekir; canlı bildirim yok.
- Eski tutar/yöntem, sürüm, düzelten kişi ve neden private geçmişte korunur. Geçmiş listeleme UI'ı henüz yok; genel audit loguna tutar veya müşteri adı yazılmaz.

## Test ve Git

Yerel testler durum geçişi, eksik tahsilat, mükerrer kayıt, düzeltme/geçmiş/rollback, İstanbul gün sınırları, tenant/rol yetkileri ve tutar hassasiyetini kapsar. GitHub `postgres-races` scriptine farklı isteklerle aynı ödeme, aynı düzeltmenin tekrarı ve eşzamanlı farklı düzeltme senaryoları eklendi. Yerelde PostgreSQL/psql olmadığından bu ek yarış senaryolarının GitHub sonucu ayrıca bekler.

Canlı kabulden sonra commit önerisi: `Randevu sonucu, tahsilat ve hasılat yönetimi eklendi`. Push sonrası iki GitHub kontrolünün de yeşil olduğunu doğrulayın.
