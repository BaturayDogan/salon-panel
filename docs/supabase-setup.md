# Supabase geliştirme kurulumu — Aşama 2

## Durum

Auth ve işletme oluşturma kodu hazır. Şema/RLS testleri yerel PostgreSQL motorunda çalışır. Henüz bir Supabase projesine bağlantı kurulmadı, uzaktaki veritabanına migration uygulanmadı veya gerçek e-posta akışı denenmedi. Aşama 2'nin uçtan uca kabulü bu adımların ardından yapılmalıdır.

## 1. Ayrı geliştirme projesi

Supabase hesabınızdan yeni, boş bir **geliştirme** projesi oluşturun. Üretim veya mevcut müşteri verisi olan projeyi kullanmayın. Ücretli plan seçimi, veri bölgesi ve gerçek müşteri verisini aktarım kararları ayrıca değerlendirilmelidir. Proje oluştururken kullandığınız veritabanı parolasını sohbette paylaşmayın.

Connect/API Keys bölümünden yalnızca Project URL ve **publishable** anahtarını alın. Eski projelerde `anon` anahtarı da kabul edilir. `sb_secret_...` veya `service_role` kullanılmaz ve ortam doğrulaması tarafından reddedilir.

## 2. Yerel ortam

`.env.example` dosyasını `.env.local` olarak kopyalayın ve iki Supabase alanını doldurun:

```dotenv
NEXT_PUBLIC_APP_NAME=Salon
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
NEXT_PUBLIC_SUPABASE_URL=https://PROJE-KIMLIGI.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

`NEXT_PUBLIC_APP_URL`, tarayıcıdaki origin ile birebir eşleşmeli. `localhost` ve `127.0.0.1` birbirinden farklıdır. Bu kontrol form isteklerinde origin doğrulaması için kullanılır. Production'da HTTPS alan adınız yazılmalıdır. Her iki Supabase alanını da boş bırakırsanız yalnızca demo, kurulum ve devre dışı hesap formları açılır.

`NEXT_PUBLIC_` değerleri build sırasında sabitlenebildiğinden değişiklikten sonra uygulamayı yeniden **derleyip başlatın**. Hiçbir ortam dosyasını commit etmeyin.

## 3. İlk migration

`supabase/migrations/202610030001_identity_and_tenants.sql` dosyasını gözden geçirin. Dosya yalnızca yeni tablolar, enum, RLS politikaları, indeksler ve fonksiyonlar oluşturur; mevcut tablo silmez. İsim çakışması olan projelerde çalıştırmayın; hata olursa rastgele satır silerek tekrar denemeyin.

Boş geliştirme projesinin SQL Editor ekranında dosyanın tamamını tek seferde çalıştırın. `begin/commit` ile atomiktir. Aynı migration'ı ikinci kez çalıştırmayın. Sonraki migration'lar CLI ve migration geçmişi üzerinden takip edilecek; bu ilk manuel uygulamanın yapıldığını proje notuna kaydedin.

Oluşan tablolar: organizations, locations, business_members, member_location_access, audit_logs. `private.organization_requests` dış API'ye açılmamalıdır. API exposed schemas listesine `private` eklemeyin. Kullanıcı arayüzü bu iç tabloya erişmez.

## 4. Auth ve e-posta

- Email sağlayıcısını ve **Confirm email** seçeneğini etkinleştirin.
- Site URL: `http://127.0.0.1:3000`.
- Redirect allowlist: `http://127.0.0.1:3000/auth/callback` ve `http://127.0.0.1:3000/auth/callback?flow=recovery`.
- Parola politikasında en az 12 karakter belirleyin. Uygulama yeni parolaları 12–128 karakter aralığında kabul eder.
- Gerçek kullanıcı pilotundan önce özel SMTP, sağlayıcı rate limit'leri ve bot koruması yapılandırılmalı. Varsayılan mail gönderiminde alıcı/sınır kısıtları olabilir.

### Özel SMTP olmadan ilk geliştirme testi

Dashboard, özel SMTP kurulmadan şablon düzenlemeyi kapatabilir. Bu durumda şablonları değiştirmeyin. Uygulama `emailRedirectTo` ve `/auth/callback` üzerinden PKCE doğrulamasını destekler. Kaydı ve e-postadaki bağlantıyı aynı bilgisayarda, aynı tarayıcı profilinde açın; Codex iç tarayıcısında kayıt olup Chrome'da doğrulamayın. Varsayılan e-posta servisi yalnızca Supabase organizasyon ekibindeki adreslere gönderir; ilk testte Supabase hesabınızın ekipte kayıtlı e-posta adresini kullanın. Gönderim sınırları uygulanır. Gerçek kullanıcılar için özel SMTP gerekir.

### Özel SMTP kurulduktan sonra

Aşağıdaki özel şablonlar ilk geliştirme testi için zorunlu değildir. Şablon düzenleme açıldığında doğrulama bağlantılarını şu biçimde düzenleyin:

**Confirm signup:**

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup">E-posta adresimi doğrula</a>
```

**Reset password:**

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Parolamı yenile</a>
```

Token hash bağlantısı başka cihazdan da doğrulama akışını tamamlayabilir. PKCE `/auth/callback` alternatifi de mevcut; o akış aynı tarayıcıdaki doğrulayıcı çerezini gerektirir. Dış adrese `next` yönlendirmesi kabul edilmez.

## 5. Çalıştırma ve kabul testi

```sh
pnpm check
pnpm start --hostname 127.0.0.1
```

1. `/signup`: test e-postanızla hesap oluşturun; doğrulamadan işletme oluşturulamamalı.
2. E-postadaki bağlantıyı açın. Girişten sonra `/onboarding` ekranına gelin.
3. İşletme ve Merkez şubesini oluşturun. Gerçek kayıttan gelen işletme adı, rol ve şube görünmeli; demo gelir/randevu rakamları görünmemeli.
4. Aynı sayfayı yenileyin; kayıt kalmalı. İşletme oluşturma talebinin ağ tekrarında ikinci kayıt oluşmamalı.
5. Çıkış yapın. Önceki workspace adresini tekrar açınca girişe yönlendirilmeli.
6. Farklı tarayıcı profiliyle B hesabı ve B işletmesi oluşturun. B hesabıyla A workspace UUID'sini URL'ye yazınca 404 olmalı. RLS ayrıca doğrudan Data API sorgularında da B'nin A kayıtlarını görememesini sağlamalı.
7. `/forgot-password` üzerinden e-posta isteyin; bağlantıyla yeni parolayı belirleyin, eski parola ile giriş başarısız olmalı.
8. Süresi dolmuş, kullanılmış veya uydurma doğrulama bağlantıları güvenli hata mesajına dönmeli.
9. Şube/üyelik iptalini geliştirme projesinde kontrollü fixture ile deneyin; aktif oturum eski yetkiyi taşımamalı.
10. Supabase kesintisinde işletme oluşturuldu mesajı gösterilmemeli. Çift istek/eşzamanlılık testi ayrıca gerçek PostgreSQL bağlantılarıyla yapılmalı.

**Kabul kapısı:** Bu hosted Auth + Data API kontrolleri tamamlanmadan Aşama 2 tamamlandı veya production'a hazır denmez. Sonraki özellik aşamasına geçilmez.

## Test kapsamının sınırı

`pnpm test` içindeki PGlite, gerçek PostgreSQL SQL/RLS motorunu bellekte çalıştırır; ayrı bir production database değildir. Testlerde yalnızca Supabase `auth.users` ve `auth.uid()` arayüzleri kontrollü fixture olarak sağlanır. JWT doğrulamasını, Supabase Auth sunucusunu, PostgREST'i, SMTP teslimatını veya çok bağlantılı eşzamanlılığı test etmez.

## Teknik kaynaklar

- [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [PGlite test motoru](https://pglite.dev/docs/)
