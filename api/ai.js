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

// ── Yetki: Firebase kimlik jetonu → süper admin / grup admin mi? ──
// Jeton, Google'ın herkese açık sertifikalarıyla sunucuda doğrulanır (API anahtarı / referer kısıtına bağlı değil).
const crypto = require('crypto');
const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache = { t: 0, certs: {} };
async function certs() {
  if (Date.now() - certCache.t < 60 * 60 * 1000 && Object.keys(certCache.certs).length) return certCache.certs;
  const r = await fetch(CERTS_URL);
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
  const fsGet = (path) => fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer ' + idToken } });
  const own = await fsGet('users/' + u.uid);
  const dj = await own.json().catch(() => ({}));
  let ok = own.ok && ADMIN_ROLES.includes(dj.fields && dj.fields.role && dj.fields.role.stringValue);
  if (!ok) ok = (await fsGet('users?pageSize=1')).ok; // süper admin: kurallar yalnızca ona tüm kullanıcı listesini okutur
  if (!ok) throw err('Bu işlem için admin yetkisi gerekli', 403, 'FORBIDDEN');
  authCache.set(idToken, Date.now() + 5 * 60 * 1000);
  if (authCache.size > 200) authCache.clear();
}

// ── Web araması (ücretsiz): Gemini'nin Google Search aracı ücretsiz kotada kapalı → sonuç sayfaları burada bulunur, Gemini yalnızca okur ──
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const SKIP_HOST = /(^|\.)(youtube\.com|youtu\.be|facebook\.com|instagram\.com|twitter\.com|x\.com|pinterest\.[a-z.]+|tiktok\.com|linkedin\.com|reddit\.com|duckduckgo\.com|bing\.com|microsoft\.com|mojeek\.com|brave\.com|startpage\.com|google\.[a-z.]+|gstatic\.com|w3\.org|schema\.org)$/i;
const decodeEnt = (u) => u.replace(/&amp;/g, '&');
function cleanUrls(list, max) {
  const seen = new Set(), out = [];
  for (const raw of list) {
    let u; try { u = new URL(decodeEnt(raw)); } catch (_) { continue; }
    if (!/^https?:$/.test(u.protocol) || SKIP_HOST.test(u.hostname)) continue;
    const k = u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '');
    if (seen.has(k)) continue;
    seen.add(k); out.push(u.href);
    if (out.length >= max) break;
  }
  return out;
}
const HDR = { 'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.5', Accept: 'text/html,application/xhtml+xml' };
const hrefs = (h) => [...h.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
const head = (h) => (/<title>([^<]*)/i.exec(h) || [, ''])[1].slice(0, 80) + ' | ' + h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
async function page(url, opt) {
  const r = await fetch(url, opt);
  return { status: r.status, h: await r.text() };
}
// Arama motorları: biri sunucu IP'sini engellerse sıradaki denenir. Her biri { status, urls, head } döner.
const ENGINES = {
  async bing(q) {
    const { status, h } = await page('https://www.bing.com/search?setlang=tr&cc=TR&q=' + encodeURIComponent(q), { headers: HDR });
    const urls = [];
    for (const blk of h.split('class="b_algo"').slice(1)) {
      const m = /<a[^>]+href="([^"]+)"/.exec(blk); if (!m) continue;
      let href = decodeEnt(m[1]);
      try { // Bing izleme bağlantısı: ...&u=a1<base64url(hedef)>
        const u = new URL(href), t = u.searchParams.get('u');
        if (/bing\.com$/i.test(u.hostname) && t && /^a1/.test(t)) href = Buffer.from(t.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
      } catch (_) {}
      urls.push(href);
    }
    return { status, urls: urls.length ? urls : hrefs(h), head: head(h) };
  },
  async mojeek(q) {
    const { status, h } = await page('https://www.mojeek.com/search?q=' + encodeURIComponent(q), { headers: HDR });
    return { status, urls: hrefs(h), head: head(h) };
  },
  async brave(q) {
    const { status, h } = await page('https://search.brave.com/search?source=web&q=' + encodeURIComponent(q), { headers: HDR });
    return { status, urls: hrefs(h), head: head(h) };
  },
  async startpage(q) {
    const { status, h } = await page('https://www.startpage.com/do/dsearch?query=' + encodeURIComponent(q), { headers: HDR });
    return { status, urls: hrefs(h), head: head(h) };
  },
  async ddg(q) {
    const { status, h } = await page('https://lite.duckduckgo.com/lite/', { method: 'POST', headers: { ...HDR, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ q, kl: 'tr-tr' }).toString() });
    return { status, urls: hrefs(h), head: head(h) };
  },
};
const SEARCH_ORDER = ['bing', 'mojeek', 'brave', 'startpage', 'ddg'];
async function searchWeb(q, max = 6) {
  for (const n of SEARCH_ORDER) {
    try { const { urls } = await ENGINES[n](q); const c = cleanUrls(urls, max); if (c.length) return c; } catch (_) {}
  }
  return [];
}

// ── Gemini: model keşfi + çağrı ──
let lastGood = null;                          // çalışan son model (sıcak örnekte hatırlanır)
let listCache = { t: 0, names: [] };

async function listModels(key) {
  if (listCache.names.length && Date.now() - listCache.t < 60 * 60 * 1000) return listCache.names;
  const r = await fetch(G + '/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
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
    const r = await fetch(`${G}/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body),
    });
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

async function generate(key, opts) {
  const errs = []; let quota = 0, tried = 0;
  const tryList = async (ms) => {
    for (const m of ms) {
      tried++;
      try { const r = await runModel(key, m, opts); lastGood = m; return r; }
      catch (e) {
        if (e.code === 'BAD_KEY') throw e;
        if (e.code === 'QUOTA') quota++;
        errs.push(m + ': ' + String(e.message).replace(/\s+/g, ' ').slice(0, 110));
      }
    }
    return null;
  };
  const cached = lastGood;
  let res = cached ? await tryList([cached]) : null;
  if (!res) {
    lastGood = null; listCache = cached ? { t: 0, names: [] } : listCache; // hatırlanan model bozulduysa listeyi yenile
    const found = (await listModels(key)).filter((m) => m !== cached).slice(0, 6);
    if (!found.length && !cached) throw err('Bu API key ile kullanılabilir Gemini Flash modeli bulunamadı', 502);
    res = await tryList(found);
  }
  if (res) return res;
  if (quota && quota === tried) throw err('Gemini ücretsiz kotası doldu — birkaç dakika sonra tekrar dene', 429, 'QUOTA');
  throw err('Hiçbir Gemini modeli yanıt vermedi → ' + errs.join(' | '), 502);
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  const key = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') {
    if (req.query && req.query.diagai && key) { // GEÇİCİ-TANI: arama sayfasını Gemini'nin okuyucusu okuyabiliyor mu?
      const q = encodeURIComponent(String(req.query.diagai).slice(0, 120)), o = {};
      const urls = { google: 'https://www.google.com/search?hl=tr&q=' + q, ddg: 'https://html.duckduckgo.com/html/?q=' + q, bing: 'https://www.bing.com/search?setlang=tr&q=' + q, brave: 'https://search.brave.com/search?q=' + q };
      await Promise.all(Object.keys(urls).map(async (n) => {
        try { const r = await generate(key, { prompt: 'Şu arama sonucu sayfasını oku ve ilk 5 sonucun başlığını ve URL\'sini listele. Sayfayı okuyamazsan "OKUNAMADI" yaz, uydurma: ' + urls[n], urlCtx: true, maxTokens: 1500 }); o[n] = { model: r.model, text: r.text.slice(0, 600) }; }
        catch (e) { o[n] = { error: String(e.message).slice(0, 200) }; }
      }));
      return res.status(200).json(o);
    }
    if (req.query && req.query.diag) { // GEÇİCİ-TANI
      const q = String(req.query.diag).slice(0, 120), o = {};
      await Promise.all(Object.keys(ENGINES).map(async (n) => { try { const r = await ENGINES[n](q); o[n] = { status: r.status, raw: r.urls.length, urls: cleanUrls(r.urls, 5), head: r.urls.length ? undefined : r.head }; } catch (e) { o[n] = { error: e.message }; } }));
      return res.status(200).json(o);
    }
    return res.status(200).json({ ok: true, keyConfigured: !!key }); // durum kontrolü: key'in kendisi asla dönmez
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST gerekli' });
  if (!key) return res.status(501).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil (Vercel → Settings → Environment Variables)', code: 'NO_SERVER_KEY' });
  try {
    await requireAdmin(req);
    const b = await readBody(req);
    if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > 60000) return res.status(400).json({ error: 'prompt geçersiz' });
    let prompt = b.prompt, urlCtx = !!b.urlCtx, sources = [];
    if (b.search) { // arama sunucuda yapılır, bulunan sayfalar Gemini'ye okutulur
      const q = String(b.query || '').trim().slice(0, 200);
      if (q.length < 3) return res.status(400).json({ error: 'arama sorgusu gerekli' });
      sources = await searchWeb(q);
      if (!sources.length) throw err('Web araması sonuç vermedi — linki yapıştırıp tekrar dene', 502, 'NO_SEARCH');
      prompt += '\n\nİNCELENECEK KAYNAK SAYFALAR (bu sayfaları oku, bilgiyi buradan al; okuyamadığını kullanma):\n' + sources.join('\n');
      urlCtx = true;
    }
    const out = await generate(key, { prompt, urlCtx, maxTokens: Math.min(Math.max(parseInt(b.maxTokens, 10) || 8192, 256), 16384) });
    return res.status(200).json({ text: out.text, links: sources.length ? sources : out.links, model: out.model });
  } catch (e) {
    return res.status(e.status && e.status < 600 ? e.status : 502).json({ error: e.message, code: e.code || '' });
  }
};
