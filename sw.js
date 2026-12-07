// sw.js — RunClubTürkiye Service Worker
// NOT: Push bildirimler firebase-messaging-sw.js tarafından işleniyor
// Bu dosya sadece cache + fetch yönetimi yapar
//
// STRATEJİ:
//   / ve /index.html → network-first (güncelleme gecikmesini önler)
//   Diğer GET'ler    → cache-first (statik varlıklar)
const CACHE = 'rct-v5';

self.addEventListener('install', e => {
  // Hemen aktif ol, eski SW'yi bekletme
  e.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ⚠️ sw.js'te push handler OLMAMALI
// firebase-messaging-sw.js zaten push olaylarını yönetiyor
// İki SW aynı push olayını yakalırsa çakışma ve "URL kopyala" hatası olur

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = e.request.url;

  // Firebase/Google API çağrılarına dokunma
  if (url.includes('firestore.googleapis.com') ||
      url.includes('firebase') ||
      url.includes('gstatic.com') ||
      url.includes('googleapis.com')) return;

  const isHTML = url.endsWith('/') ||
                 url.endsWith('/index.html') ||
                 (!url.includes('.') && new URL(url).pathname !== '/');

  if (isHTML) {
    // Network-first: önce ağdan getir, hata olursa cache'ten sun
    e.respondWith(
      fetch(e.request)
        .then(res => {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
          return res;
        })
        .catch(() => caches.match(e.request))
    );
  } else {
    // Cache-first: statik varlıklar (JS, CSS, resimler)
    e.respondWith(
      caches.match(e.request).then(cached => {
        if (cached) return cached;
        return fetch(e.request).then(res => {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
          return res;
        });
      })
    );
  }
});
