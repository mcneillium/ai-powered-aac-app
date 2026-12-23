const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'web-build');

// Always export an offline guest client. Do not embed configured cloud keys,
// production endpoints from .env, or a developer's shell overrides.
const env = { ...process.env, EXPO_NO_DOTENV: '1', NODE_ENV: 'production' };
for (const key of Object.keys(env)) {
  if (key.startsWith('EXPO_PUBLIC_')) delete env[key];
}
execFileSync(process.execPath, [
  require.resolve('expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', 'web-build',
], { cwd: root, env, stdio: 'inherit' });

const index = path.join(out, 'index.html');
const html = fs.readFileSync(index, 'utf8');
if (!html.includes('</body>')) throw new Error('Missing Expo document body');
fs.writeFileSync(index, html.replace('</body>', '<script defer src="/voice-register.js"></script>\n</body>'));

// Only explicitly shipped static resources. Never walk arbitrary public
// uploads, configuration, source maps, generated metadata, or API paths.
const files = ['index.html', 'favicon.ico', 'voice-register.js'];
for (const dir of ['assets', '_expo/static']) {
  const items = fs.readdirSync(path.join(out, dir), { recursive: true });
  for (const item of items) {
    const file = dir + '/' + item.split(path.sep).join('/');
    if (/[-.][a-f0-9]{32}(?:@[234]x)?\.(js|css|ttf|png|json|woff2?|webp|svg)$/.test(file)) files.push(file);
  }
}
const manifest = files.sort().map(file => ({
  path: '/' + file,
  integrity: 'sha256-' + createHash('sha256').update(fs.readFileSync(path.join(out, file))).digest('base64'),
}));
if (!manifest.some(entry => entry.path.startsWith('/_expo/static/js/'))) {
  throw new Error('No application bundle in offline manifest');
}

function worker() {
  const prefix = 'voice-aac-guest-shell-';
  const cacheName = prefix + VERSION;
  const allowed = new Set(MANIFEST.map(entry => entry.path));
  self.addEventListener('install', event => {
    // addAll commits atomically. Subresource integrity rejects a mixed
    // deployment or a successful HTML fallback in place of a missing asset.
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
      MANIFEST.map(entry => new Request(entry.path, {
        integrity: entry.integrity, credentials: 'omit', redirect: 'error', cache: 'reload',
      }))
    )));
  });
  // Never skip waiting or reload a live communication session. Keep the
  // previous cache until all clients using the old worker have closed.
  self.addEventListener('activate', event => {
    event.waitUntil(caches.keys()
      .then(names => Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
        .map(name => caches.delete(name))))
      .then(() => self.clients.claim()));
  });
  self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || url.search
      || request.headers.has('authorization') || request.headers.has('range')) return;
    const key = url.pathname === '/' && request.mode === 'navigate' ? '/index.html' : url.pathname;
    if (!allowed.has(key)) return;
    event.respondWith(caches.open(cacheName).then(cache => cache.match(key))
      .then(hit => hit || fetch(request)));
  });
}

const payload = 'const MANIFEST = ' + JSON.stringify(manifest) + ';\n(' + worker.toString() + ')();\n';
const version = createHash('sha256').update(payload).digest('hex');
fs.writeFileSync(path.join(out, 'voice-worker.js'), 'const VERSION = "' + version + '";\n' + payload);
console.log('Offline shell', version, manifest.length, 'files');
