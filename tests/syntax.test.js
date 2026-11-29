// index.html içindeki satır içi modül/script bloklarının ve api/functions dosyalarının sözdizimini denetler.
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
let fail = 0;
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const re = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g;
let m, n = 0;
while ((m = re.exec(html))) {
  if (/application\/ld\+json/.test(m[1])) continue;
  const mod = /type="module"/.test(m[1]);
  const f = path.join(os.tmpdir(), `rc_inline_${n++}.${mod ? 'mjs' : 'js'}`);
  fs.writeFileSync(f, m[2]);
  const r = cp.spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status) { fail++; console.error('SYNTAX HATASI (blok ' + n + '):', r.stderr.split('\n').slice(0, 4).join('\n')); }
}
for (const f of ['api/render.js', 'api/sitemap.js', 'api/strava.js', 'api/_cities.js', 'functions/index.js', 'firebase-messaging-sw.js', 'sw.js']) {
  const r = cp.spawnSync(process.execPath, ['--check', path.join(root, f)], { encoding: 'utf8' });
  if (r.status) { fail++; console.error('SYNTAX HATASI:', f, r.stderr.split('\n').slice(0, 3).join('\n')); }
}
console.log(`${n} satır içi blok + dosyalar denetlendi, hata: ${fail}`);
process.exit(fail ? 1 : 0);
