# Test Raporu

| Test | Sonuç | Not |
|---|---|---|
| `npm run test:syntax` (11 satır içi blok + api/functions/sw dosyaları) | **PASS** (bu ortamda çalıştırıldı) | |
| `tests/firestore.rules.test.js` (S1–S5 + gerileme, 12 test) | **NOT RUN** | Firestore Emulator jar'ı `storage.googleapis.com`'dan iniyor; bu oturumun ağ politikası engelliyor. Testler yazıldı, kullanıcı makinesinde `npm test` ile çalıştırılmalı. Kural değişiklikleri bu yüzden **kanıtlanmış sayılmaz**. |
| Push token kaydı (PR #63) | UNVERIFIED | Canlıda `fcmToken` alanının dolması ve test bildirimi henüz gözlenmedi. |
| Quill tek script / viewport tek meta | Canlı doğrulama sonrası eklenecek | |
| Kullanıcı akışları (kayıt, giriş, katılma, RSVP, panel) | NOT RUN | Test hesabı/emülatör yok; production hesaplarıyla test yapılmadı (brief gereği). |
| Responsive (360–1440), Lighthouse | NOT RUN | |
