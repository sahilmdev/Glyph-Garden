// Builds the browser extension from index.html.
//   node build-extension.js
// Output: ./extension (load unpacked) and ./glyph-garden-extension.zip (upload to stores)
//
// The site is already split into css/ and js/ files with no inline <script>, which is what
// Manifest V3 requires, so the build only copies them. Web fonts are dropped so a new tab
// never contacts a font server.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'extension');
const VERSION = '1.3.0';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (/<script>(?!\s*<\/script>)/.test(html)) throw new Error('index.html has an inline <script>; extensions cannot run it');

const page = html
  .replace(/<link rel="preconnect"[^>]*>\n?/g, '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>\n?/g, '')
  .replace('<title>Glyph Garden</title>', '<title>New Tab</title>');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'newtab.html'), page);
for (const dir of ['css', 'js']) fs.cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });

const manifest = {
  manifest_version: 3,
  name: 'Glyph Garden — New Tab',
  short_name: 'Glyph Garden',
  version: VERSION,
  description: 'Replaces your new tab with animated ASCII animals swimming and flying behind a search box.',
  chrome_url_overrides: { newtab: 'newtab.html' },
  // search: default engine · geolocation: local weather (only when asked) · bookmarks + topSites: the shortcut import list · favicon: site icons on shortcuts
  permissions: ['search', 'geolocation', 'bookmarks', 'topSites', 'favicon'],
  // search suggestions + weather lookups (only ever called with what the user typed / chose)
  host_permissions: ['https://suggestqueries.google.com/*', 'https://duckduckgo.com/*', 'https://api.open-meteo.com/*',
    'https://geocoding-api.open-meteo.com/*', 'https://api.bigdatacloud.net/*'],
  icons: { 16: 'icons/16.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  browser_specific_settings: { gecko: { id: 'glyph-garden@example.com', strict_min_version: '109.0' } },
};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));

/* ---------- icons: a small manta made of tiles, drawn without any libraries ---------- */
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function icon(size) {
  const px = Buffer.alloc(size * size * 4), grid = Math.max(2, Math.round(size / 14)), r = size * .22;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    // rounded square mask
    const dx = Math.max(0, Math.abs(x + .5 - size / 2) - (size / 2 - r)), dy = Math.max(0, Math.abs(y + .5 - size / 2) - (size / 2 - r));
    if (dx * dx + dy * dy > r * r) continue;
    let c = [8, 10, 18];
    // tile grid
    const gx = Math.floor(x / grid), gy = Math.floor(y / grid), inTile = x % grid !== 0 && y % grid !== 0;
    const u = ((gx + .5) * grid - size * .55) / size, v = ((gy + .5) * grid - size * .5) / size;
    const t = (u + .3) / .6, hw = .42 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, t)))), .6);
    if (t > 0 && t < 1 && Math.abs(v) < hw && inTile) {
      const rel = Math.abs(v) / hw;
      c = rel < .25 ? [40, 60, 150] : rel < .75 ? [70, 110, 225] : [150, 185, 255];
      if (Math.abs(u - .02) < .07 && Math.abs(Math.abs(v) - .14) < .06) c = [225, 235, 255];
    } else if (inTile && size >= 48 && (gx + gy) % 7 === 0 && Math.abs(v) > .3) c = [18, 24, 44];
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  return png(size, px);
}
for (const s of [16, 48, 128]) fs.writeFileSync(path.join(OUT, 'icons', s + '.png'), icon(s));

/* ---------- zip (store upload) using PowerShell on Windows or zip elsewhere ---------- */
const zip = path.join(ROOT, 'glyph-garden-extension.zip');
fs.rmSync(zip, { force: true });
const { execSync } = require('child_process');
try {
  if (process.platform === 'win32') execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${OUT}\\*' -DestinationPath '${zip}' -Force"`);
  else execSync(`cd "${OUT}" && zip -qr "${zip}" .`);
  console.log('zip  ->', zip);
} catch (e) { console.log('zip step skipped:', e.message); }
console.log('built ->', OUT);
