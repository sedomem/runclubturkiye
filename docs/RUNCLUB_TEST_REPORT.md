# Test Raporu

| Test | Sonuç | Not |
|---|---|---|
| `npm run test:syntax` (11 satır içi blok + api/functions/sw dosyaları) | **PASS** (bu ortamda çalıştırıldı) | |
| `tests/firestore.rules.test.js` (S1–S5 + gerileme, 12 test) | **NOT RUN** | Firestore Emulator jar'ı `storage.googleapis.com`'dan iniyor; bu oturumun ağ politikası engelliyor. Testler yazıldı, kullanıcı makinesinde `npm test` ile çalıştırılmalı. Kural değişiklikleri bu yüzden **kanıtlanmış sayılmaz**. |
| Push token kaydı (PR #63) | UNVERIFIED | Canlıda `fcmToken` alanının dolması ve test bildirimi henüz gözlenmedi. |
| Quill tek script / viewport tek meta | Canlı doğrulama sonrası eklenecek | |
| Kullanıcı akışları (kayıt, giriş, katılma, RSVP, panel) | NOT RUN | Test hesabı/emülatör yok; production hesaplarıyla test yapılmadı (brief gereği). |
| Responsive taşma taraması: 9 sayfa (home, races, clubs, events, blog, community, discussions, firsatlar, contact) × 6 genişlik (360/390/430/768/1024/1440), canlı site, iframe ile | **PASS** (düzeltmeden sonra) | İlk ölçümde yalnızca `community` sayfası 360–430 px'te taştı (içerik 371–456 px'e uzanıyordu). Neden: `#community-grid` `1fr` sütunu min-content ile genişliyordu. PR #66 ile `minmax(0,1fr)` yapıldı; yeniden ölçümde 360/390/430 px'te taşan öğe 0. Yalnızca bu 9 sayfa ve genel görünür DOM taranmıştır; panel/admin ekranları, modallar, detay sayfaları **taranmadı**. |
| Kırık görsel taraması (aynı 54 kombinasyon) | PASS | Kırık `<img>` bulunmadı. |
| Dokunma alanı (<32 px) sayımı | BULGU (UX_ISSUE) | 9 sayfa toplamında 360 px'te 127, 390 px'te 114, 1440 px'te 190 küçük buton/link/input. Sayı bilgi amaçlı; hangilerinin gerçekten sorun olduğu ayrıca elle gözden geçirilmeli. Düzeltilmedi. |
| Performans (tek ölçüm, `/hakkimizda`, bu tarayıcı) | BASELINE | TTFB 630 ms, DOM interactive ~5,0 sn, load ~5,8 sn, LCP ~6,0 sn. HTML 1,2 MB (çözülmüş; sunucu `br` ile sıkıştırıyor, `/` için CDN HIT). Tek ölçüm, soğuk cache, throttle bilinmiyor: Lighthouse yerine kaba göstergedir. Lighthouse **çalıştırılmadı**. |
