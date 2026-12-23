// RunClubTürkiye — Cloudflare Worker. Vercel'deki api/*.js fonksiyonları aynen kullanılır; burada yalnızca
// yönlendirme (vercel.json rewrites karşılığı) ve istek/yanıt uyarlaması yapılır.
import shell from './shell.json';
import render from '../api/render.js';
import sitemap from '../api/sitemap.js';
import strava from '../api/strava.js';
import ai from '../api/ai.js';

render.preset(shell.legal, shell.html);

const PAGE = /^\/(yaris-takvimi|kulupler|haberler|etkinlikler|topluluk|tartismalar|firsatlar|hakkimizda|iletisim|sss|kvkk|gizlilik|kullanim-kosullari|cerez-politikasi)$/;
const DETAIL = /^\/(haber|yaris|kulup|etkinlik|kulupler)\/([^/]+)$/;
const IMG_PREFIX = 'https://firebasestorage.googleapis.com/v0/b/runclubturkiye.firebasestorage.app/o/';

function route(url) {
  const p = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  let m;
  if ((m = PAGE.exec(p))) return [render, { t: 'page', s: m[1] }];
  if ((m = DETAIL.exec(p))) return [render, { t: m[1] === 'kulupler' ? 'city' : m[1], s: m[2] }];
  if (p === '/sitemap.xml') return [sitemap, { type: 'index' }];
  if ((m = /^\/sitemap-([a-z]+)\.xml$/.exec(p))) return [sitemap, { type: m[1] }];
  if (p === '/api/strava') return [strava, {}];
  if (p === '/api/ai') return [ai, {}];
  return null;
}

// Vercel tarzı (req, res) işleyicisini Fetch API'ye bağlar.
async function run(handler, query, request) {
  const headers = new Headers();
  let status = 200, body = null;
  const res = {
    set statusCode(v) { status = v; }, get statusCode() { return status; },
    setHeader(k, v) { headers.set(k, v); return res; },
    status(c) { status = c; return res; },
    json(o) { headers.set('Content-Type', 'application/json; charset=utf-8'); body = JSON.stringify(o); },
    end(b) { if (b !== undefined) body = b; },
  };
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const req = { method: request.method === 'HEAD' ? 'GET' : request.method, headers: Object.fromEntries(request.headers), query, body: hasBody ? (await request.text()).slice(0, 2e5) || '{}' : undefined };
  await handler(req, res);
  return new Response(status === 204 || request.method === 'HEAD' ? null : body, { status, headers });
}

// Paylaşım kartı görselleri: yalnız projenin kendi Storage klasörü. (Cloudflare'de yanıt boyutu sınırı olmadığından küçültme gerekmez.)
async function image(url) {
  const u = url.searchParams.get('u') || '';
  if (!u.startsWith(IMG_PREFIX) || u.length > 1500) return new Response('bad url', { status: 400 });
  const r = await fetch(u, { redirect: 'manual' });
  const type = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\//.test(type)) return new Response(null, { status: 404 });
  return new Response(r.body, { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let res;
    try {
      const r = route(url);
      if (url.pathname === '/api/img') res = request.method === 'GET' ? await image(url) : new Response(null, { status: 405 });
      else if (r) res = await run(r[0], r[1], request);
      else if (url.pathname.startsWith('/api/')) res = new Response('Not found', { status: 404 });
      else res = await env.ASSETS.fetch(request);
    } catch (e) {
      console.error(url.pathname, e && e.stack);
      res = new Response('Sunucu hatası', { status: 500, headers: { 'Cache-Control': 'no-store' } });
    }
    if (url.hostname.endsWith('.workers.dev')) { res = new Response(res.body, res); res.headers.set('X-Robots-Tag', 'noindex, nofollow'); }
    return res;
  },
};
