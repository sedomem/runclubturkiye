// Gemini AI proxy'si — admin panelindeki yarış ve blog formları kullanır.
// Gizli anahtar (GEMINI_API_KEY) yalnızca burada, Vercel ortam değişkeninde durur; tarayıcıya hiç gitmez.
// Yalnızca giriş yapmış süper admin / grup admin çağırabilir (Firebase kimlik jetonu sunucuda doğrulanır).
// Model adı sabit değil: Google modelleri sık kapattığı için anahtarın erişebildiği güncel Flash modeli keşfedilir.
const ORIGINS = ['https://www.runclubturkiye.com', 'https://runclubturkiye.com'];
const PROJECT = 'runclubturkiye';
const ADMIN_ROLES = ['superadmin', 'groupadmin'];
const G = 'https://generativelanguage.googleapis.com/v1beta';

function cors(req, res) {
  const o = req.headers.origin || '';
  if (ORIGINS.includes(o)) res.setHeader('Access-Control-Allow-Origin', o);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (_) { return {}; } }
  return await new Promise((resolve) => {
    let d = ''; req.on('data', (c) => { d += c; if (d.length > 2e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (_) { resolve({}); } });
  });
}

const err = (message, status, code) => Object.assign(new Error(message), { status, code });

// Tek bir ağ isteğinin sonsuza kadar asılı kalmasını önler (Vercel fonksiyon süresi dolmadan biz hatayı döndürelim).
async function fetchT(url, opts, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, Object.assign({}, opts, { signal: ac.signal })); }
  finally { clearTimeout(t); }
}

// ── Yetki: Firebase kimlik jetonu → süper admin / grup admin mi? ──
// Jeton, Google'ın herkese açık sertifikalarıyla sunucuda doğrulanır (API anahtarı / referer kısıtına bağlı değil).
const crypto = require('crypto');
const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache = { t: 0, certs: {} };
async function certs() {
  if (Date.now() - certCache.t < 60 * 60 * 1000 && Object.keys(certCache.certs).length) return certCache.certs;
  const r = await fetchT(CERTS_URL, {}, 10000);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j) throw err('Google sertifikaları alınamadı', 502);
  certCache = { t: Date.now(), certs: j };
  return j;
}
const b64 = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
async function verifyIdToken(idToken) {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw err('Oturum geçersiz, sayfayı yenileyip tekrar giriş yap', 401, 'NO_AUTH');
  let head, p;
  try { head = JSON.parse(b64(parts[0]).toString()); p = JSON.parse(b64(parts[1]).toString()); }
  catch (_) { throw err('Oturum geçersiz, sayfayı yenileyip tekrar giriş yap', 401, 'NO_AUTH'); }
  const pem = head.alg === 'RS256' && (await certs())[head.kid];
  const sigOk = pem && crypto.createVerify('RSA-SHA256').update(parts[0] + '.' + parts[1]).verify(pem, b64(parts[2]));
  const now = Math.floor(Date.now() / 1000);
  if (!sigOk || p.iss !== 'https://securetoken.google.com/' + PROJECT || p.aud !== PROJECT || !p.sub || p.exp < now) {
    throw err('Oturum süresi dolmuş veya geçersiz, sayfayı yenileyip tekrar giriş yap', 401, 'NO_AUTH');
  }
  return { uid: p.sub };
}

const authCache = new Map(); // jeton → bitiş zamanı (sıcak örnekte tekrar sorguyu önler)
async function requireAdmin(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) throw err('Giriş yapmalısın', 401, 'NO_AUTH');
  const idToken = m[1];
  if ((authCache.get(idToken) || 0) > Date.now()) return;
  const u = await verifyIdToken(idToken);
  // Yetki kaynağı Firestore güvenlik kurallarıdır: kullanıcının KENDİ jetonuyla okuma denenir (sunucuda e-posta/rol sabiti yok)
  const fsGet = (path) => fetchT(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer ' + idToken } }, 10000);
  const own = await fsGet('users/' + u.uid);
  const dj = await own.json().catch(() => ({}));
  let ok = own.ok && ADMIN_ROLES.includes(dj.fields && dj.fields.role && dj.fields.role.stringValue);
  if (!ok) ok = (await fsGet('users?pageSize=1')).ok; // süper admin: kurallar yalnızca ona tüm kullanıcı listesini okutur
  if (!ok) throw err('Bu işlem için admin yetkisi gerekli', 403, 'FORBIDDEN');
  authCache.set(idToken, Date.now() + 5 * 60 * 1000);
  if (authCache.size > 200) authCache.clear();
}

// ── Web araması (ücretsiz): Gemini'nin Google Search aracı ücretsiz kotada kapalı, sunucu IP'si arama motorlarında engelli.
// Çözüm: arama sonuç sayfasını Gemini'nin kendi sayfa okuyucusu (ücretsiz url_context) okur, sonuç URL'lerini çıkarır. ──
const SKIP_HOST = /(^|\.)(youtube\.com|youtu\.be|facebook\.com|instagram\.com|twitter\.com|x\.com|pinterest\.[a-z.]+|tiktok\.com|linkedin\.com|reddit\.com|duckduckgo\.com|bing\.com|google\.[a-z.]+|gstatic\.com|w3\.org|schema\.org)$/i;
function cleanUrls(list, max) {
  const seen = new Set(), out = [];
  for (const raw of list) {
    let u; try { u = new URL(String(raw).replace(/&amp;/g, '&')); } catch (_) { continue; }
    if (!/^https?:$/.test(u.protocol) || SKIP_HOST.test(u.hostname)) continue;
    const k = u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '');
    if (seen.has(k)) continue;
    seen.add(k); out.push(u.href);
    if (out.length >= max) break;
  }
  return out;
}
const SEARCH_PAGES = (q) => ['https://html.duckduckgo.com/html/?q=' + q, 'https://lite.duckduckgo.com/lite/?q=' + q];
async function searchWeb(key, query, max, deadline) {
  const q = encodeURIComponent(query);
  for (const page of SEARCH_PAGES(q)) {
    if (Date.now() >= deadline) break;
    try {
      const r = await generate(key, {
        prompt: 'Şu arama sonucu sayfasını oku: ' + page + '\nİlk 8 organik sonucun GERÇEK hedef URL\'lerini (arama motorunun yönlendirme bağlantısı değil) her satıra bir tane yaz; başka hiçbir şey yazma. Sayfayı okuyamazsan hiçbir şey yazma, URL uydurma.',
        urlCtx: true, maxTokens: 1500,
      }, deadline);
      const urls = cleanUrls(r.text.match(/https?:\/\/[^\s)>\]"'`*]+/g) || [], max);
      if (urls.length) return urls;
    } catch (e) { if (['BAD_KEY', 'QUOTA', 'BUSY'].includes(e.code)) throw e; }
  }
  return [];
}

// ── Gemini: model keşfi + çağrı ──
let lastGood = null;                          // çalışan son model (sıcak örnekte hatırlanır)
let listCache = { t: 0, names: [] };

async function listModels(key) {
  if (listCache.names.length && Date.now() - listCache.t < 60 * 60 * 1000) return listCache.names;
  const r = await fetchT(G + '/models?pageSize=200', { headers: { 'x-goog-api-key': key } }, 10000);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = (d.error && d.error.message) || 'HTTP ' + r.status;
    if ((r.status === 400 && /API key/i.test(m)) || r.status === 403) throw err('Sunucudaki GEMINI_API_KEY geçersiz veya yetkisiz — Vercel\'de güncelle', 502, 'BAD_KEY');
    throw err('Model listesi alınamadı: ' + m, 502);
  }
  const ver = (n) => { const m = n.match(/^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/); return m ? [parseFloat(m[1]), m[2] ? 0 : 1] : null; };
  const names = (d.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
  const stable = names.filter((n) => ver(n)).sort((a, b) => { const x = ver(a), y = ver(b); return y[0] - x[0] || y[1] - x[1]; });
  const alias = ['gemini-flash-latest', 'gemini-flash-lite-latest'].filter((n) => names.includes(n));
  listCache = { t: Date.now(), names: [...new Set([...stable, ...alias])] };
  return listCache.names;
}

// Tek model çağrısı (yalnızca ücretsiz url_context aracı)
async function runModel(key, model, { prompt, urlCtx, maxTokens }) {
  const t = urlCtx ? [{ url_context: {} }] : [];
  let last;
  {
    const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens } };
    if (t.length) body.tools = t;
    const r = await fetchT(`${G}/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body),
    }, 15000);
    const d = await r.json().catch(() => ({}));
    if (r.ok && !d.error) {
      const c = d.candidates && d.candidates[0];
      const text = ((c && c.content && c.content.parts) || []).filter((p) => p.text).map((p) => p.text).join('');
      if (!text) throw err('boş yanıt' + (c && c.finishReason ? ' (' + c.finishReason + ')' : ''), 502);
      const links = ((c.groundingMetadata && c.groundingMetadata.groundingChunks) || []).map((x) => x.web && x.web.uri).filter(Boolean);
      return { text, links, model };
    }
    const msg = (d.error && d.error.message) || 'HTTP ' + r.status;
    if ((r.status === 400 && /API key/i.test(msg)) || (r.status === 403 && /key|permission|denied/i.test(msg))) {
      throw err('Sunucudaki GEMINI_API_KEY geçersiz veya yetkisiz — Vercel\'de güncelle', 502, 'BAD_KEY');
    }
    last = err(msg, r.status, r.status === 429 ? 'QUOTA' : '');
  }
  throw last;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isBusy = (e) => [500, 502, 503, 504].includes(e.status) || /high demand|overloaded|unavailable|try again/i.test(e.message || '');
const goneModels = new Set(); // "artık yok" diyen modeller bu örnekte bir daha denenmez
const isGone = (e) => e.status === 404 || /no longer available|not found/i.test(e.message || '');

// Modelleri dener; Google "yoğunluk" (503) verirse bekleyip tekrar dener (geçici durum).
// `deadline` (Date.now() + ms): Vercel fonksiyonunun süresi dolup 504 (boş, JSON'suz) dönmeden
// biz kendi anlaşılır hatamızı döndürelim diye tüm denemeler bu sınırın içinde kalır.
async function generate(key, opts, deadline) {
  const DELAYS = [0, 1500, 3000, 5000];
  let errs = [];
  for (let round = 0; round < DELAYS.length; round++) {
    if (Date.now() >= deadline) break;
    if (DELAYS[round]) await sleep(Math.min(DELAYS[round], Math.max(0, deadline - Date.now())));
    if (Date.now() >= deadline) break;
    errs = []; let quota = 0, busy = 0, tried = 0;
    let models;
    try { models = (await listModels(key)).slice(0, 6); } catch (e) { if (e.code === 'BAD_KEY') throw e; models = []; }
    models = models.filter((m) => !goneModels.has(m));
    if (lastGood) models = [lastGood, ...models.filter((m) => m !== lastGood)];
    if (!models.length) throw err('Bu API key ile kullanılabilir Gemini Flash modeli bulunamadı', 502);
    for (const m of models.slice(0, 6)) {
      if (Date.now() >= deadline) break;
      tried++;
      try { const r = await runModel(key, m, opts); lastGood = m; return r; }
      catch (e) {
        if (e.code === 'BAD_KEY') throw e;
        if (e.code === 'QUOTA') quota++;
        else if (isBusy(e)) busy++;
        if (isGone(e)) { goneModels.add(m); if (lastGood === m) lastGood = null; }
        errs.push(m + ': ' + String(e.message).replace(/\s+/g, ' ').slice(0, 90));
      }
    }
    if (quota && quota === tried) throw err('Gemini ücretsiz kotası doldu — birkaç dakika sonra tekrar dene → ' + errs.join(' | '), 429, 'QUOTA');
    if (!busy && !quota) break;            // yoğunluk/kota değil (ör. model kapalı): beklemek çözmez
  }
  // Gerçek Google hata metnini sakla, göster — "aşırı yoğun" genellemesi gerçek sebebi (kota/izin/vb.) gizleyebilir.
  if (errs.some((x) => /high demand|overloaded|unavailable/i.test(x))) {
    throw err('Google Gemini şu an aşırı yoğun (geçici) → ' + errs.join(' | '), 503, 'BUSY');
  }
  if (!errs.length) throw err('Gemini zaman aşımına uğradı (yanıt çok uzun sürdü) — tekrar dene', 504, 'TIMEOUT');
  throw err('Hiçbir Gemini modeli yanıt vermedi → ' + errs.join(' | '), 502);
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  const key = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, keyConfigured: !!key }); // durum kontrolü: key'in kendisi asla dönmez
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST gerekli' });
  if (!key) return res.status(501).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil (Vercel → Settings → Environment Variables)', code: 'NO_SERVER_KEY' });
  try {
    await requireAdmin(req);
    const b = await readBody(req);
    if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > 60000) return res.status(400).json({ error: 'prompt geçersiz' });
    let prompt = b.prompt, urlCtx = !!b.urlCtx, sources = [];
    // Toplam bütçe: Vercel fonksiyon süresi dolup (platformun kendi, JSON'suz) 504'ünü dönmeden
    // biz anlaşılır bir hatayla (veya sonuçla) yanıt verelim — plan ne olursa olsun güvenli pay bırakır.
    const deadline = Date.now() + 100000; // vercel.json → api/ai.js maxDuration:120, pay bırak
    if (b.search) { // arama sunucuda yapılır, bulunan sayfalar Gemini'ye okutulur
      const q = String(b.query || '').trim().slice(0, 200);
      if (q.length < 3) return res.status(400).json({ error: 'arama sorgusu gerekli' });
      sources = await searchWeb(key, q, 6, deadline);
      if (!sources.length) throw err('Web araması sonuç vermedi — linki yapıştırıp tekrar dene', 502, 'NO_SEARCH');
      prompt += '\n\nİNCELENECEK KAYNAK SAYFALAR (bu sayfaları oku, bilgiyi buradan al; okuyamadığını kullanma):\n' + sources.join('\n');
      urlCtx = true;
    }
    const out = await generate(key, { prompt, urlCtx, maxTokens: Math.min(Math.max(parseInt(b.maxTokens, 10) || 8192, 256), 16384) }, deadline);
    return res.status(200).json({ text: out.text, links: sources.length ? sources : out.links, model: out.model });
  } catch (e) {
    return res.status(e.status && e.status < 600 ? e.status : 502).json({ error: e.message, code: e.code || '' });
  }
};
