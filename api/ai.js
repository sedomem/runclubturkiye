// Gemini AI proxy'si — admin panelindeki yarış ve blog formları kullanır.
// Gizli anahtar (GEMINI_API_KEY) yalnızca burada, Vercel ortam değişkeninde durur; tarayıcıya hiç gitmez.
// Yalnızca giriş yapmış süper admin / grup admin çağırabilir (Firebase kimlik jetonu sunucuda doğrulanır).
// Model adı sabit değil: Google modelleri sık kapattığı için anahtarın erişebildiği güncel Flash modeli keşfedilir.
const ORIGINS = ['https://www.runclubturkiye.com', 'https://runclubturkiye.com'];
const PROJECT = 'runclubturkiye';
const SUPER_EMAIL = 'sedomem@gmail.com';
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
  return { uid: p.sub, email: (p.email || '').toLowerCase() };
}

const authCache = new Map(); // jeton → bitiş zamanı (sıcak örnekte tekrar sorguyu önler)
async function requireAdmin(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) throw err('Giriş yapmalısın', 401, 'NO_AUTH');
  const idToken = m[1];
  if ((authCache.get(idToken) || 0) > Date.now()) return;
  const u = await verifyIdToken(idToken);
  let ok = u.email === SUPER_EMAIL;
  if (!ok) { // rol, kullanıcının kendi profilinden okunur (Firestore kuralları kendi belgesine izin verir)
    const d = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${u.uid}`, {
      headers: { Authorization: 'Bearer ' + idToken },
    });
    const dj = await d.json().catch(() => ({}));
    ok = d.ok && ADMIN_ROLES.includes(dj.fields && dj.fields.role && dj.fields.role.stringValue);
    if (!ok && !d.ok) throw err('Yetki okunamadı (' + String((dj.error && dj.error.message) || d.status).slice(0, 120) + ')', 403, 'FORBIDDEN');
  }
  if (!ok) throw err('Bu işlem için admin yetkisi gerekli', 403, 'FORBIDDEN');
  authCache.set(idToken, Date.now() + 5 * 60 * 1000);
  if (authCache.size > 200) authCache.clear();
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

// Tek model: araç kombinasyonu 400 verirse tek araca düşer
async function runModel(key, model, { prompt, search, urlCtx, maxTokens }) {
  const tools = [];
  if (search) tools.push({ google_search: {} });
  if (urlCtx) tools.push({ url_context: {} });
  const variants = tools.length > 1 ? [tools, tools.slice(0, 1)] : [tools];
  let last;
  for (const t of variants) {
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
    if (r.status !== 400) break; // 404/429/5xx: araç değiştirmek çözmez, sonraki modele geç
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
  if (req.method === 'GET') return res.status(200).json({ ok: true, keyConfigured: !!key }); // durum kontrolü: key'in kendisi asla dönmez
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST gerekli' });
  if (!key) return res.status(501).json({ error: 'Sunucuda GEMINI_API_KEY tanımlı değil (Vercel → Settings → Environment Variables)', code: 'NO_SERVER_KEY' });
  try {
    await requireAdmin(req);
    const b = await readBody(req);
    if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > 60000) return res.status(400).json({ error: 'prompt geçersiz' });
    const out = await generate(key, {
      prompt: b.prompt, search: !!b.search, urlCtx: !!b.urlCtx,
      maxTokens: Math.min(Math.max(parseInt(b.maxTokens, 10) || 8192, 256), 16384),
    });
    return res.status(200).json({ text: out.text, links: out.links, model: out.model });
  } catch (e) {
    return res.status(e.status && e.status < 600 ? e.status : 502).json({ error: e.message, code: e.code || '' });
  }
};
