# RunClubTürkiye — Master Audit (Faz 0)

- Tarih: 2026-11-29
- Başlangıç commit'i: `1acd5a7` (main, PR #63 sonrası) — audit branch: `audit/master-audit`
- Kapsam: **yalnızca statik inceleme**. Uygulama kodu değiştirilmedi, production'a dokunulmadı, canlı hesaplarla test yapılmadı.
- Sınıflandırma: WORKING / PARTIAL / BROKEN / MISSING / SECURITY_RISK / UX_ISSUE / UNVERIFIED.
  Kodda var olması "WORKING" demek değildir; gerçek akış testi yapılmadan hiçbir kullanıcı akışı WORKING yazılmadı.

---

## 1. Mevcut mimari

| Katman | Durum |
|---|---|
| Frontend | Tek dosya SPA: `index.html` (17.945 satır, ~1,19 MB; ~169 KB inline CSS, ~887 KB inline JS). Vanilla JS, `<script type="module">` ile Firebase v9+ modüler SDK. |
| Hosting | **Vercel** (`vercel.json`): API fonksiyonları + rewrite'lar, kalan her yol `index.html`. |
| Veri / Auth | Firebase Auth + Firestore (proje `runclubturkiye`). İstemci doğrudan Firestore'a okur/yazar; yetki `firestore.rules` ile. |
| Sunucu fonksiyonları (Vercel) | `api/render.js` (SEO ön-render), `api/sitemap.js`, `api/strava.js` (OAuth proxy), `api/_cities.js`. |
| Sunucu fonksiyonları (Firebase) | `functions/index.js` (deploy edilen; `firebase.json` → `source: functions`): push tetikleyici, `sendPushToUser`, `onEventApproved`, `onRaceCreated`, `onUserDeleted`, `cleanOldNotifications`. |
| Push | Veri-only FCM; `firebase-messaging-sw.js` bildirimi gösterir. |
| Harici | Strava API, Google Analytics, AdSense, Leaflet, Chart.js, Quill 1.3.7, html5-qrcode. |

Eski/yan altyapı kalıntıları: `_redirects` (Cloudflare Pages), `sitemap-worker.js` (Cloudflare Worker), `firebase.json` içindeki `hosting` bölümü. Üçü de Vercel'de kullanılmıyor görünüyor (**UNVERIFIED**: Cloudflare/Firebase Hosting'in başka yerde aktif olup olmadığı).

## 2. Dosya ve modül yapısı

```
index.html                 tüm UI + iş mantığı + CSS
api/render.js              /haber /yaris /kulup /etkinlik /kulupler/:city + bölüm sayfaları ön-render
api/sitemap.js             dinamik sitemap (index/pages/blog/races/clubs/events)
api/strava.js              Strava exchange/refresh/activities/deauthorize
api/_cities.js             şehir slug yardımcıları
functions/index.js         DEPLOY EDİLEN Cloud Functions (269 satır)
functions_index.js         kök dizinde 420 satırlık farklı kopya (onUserCreated eklenmiş)
index.js                   kök dizinde 992 satırlık üçüncü varyant (mail, digest, blog tetikleyicileri)
functions-welcome/         ayrı hoş geldin e-postası fonksiyonu + test
firebase-messaging-sw.js   FCM + önbellek servis çalışanı
sw.js                      ikinci (sade) servis çalışanı
runclub_steps.html         86 KB, uygulamayla ilişkisi belirsiz
tools/review_cards.py      yardımcı betik; tools/__pycache__ commit'li
SEO_REPORT.md, README.md   dokümantasyon (README 2 satır)
```

Mükerrer/kullanılmayan aday dosyalar (silmeden **önce** doğrulanmalı): `functions_index.js`, kök `index.js`, `runclub_steps.html`, `_redirects`, `sitemap-worker.js`, `tools/__pycache__/`.
Üç farklı Cloud Functions kopyası var; hangisinin canlı olduğu yalnızca `functions/` için repo ile kanıtlanabilir. Canlıda hangi sürümün çalıştığı Firebase Console'dan doğrulanmalı (**UNVERIFIED**).

## 3. Kullanıcı özellikleri (koşucu)

Sayfa envanteri (`#pg-*`): home, races, race-detail, clubs, club-detail, city, events, event-detail, blog, blog-detail, community, discussions, firsatlar, firsat-detail, map-view, profile, dashboard, contact, hakkimizda, sss, kvkk, gizlilik, kosullar, cerez, riza.

| Özellik | Durum | Not |
|---|---|---|
| Ana sayfa, yarış/kulüp/etkinlik listeleri | UNVERIFIED | Bu oturumda ana sayfa rapor şeridi ve tartışma hub'ı canlıda doğrulandı (WORKING, kısmi kapsam). |
| Yarış raporları (ana sayfa, tartışma, topluluk) | WORKING | Bu oturumda canlıda test edildi (PR #58 ve sonrası). |
| Editörde tablo/SVG/görsel yapıştırma | WORKING | PR #57, canlıda test edildi. |
| Kayıt / giriş / çıkış / şifre sıfırlama | UNVERIFIED | `doRegister` ~satır 3385. |
| Profil, fotoğraf, hesap silme | UNVERIFIED | |
| Kulübe katılma/ayrılma (`memberships`) | UNVERIFIED + SECURITY_RISK | Bkz. §13 (kendi kendini onaylama). |
| Etkinlik RSVP (`rsvps`) | UNVERIFIED | |
| Strava bağlantısı ve koşu aktarımı | UNVERIFIED | `index.html` ~17290–17410, `api/strava.js`. `state` parametresi kullanılıyor (iyi). |
| Push bildirimi | PARTIAL | Sunucu tarafı çalışıyor; 55 `pushEnabled` kullanıcıdan yalnız 4'ünde `fcmToken` vardı. Token kaydı PR #63 ile düzeltildi; etkisi henüz ölçülmedi. |
| Hoş geldin push'ı | BROKEN (ölü kod) | Bkz. §12-B7. |

## 4. Kulüp yöneticisi (groupadmin)

`role==='groupadmin'` 12 yerde kullanılıyor; panel `#pg-panel`. Yetkiler (kural bazında): kendi `clubs/{uid}`, `club_events`, `club_trainings` (kendi kulübü), `announcements`, üye/RSVP görüntüleme.
Tüm akışlar **UNVERIFIED** (test hesabı/emülatör yok). Güvenlik sınırları §13'te: kural seviyesinde "kendi kulübü" ayrımı birçok koleksiyonda yok.

## 5. Süper admin

`role==='superadmin'` 25 yerde; yetki iki yerde sabit e-postaya bağlı: `SUPER_EMAIL` (istemci + Cloud Functions) ve `firestore.rules` → `isSuperAdmin()` (`request.auth.token.email == 'sedomem@gmail.com'`). `/yonetici` adresi süper admin girişini açar (`index.html` ~15267). Panel `#pg-admin`: kullanıcı, kulüp, başvuru, yarış, blog, sponsor, fırsat, banner/popup, push, bildirim yönetimi. Tüm akışlar UNVERIFIED.
Not: `role==='subadmin'` (3) ve `role==='admin'` (2) kullanımları var ama `firestore.rules` bu rolleri tanımıyor → bu rollerle yapılan yazmalar kural seviyesinde reddedilir ya da istemci tarafı ölü koddur (**UNVERIFIED**).

## 6. Firebase koleksiyonları

users (+ `private`, `runs` alt koleksiyonları), clubs, events (+ `attendees`), races, blog, blog_comments, club_events, club_trainings, club_races, memberships, rsvps, posts, comments, discussions, marketplace_items, conversations, messages, announcements, adminNotifications, pushNotifications, raceResults, userStats, sponsors, banners, popup, firsatlar (+ `private`, `copies`), ticker, igPosts, reviewDrafts, applications, contactMessages, newsletter, partnerRequests, helpMessages, pageStats, pageStatsDaily, chats, mail, client_errors.
`firestore.indexes.json` yalnızca `pushNotifications` için indeks içeriyor; diğer bileşik sorgular (örn. `announcements` where+orderBy) için indeks yoksa istemci `try/catch` ile sessizce düşüyor (`index.html` ~8291).

## 7. Yetkilendirme modeli

- Rol `users/{uid}.role`: member | pending_groupadmin | groupadmin | (superadmin e-postadan türetilir).
- Rol alanını kullanıcı değiştiremez (`users` update kuralı) — iyi.
- `getUserData()` her kural değerlendirmesinde ek `get()` yapar (okuma maliyeti/gecikme).
- Süper admin = sabit e-posta, **`email_verified` kontrolü yok** (§13-S1).

## 8. API entegrasyonları

- `api/strava.js`: gizli anahtar yalnızca sunucuda (iyi). CORS yalnızca kendi origin'lerine; ancak kimlik doğrulama yok, oran sınırı yok, `exchange/refresh/activities` herkese açık proxy gibi çalışır (token'ı bilen herkes kullanır; gizli anahtar sızmaz). Zaman aşımı (`fetch` timeout) tanımlı değil.
- `api/render.js` ve `api/sitemap.js`: Firestore REST'i anonim okur; kurallar zaten public read veriyor. Cache-Control: `s-maxage=3600, stale-while-revalidate=86400` (iyi). Hata durumunda davranış UNVERIFIED.
- Firebase web `apiKey` istemcide (normal, gizli değil). Güvenlik kurallara ve API anahtarı kısıtlamalarına bağlı → Google Cloud Console'da HTTP referrer kısıtı **UNVERIFIED**.
- Yönetici panelinde kullanıcıdan Anthropic API anahtarı alan alan var (`#ai-api-key`, `sessionStorage`); anahtar tarayıcıdan doğrudan çağrıda kullanılıyor. Süper admin içindir ama anahtar XSS'e açık.

## 9. SEO altyapısı

Korunmalı ve bozulmamalı: `api/render.js` ön-render (title/description/canonical/OG/JSON-LD), dinamik sitemap (6 sitemap), `robots.txt`, 9 JSON-LD bloğu, şehir sayfaları (`/kulupler/:city`).
Bulgular:
- `robots.txt` `Disallow: /admin /dashboard /profil /panel` içeriyor, gerçek yönetici adresi `/yonetici` yok (düşük risk: sayfa SPA ve giriş penceresi açar).
- `robots.txt` Cloudflare yorumları/kalıntısı içeriyor.
- Search Console durumu (oturumdan): RunClub 18 indeksli / 187 indekssiz — ayrı takip ediliyor (7 Aralık yeniden kontrol).

## 10. Tasarım sistemi

Tek inline CSS (169 KB); marka rengi/fontlar mevcut. `@media` kırılımları: 768 (24 kez), 640, 560, 900, 860, 480, 1100 — **7+ farklı kırılma noktası**, tutarsız. Tasarım belirteçleri (spacing/radius/buton yüksekliği) ortak değişkenlere bağlı mı **UNVERIFIED** (Faz 2'de ölçülecek). 711 satır içi `onclick=` ve çok sayıda inline `style` → bileşen tutarlılığını zorlaştırıyor.

## 11. Mobil kullanım sorunları

Henüz gerçek cihaz/boyut testi yapılmadı (360/390/430/768/1024/1440 → **UNVERIFIED**). Statik bulgular:
- `viewport` meta etiketi `<head>` içinde **iki kez** tanımlı (`index.html`).
- 82 `<img>`, yalnız 30 `loading="lazy"`.
- Tablolar (admin/panel) için mobil kart düzeni olup olmadığı UNVERIFIED.

## 12. Tespit edilen hatalar ve teknik borç

| # | Bulgu | Durum | Yer |
|---|---|---|---|
| B1 | Push token'ı oturum hazır olmadan yazılmaya çalışılıyordu; 55 kullanıcıdan 4'ünde token | düzeltildi (PR #63) | `index.html` `rcSyncPushToken` |
| B2 | Kayıtta `pushEnabled:true` token olmadan yazılıyor (izin verilmezse boş kalıyor) | BROKEN | `doRegister` ~3385–3425 |
| B3 | Quill 1.3.7 scripti iki kez yükleniyor | UX_ISSUE/perf | `<script defer …quill.min.js>` ×2 |
| B4 | `chart.js` ve `html5-qrcode` render'ı bloke eden (defer'siz) scriptler | performans | `<head>` |
| B5 | `viewport` meta çift | düşük | `<head>` |
| B6 | Üç Cloud Functions kopyası; hangisi canlı belirsiz | risk | `functions/index.js`, `functions_index.js`, `index.js` |
| B7 | Hoş geldin push'ı: istemci `pushNotifications`'a `target:'single'/targetUid/sentBy` yazıyor; kural bu alanlara izin vermiyor (yalnızca `superadmin` hedefi) → `permission-denied`, `try/catch` yutuyor. Ayrıca fonksiyon `targetUid`'i hiç okumuyor: kural gevşetilirse **herkese yayın** olur | BROKEN (ölü kod) + gizli risk | `index.html` ~3406–3420, `functions/index.js` `getTargetTokens` |
| B8 | `role==='subadmin'/'admin'` kullanımları kurallarla uyumsuz | UNVERIFIED | `index.html` |
| B9 | Kullanılmayan/mükerrer dosyalar (§2) | temizlik | repo kökü |
| B10 | 33 `console.log` production'da | düşük | `index.html` |
| B11 | Eksik Firestore bileşik indeksleri sessizce yutuluyor | UNVERIFIED | `firestore.indexes.json` |
| B12 | Otomatik test altyapısı **yok** (`package.json`, test klasörü, emülatör yapılandırması yok) | MISSING | repo |

## 13. Güvenlik riskleri (`firestore.rules` satır satır)

Önem: Y=yüksek, O=orta, D=düşük. Hepsi statik okumaya dayanır; **emülatörde henüz doğrulanmadı**.

**S1 (Y) Süper admin e-posta doğrulaması yok.** `isSuperAdmin()` yalnızca `token.email == 'sedomem@gmail.com'` kontrol eder, `email_verified` yok. E-posta/şifre ile doğrulanmamış bir hesap bu adresle açılabilirse tam yetki kazanır (Firebase'in "e-posta başına tek hesap" ayarı ve sağlayıcı bağlama davranışına bağlı; **UNVERIFIED**). Çözüm: kurala `&& request.auth.token.email_verified == true`.

**S2 (Y) Kulüp admini başka kulübün verisine erişebilir/değiştirebilir** (briefin 1–3. sorusu):
- `events/{id}/attendees`: `create, update` için herhangi bir groupadmin yeterli (kulüp/etkinlik sahipliği kontrolü yok).
- `club_races`: `write: isSuperOrGroup()` → her GA her kulübün yarış kaydını yazar/siler.
- `memberships`: `read` herhangi bir GA; `update` herhangi bir GA → başka kulübün başvurusunu onaylayabilir/değiştirebilir.
- `rsvps`: `read/update/delete` herhangi bir GA (e-posta içeren kayıtlar).
- `events/{id}/attendees` `read`: herhangi bir GA.
- `raceResults` `read`: `isGroupAdmin()` → her GA tüm kullanıcıların sonuçlarını okur.
- `events` `create`: herhangi bir GA, `adminUid/clubId` doğrulaması yok.

**S3 (Y) Üyelik kendi kendini onaylama / profil okuma.** `memberships` `create: ownsDoc(request.resource.data)` — alanların değeri doğrulanmıyor; kullanıcı `status:'approved'` ile kayıt oluşturabilir (**UNVERIFIED** istemci akışı). Ayrıca `isMyClubMember` yalnızca `memberships/{gaUid_userId}` belgesinin *varlığını* kontrol eder; kötü niyetli GA, `memberships/{kendiUid_hedefUid}` belgesini kendi uid'siyle oluşturup hedef kullanıcının profilini (e-posta dahil) okuyabilir.

**S4 (O) Push yayını yetkisi.** `pushNotifications` `create: isSuperOrGroup()` — her GA, `targetRole`/`targetClubId` serbestçe vererek **tüm kullanıcılara** bildirim gönderebilir. Çözüm: GA için `targetClubId == kendi kulübü` zorunlu kılınmalı.

**S5 (O) Sahte kimlik / alan doğrulaması yok.** `posts`, `comments`, `blog_comments`, `marketplace_items` `create: isAuth()` — `userUid`/`authorUid` istemci tarafından serbest yazılır (başkası adına gönderi). `userStats` kullanıcıya kendi sayılarını yazma izni verir (liderlik tablosu sahteciliği). `races/blog likes` herhangi bir sayıya ayarlanabilir (+1 sınırı yok; `popup/sponsors` için var).

**S6 (O) `users` güncellemesinde `clubId` serbest.** Kullanıcı kendi `clubId` alanını herhangi bir kulüp kimliğine ayarlayabilir; sonradan `groupadmin` yapıldığında `isMyClub` bu alana güvenir → yanlış kulübün kontrolü. (Süper admin onayında `clubId` sıfırlanıp doğrulanmalı.)

**S7 (O) Anonim yazma yüzeyleri, boyut/oran sınırı yok:** `contactMessages`, `applications`, `newsletter`, `client_errors`, `pageStatsDaily` (`create,update` serbest `c` alanı), `adminNotifications` (kimlik doğrulamasız create). Spam/maliyet saldırısı riski; `applications`/`contactMessages`/`newsletter` için alan whitelist'i ve uzunluk sınırı yok.

**S8 (D) `firsatlar/{id}/private` herhangi bir giriş yapmış kullanıcıya okunur** — kupon/kod gizliliği beklentisiyle uyumlu mu belirlenmeli.

**S9 (D) `conversations` `create: isAuth()`** — `participants` serbest; `update` katılımcıya tüm alan yazma izni (katılımcı listesi değiştirilebilir). `raceResults` `update` sahibe `userId` değiştirme izni veriyor.

**S10 (D) `api/strava.js`** kimliksiz proxy, oran sınırsız (§8).

Doğru olanlar (korunmalı): rol alanının kullanıcı tarafından değiştirilememesi; sağlık verisinin `users/{uid}/private` altında; `helpMessages/partnerRequests/pageStats` için alan whitelist'li create kuralları; Strava gizli anahtarının sunucuda kalması.

Cevaplanan brief soruları (statik): 1) GA başka kulübün üyelerini görebilir mi → `memberships` evet (S2), `users` doğrudan hayır ama S3 ile dolaylı evet. 2) etkinlik değiştirme → `events` update kuralı kulüp kontrollü (iyi), `attendees` ve `club_races` hayır (S2). 4) kullanıcı kendi rolünü değiştirir mi → hayır. 5) Başkasının özel verisi → `private` korunuyor; `userStats`/`posts` zaten public. 6) süper admin güvenliği → S1. 8) yetkisiz doğrudan API → Firestore REST'e kurallar uygulanır; `api/strava.js` kimliksiz.

## 14. Performans sorunları

- Tek 1,19 MB HTML (gzip öncesi) her ilk yüklemede; 887 KB inline JS ayrıştırılıyor, önbelleğe alınamıyor (tek dosya olduğu için her içerik değişikliğinde tamamı yeniden iner).
- Render-bloke scriptler (chart.js, html5-qrcode), Quill ×2, AdSense + GA.
- 82 görselin 52'sinde lazy loading yok.
- `getUserData()` kural `get()`'leri ve tekrarlanan istemci sorguları (ör. aynı koleksiyon 3–4 yerde `collection(db,'users')`) — tekrar sorgular UNVERIFIED.
- Lighthouse/Core Web Vitals başlangıç ölçümü **henüz alınmadı** (Faz 3'te alınacak).

## 15. Önceliklendirilmiş düzeltme listesi

**P0 — güvenlik (kural değişikliği, emülatör testi şart, production deploy onayla):**
1. S1 `email_verified` kontrolü.
2. S2 kulüp kapsamı: `attendees`, `club_races`, `memberships`, `rsvps`, `raceResults`, `events create`.
3. S3 `memberships` create için `status=='pending'` zorunluluğu + `isMyClubMember` yerine güvenilir kontrol.
4. S4 push yayınını GA için kendi kulübüyle sınırla.

**P1 — işlev:**
5. B2 kayıtta `pushEnabled` yalnızca token alındığında yazılsın.
6. B7 hoş geldin push'ı: ya kaldır ya da `targetUid` desteğini fonksiyon + kural tarafında güvenli ekle.
7. B8 `subadmin/admin` rol uyumsuzluğunu netleştir.
8. S5/S6 alan doğrulamaları.

**P2 — temizlik ve performans:**
9. Mükerrer dosyalar (B6, B9) — silmeden önce canlı fonksiyon sürümü doğrulanır.
10. B3/B4/B5 script ve meta düzeltmeleri; lazy loading; console.log temizliği.
11. S7 anonim yazma sınırları.

**P3 — altyapı:** B12 minimum test altyapısı (Firebase Emulator + `@firebase/rules-unit-testing`, `node --check`, route/SEO duyuru testleri).

## Gelecek fazların mimariye uyumu (uygulama yok)

- **A (kulüp operasyonu):** üye aktivitesi `memberships`+`rsvps`+`users/{uid}/runs` üzerinden hesaplanabilir; bekleme listesi `rsvps.status`, pace grupları `club_trainings` alanı, CSV dışa aktarma istemci tarafı. Önkoşul: S2/S3 kural kapsamı.
- **B (bağlılık):** liderlik tabloları `userStats`/`runs`'tan; sahteciliği önlemek için sunucu tarafı toplama (Cloud Function) gerekir (S5).
- **C (büyüme):** şehir SEO'su `api/render.js` `/kulupler/:city` ile mevcut; organizatör paneli için yeni rol ve kurallar gerekir.

## Test edilemeyen / doğrulanmayan konular

Kullanıcı akışları (kayıt, giriş, katılma, RSVP, panel işlemleri), responsive ölçümler, Lighthouse, Firebase Emulator kural testleri, canlı Cloud Functions sürümü, Firebase Auth e-posta ayarları, API anahtarı kısıtları. Bunlar Faz 1/3/4'te test hesapları ve izole ortamla yapılacak; şimdilik **UNVERIFIED**.
