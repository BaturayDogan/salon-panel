# Mimari ve aşama sınırları

Tek Next.js uygulaması; sunucu ve kullanıcı arayüzü aynı depoda. Ayrı backend framework'ü veya mikroservis yok. Veritabanı Supabase PostgreSQL, kimlik Supabase Auth, hosting Vercel, mesajlaşma Meta Cloud API, AI OpenAI kontrollü araçları olacak.

## Aşama 1 kararları

- App Router, strict TypeScript, Tailwind 4. Özel bir UI framework'ü eklenmedi.
- İşlevsel ana sayfa yönlendirmesi, responsive kabuk, genel bakış ve yedi açıkça etiketlenmiş hazırlık ekranı.
- Yerel sistem fontu; build sırasında font indirme ihtiyacı yok.
- Kurgusal kayıtlar ayrı `demo-data.ts` dosyasında. Canlı veri görünümü gibi sunulmaz.
- Tek üretim uygulaması: bu depo. Sonraki aşamalar aynı yapı içinde ilerler.
- Ortam parser'ı yalnızca açıkça izin verilen değerleri döndürür. Modül `server-only` üzerinden kullanılır.
- Paket sürümleri ve lockfile tekrarlanabilir kurulum için sabitlenir.
- Node.js 24 ve pnpm kullanılır. Sistem kurulumları otomatik değiştirilmez.
- ESLint 10 + resmî typescript-eslint kuralları. Next.js'in hazır ESLint paketi, denetimde çıkan transitif güvenlik açığı ve ESLint 10 peer uyumsuzlukları nedeniyle eklenmedi; framework derlemesi ve TypeScript kontrolü ayrıca zorunlu.
- Tasarım güncellemesi: sıradaki müşteri öncelikli özet, mobil kart listesi ve alt menü. Günlük program ayrı client component içinde yalnızca kurgusal kayıtları filtreler; sunucu veri/rol sınırları değişmedi.
- Production build, yerel ortamın Turbopack IPC port kısıtı nedeniyle desteklenen `next build --webpack` seçeneğiyle çalışır.

## Sonraki aşamalarda korunacak kurallar

1. Database source of truth. Panel ve AI aynı randevu işlemlerini çağırır.
2. Tenant bağlamı doğrulanmış oturum/Meta hesap eşlemesinden çıkarılır.
3. RLS, tablo/sütun izinleri ve tenant içeren foreign key'ler birlikte uygulanır.
4. Finansal kayıtlar çalışanların okuyabildiği randevu satırlarından ayrılır.
5. Çakışma PostgreSQL exclusion constraint ile; çalışma saati/izin kuralları atomik DB fonksiyonlarıyla uygulanır.
6. Randevu ve izin yazmaları tutarlı kilit sırası kullanır. Değiştirme işlemi başarısızsa eski rezervasyon korunur.
7. WhatsApp: imza doğrulama, kalıcı gelen kayıt, idempotency, kontrollü araçlar, transactional outbox.
8. Başarı mesajı yalnızca tamamlanan DB işleminden üretilir.
9. UTC anlar, şube için IANA saat dilimi; para kuruş cinsinden tam sayı.
10. Ortamlar ve secret'lar development → staging → production olarak ayrılır.

## Yol haritası

1. Proje temeli ve panel kabuğu.
2. Auth, işletme, şube, üyelik, RLS.
3. Çalışan, hizmet, müşteri ve çalışma saatleri.
4. Manuel randevu, izin/çakışma/eşzamanlılık testleri.
5. Canlı takvim, dashboard, Realtime.
6. Tahsilat ve gelir yetkileri.
7. WhatsApp webhook, kalıcı işler, outbox.
8. AI araçları, müşteri onayı, insana devretme.
9. Hatırlatmalar.
10. Staging, yedek geri yükleme, izleme, hukuki inceleme ve pilot.

## Aşama 2 uygulaması

- Demo tasarımı `/demo/*` altında; gerçek giriş `/login`, gerçek panel girişi `/dashboard`.
- Auth, SSR istemcisi ve session refresh için Supabase'in resmî paketleri kullanılır. Browser client bu aşamada gerekmiyor.
- `organizations`, `locations`, `business_members`, `member_location_access`, `audit_logs` ve private idempotency tablosu migration dosyasında.
- Tek transaction ile işletme + ilk şube + owner + erişim + audit + idempotency kaydı. Aynı kullanıcıdaki oluşturma istekleri DB advisory lock ile sıralanır.
- Bir kullanıcı birden fazla işletmeye üye olabilir. İlk panel girişi ilk aktif üyeliğe gider; çalışma alanı seçici sonraki adım. Günlük yeni işletme oluşturma limiti 3.
- Yeni veri modelleri eklenene kadar manager/employee yazmaları kapalı; yalnızca atanan şubelerin tanımları görünür. Gelir tabloları henüz yok.
- PGlite sadece development dependency: gerçek SQL/RLS kurallarını yerelde test eder. Supabase Auth kimliği fixture ile temsil edilir; hosted entegrasyon ayrıca doğrulanacaktır.
