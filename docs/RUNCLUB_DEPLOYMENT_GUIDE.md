# Dağıtım ve Geri Dönüş Rehberi

## 1. Site (Vercel) — `index.html`, `api/`
- `main`'e merge → Vercel production'a otomatik yayınlar. Branch push'ları preview üretir.
- Geri dönüş: Vercel → Deployments → önceki başarılı deploy → "Promote to Production", ya da `git revert <commit>`.

## 2. Firestore kuralları (`firestore.rules`) — **elle yayınlanır**
Merge, kuralları yayınlamaz.
1. **Ön kontrol (zorunlu):** Firebase Console → Authentication → `sedomem@gmail.com` → sağlayıcı ve "e-posta doğrulandı" durumu. Doğrulanmamış e-posta/şifre hesabıysa önce Google ile giriş yap ya da e-postayı doğrula; aksi halde yayın sonrası admin yazma işlemleri reddedilir.
2. Yerelde: `npm install && npm test` (Emulator + Java gerekir). Başarısız test varsa yayınlama.
3. Firebase Console → Firestore → Rules → **mevcut kuralları kopyalayıp sakla** (geri dönüş için).
4. `firebase deploy --only firestore:rules --project runclubturkiye`.
5. Yayın sonrası kontrol listesi (kendi hesaplarınla): süper admin ile bir banner/blog düzenle; bir GA ile üyelik onayla, etkinlik düzenle, push gönder; bir üye ile kulübe katıl, etkinliğe kaydol; ziyaretçi olarak ana sayfa ve yarış/kulüp listelerinin yüklendiğini gör.
6. Geri dönüş: Rules sekmesi → "Geçmiş" ile önceki sürüme dön, ya da sakladığın kuralları yapıştırıp yayınla.

## 3. Cloud Functions (`functions/index.js`)
- Değişiklik: `self` / `single` push hedefleme. `firebase deploy --only functions:onPushNotificationCreated --project runclubturkiye`.
- Önce Firebase Console → Functions'ta hangi sürümün canlı olduğuna bak (repoda üç kopya var).
- Doğrulama: Admin panelinden "Test bildirimi" gönder; yalnızca kendi cihazına gelmeli.
- Geri dönüş: önceki commit ile yeniden deploy.
