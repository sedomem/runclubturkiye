// Cloudflare derlemesi: index.html (tek kaynak) -> cloudflare/dist (statik) + cloudflare/shell.json (ön-render kabuğu).
const fs = require('fs'), path = require('path');
const { split } = require('../api/render.js');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'dist');
const base = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const { html, assets } = split(base);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'rc-a'), { recursive: true });
// Yalnızca herkese açık dosyalar kopyalanır (kurallar, sunucu kodu, belgeler yayınlanmaz).
const PUBLIC = ['index.html', 'ads.txt', 'robots.txt', 'manifest.json', 'sw.js', 'firebase-messaging-sw.js', 'favicon.ico', 'favicon.svg',
  'logo.png', 'logo.svg', 'logo-light.svg', 'og-image.png', 'apple-touch-icon.png', 'badge-72.png', 'badge-96.png',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'runclub_steps.html'];
for (const f of PUBLIC) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const [n, body] of Object.entries(assets)) fs.writeFileSync(path.join(out, 'rc-a', n), body);
fs.writeFileSync(path.join(out, '_headers'), `/rc-a/*
  Cache-Control: public, max-age=31536000, immutable
https://:name.:account.workers.dev/*
  X-Robots-Tag: noindex, nofollow
`);
// Yasal sayfaların metni index.html içindeki nesneden okunuyor; yalnızca o bölümler taşınır.
const legal = ['gizlilik', 'kvkk', 'kosullar', 'cerez'].map((k) => {
  const m = new RegExp('\\n  ' + k + ":\\{title:'[^']*'[^`]*`[\\s\\S]*?`\\}").exec(base);
  if (!m) throw new Error('yasal metin bulunamadı: ' + k);
  return m[0];
}).join('\n');
fs.writeFileSync(path.join(__dirname, 'shell.json'), JSON.stringify({ html, legal }));
console.log(`tamam: ${PUBLIC.length} dosya + ${Object.keys(assets).length} parça, kabuk ${Math.round(html.length / 1024)} KB`);
