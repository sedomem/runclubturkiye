// Ön-render bölme testi: büyük bloklar /rc-a/ altına taşınır, parçalar geri konunca index.html birebir elde edilir.
const fs = require('fs'), path = require('path'), assert = require('assert'), zlib = require('zlib');
const render = require('../api/render.js');
const base = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const { html, assets } = render.split(base);
let back = html.replace(/<head>\n<script>function rcAssetErr[\s\S]*?<\/script>/, () => '<head>');
back = back.replace(/<script([^>]*) src="\/rc-a\/([^"]+)" onerror="rcAssetErr\(\)"><\/script>/g, (_, a, n) => `<script${a}>${assets[n]}</script>`)
  .replace(/<link rel="stylesheet"([^>]*) href="\/rc-a\/([^"]+)" onerror="rcAssetErr\(\)">/g, (_, a, n) => `<style${a}>${assets[n]}</style>`);
assert.strictEqual(back, base, 'geri birleştirme index.html ile aynı olmalı');
assert(Object.keys(assets).length >= 10); assert(html.length < base.length * 0.25, 'kabuk küçülmeli');
const call = async (q) => { const h = {}; let body; const res = { setHeader(k, v) { h[k.toLowerCase()] = v; }, end(b) { body = b; } }; await render({ query: q }, res); return { code: res.statusCode, h, body }; };
(async () => {
  const n = Object.keys(assets)[0];
  let r = await call({ t: 'asset', s: n }); assert.strictEqual(r.code, 200); assert(/immutable/.test(r.h['cache-control'])); assert.strictEqual(r.body, assets[n]);
  r = await call({ t: 'asset', s: '__proto__' }); assert.strictEqual(r.code === 200 && typeof r.body === 'string', false);
  r = await call({ t: 'asset', s: 'yok.js' }); assert.strictEqual(r.code, 404); assert.strictEqual(r.h['cache-control'], 'no-store');
  r = await call({ t: 'page', s: 'hakkimizda' }); assert.strictEqual(r.code, 200); assert(/<title>Hakkımızda \| RunClub Türkiye<\/title>/.test(r.body)); assert(r.body.includes('/rc-a/'));
  r = await call({ t: 'page', s: 'kvkk' }); assert(/id="ssr-seo"/.test(r.body), 'yasal metin index.html kaynağından okunmaya devam etmeli');
  const gz = (x) => Math.round(zlib.gzipSync(x).length / 1024);
  console.log(`tamam: ham ${Math.round(base.length / 1024)} -> ${Math.round(html.length / 1024)} KB, gzip ${gz(base)} -> ${gz(html)} KB, ${Object.keys(assets).length} parça`);
})().catch((e) => { console.error(e); process.exit(1); });
