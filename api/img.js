// Kulüp logosu / etkinlik görseli için aynı-kaynak görsel aktarıcısı.
// Firebase Storage'da CORS ayarı olmadığından görseller canvas'a çizilip PNG'ye
// dönüştürülemiyor (canvas "tainted" oluyor). Bu uç yalnızca projenin kendi
// Storage klasöründeki görselleri, aynı alan adından geri verir.
const ALLOWED_PREFIX = 'https://firebasestorage.googleapis.com/v0/b/runclubturkiye.firebasestorage.app/o/';
const MAX_BYTES = 4 * 1024 * 1024;

module.exports = async (req, res) => {
  if (req.method !== 'GET') { res.statusCode = 405; return res.end(); }
  const u = String((req.query && req.query.u) || '');
  if (!u.startsWith(ALLOWED_PREFIX) || u.length > 1500) { res.statusCode = 400; return res.end('bad url'); }
  try {
    const r = await fetch(u, { redirect: 'error' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\//.test(type)) { res.statusCode = 404; return res.end(); }
    let buf = Buffer.from(await r.arrayBuffer());
    let outType = type;
    if (buf.length > MAX_BYTES) {
      // Büyük kapak görselleri (4 MB+): paylaşım kartı için 1600px JPEG'e küçült
      let sharp = null; try { sharp = require('sharp'); } catch (e) {}
      if (!sharp) { res.statusCode = 413; return res.end(); }
      buf = await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
      outType = 'image/jpeg';
      if (buf.length > MAX_BYTES) { res.statusCode = 413; return res.end(); }
    }
    res.setHeader('Content-Type', outType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    res.statusCode = 200;
    return res.end(buf);
  } catch (e) {
    res.statusCode = 502;
    return res.end();
  }
};
