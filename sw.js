// Service worker: všetky hry sa uložia do Questu, takže fungujú aj bez internetu.
// Keď je internet, vždy sa najprv pýta GitHubu na novú verziu (no-cache = overí, či sa súbor zmenil)
// a uloženú kópiu obnoví; keď GitHub do TIMEOUT ms neodpovie alebo internet nie je, použije uloženú.
// Pri pridaní nového súboru ho dopíš do FILES a zvýš číslo v CACHE.
const CACHE = 'webxr-hry-v3';
const TIMEOUT = 4000;
const FILES = [
  './', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'lib/three/three.module.js', 'lib/three/addons/loaders/GLTFLoader.js',
  'lib/three/addons/utils/BufferGeometryUtils.js', 'lib/three/addons/environments/RoomEnvironment.js',
  'kocky/', 'hladanie/', 'portaly/', 'portaly/boss.glb',
  'plumber/', 'plumber/logic.js', 'plumber/levels.js',
  'modely/', 'modely/boss.glb',
  'digital_twin/',
];

const keyOf = url => { const u = new URL(url, self.location); return u.origin + u.pathname; };   // bez ?…

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.all(FILES.map(async f => {
    const res = await fetch(f, { cache: 'no-cache' });
    if (res.ok) await cache.put(keyOf(f), res);
  }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.includes('/pc/')) return;   // modely z počítača (server.py) sa neukladajú
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = keyOf(req.url);
    const net = fetch(req.url, { cache: 'no-cache' }).then(res => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    });
    net.catch(() => {});
    const saved = await cache.match(key);
    if (!saved) return net;
    return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(() => r(saved), TIMEOUT))]);
  })());
});
