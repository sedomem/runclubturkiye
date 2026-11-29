# RunClubTürkiye — Teknik Düzeltmeler (Faz 1)

Durum anahtarı: DONE (kodda yapıldı) · DONE-UNTESTED (yapıldı, bu ortamda çalıştırılamadı) · NOT STARTED.
**Firestore kuralları ve Cloud Function değişiklikleri repoya girse de canlıya ancak `firebase deploy` ile geçer; bu henüz yapılmadı.** Bkz. `RUNCLUB_DEPLOYMENT_GUIDE.md`.

| # | Bulgu (audit) | Düzeltme | Dosya | Durum |
|---|---|---|---|---|
| S1 | Süper admin e-posta doğrulaması yok | `isSuperAdmin()` artık `email_verified == true` ister. `attendees` kuralındaki ham e-posta kontrolleri kaldırıldı | `firestore.rules` | DONE-UNTESTED |
| S2 | GA başka kulübün verisine erişiyor | `memberships`, `rsvps`, `events/attendees`, `club_races`, `raceResults`, `events` kuralları GA için kendi kulübü / kendi etkinliği ile sınırlandı. Yeni yardımcılar: `isMyEvent`, `ownsEventData`, `myClubMembership` | `firestore.rules` | DONE-UNTESTED |
| S2+ | GA etkinliklerinde sahip alanı uyumsuzluğu: istemci `groupAdminUid` yazıyor, eski kural `adminUid/clubId` bakıyordu (GA kendi etkinliğini düzenleyemiyor olabilirdi) | Sahiplik artık `groupAdminUid`, `adminUid` veya `clubId` ile tanınır | `firestore.rules` | DONE-UNTESTED |
| S3 | Üyelikte kendi kendini onaylama; sahte `gaUid_hedef` kaydı | Üye kaydı kimliği `clubId_uid` olmak zorunda; `approved` yalnızca açık kulüpte (`open != false`), aksi halde `pending` | `firestore.rules` | DONE-UNTESTED |
| S4 | Her GA herkese push gönderebiliyordu | GA yalnızca kendi `targetClubId`'sine gönderebilir (boş hedef reddedilir) | `firestore.rules` | DONE-UNTESTED |
| S5 | Gönderi/yorum/pazar yeri yazarı taklit edilebiliyordu | `create` sırasında `userUid/authorUid/userId` kendi uid'si olmak zorunda (alan yoksa serbest, istemci kırılmasın diye) | `firestore.rules` | DONE-UNTESTED |
| B7+ | Test (`target:'self'`) ve tek kişilik (`target:'single'`) bildirimler yok sayılıp **tüm kullanıcılara** gidiyordu (gönderim kayıtlarındaki "3 hedef" bunun işareti) | Cloud Function artık `self`→`targetToken`, `single`→`targetUid` kullanır | `functions/index.js` | DONE-UNTESTED (deploy gerekir) |
| B2 | Kayıtta işaretlenen `pushEnabled`, izin verilmezse token'sız "açık" kalıyordu | İzin reddedilirse `pushEnabled:false` yazılır | `index.html` `requestPushPermission` | DONE |
| B1 | Push token'ı oturumdan önce yazılmaya çalışılıyordu | `rcSyncPushToken` oturum açılınca çalışır | `index.html` | DONE (PR #63, canlıda) |
| B3 | Quill iki kez yükleniyordu | Tekrarlayan `<script>` kaldırıldı | `index.html` | DONE |
| B5 | `viewport` meta çift | Tekrar kaldırıldı | `index.html` | DONE |
| B4 | chart.js render bloke | Zaten `defer` idi (audit hatalıydı, düzeltildi); `html5-qrcode` body sonunda, dokunulmadı | — | DONE (yanlış alarm) |
| S6 | Kullanıcı `clubId`'sini değiştirebilir | Kural değişikliği yapılmadı: istemci üyelikte bu alanı meşru olarak yazıyor. Terfi sırasında (`role:'groupadmin'`, `index.html` ~4507/11174) `clubId` süper admin tarafından açıkça ayarlanmalı | — | NOT STARTED |
| S7 | Anonim yazma yüzeyleri sınırsızdı | `contactMessages`, `applications` (artık giriş şart, `pending`, kendi uid'si), `newsletter`, `client_errors`, `pageStatsDaily` için alan whitelist'i ve boyut sınırı; formların gerçek payload'larına göre yazıldı | `firestore.rules` | DONE-UNTESTED |
| B6/B9 | Mükerrer Cloud Functions ve kullanılmayan dosyalar | Canlı sürüm doğrulanmadan silinmedi | — | NOT STARTED |
| B8 | `subadmin/admin` rol uyumsuzluğu | İncelenmedi | — | NOT STARTED |
| B12 | Test altyapısı yok | `package.json`, `tests/syntax.test.js`, `tests/firestore.rules.test.js` eklendi | `tests/` | DONE |

## Bilinen davranış değişikliği riskleri (deploy öncesi bilinmeli)
1. **S1:** Süper admin hesabı e-posta/şifre ile açılmış ve e-postası doğrulanmamışsa, kural yayınlandığında tüm yönetici yazma işlemleri reddedilir. Google ile girişte e-posta doğrulanmış sayılır. Yayından önce Firebase Console → Authentication → kullanıcı listesinde bu hesabın sağlayıcısına ve doğrulama durumuna bak.
2. **S2:** GA'nın yönetici panelindeki "tüm yarış sonuçları" gibi filtresiz sorguları artık reddedilir (süper admin paneli etkilenmez).
3. Eski etkinliklerde sahip alanı hiç yoksa, GA bu etkinlikleri düzenleyemez (süper admin düzenler).
