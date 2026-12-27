/* 인터넷이 끊겨도 게임이 열리게 한다. 게임 화면은 새 버전을 먼저 찾고, 안 되면 저장해 둔 것을 연다 */
const CACHE = 'ranch-game-v1';
const FILES = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-180.png'];
const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
});
self.addEventListener('activate', e => {
  /* 같은 주소에 있는 다른 앱의 저장분은 건드리지 않는다 */
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ranch-game-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const keep = async (key, res) => { if (res.ok || res.type === 'opaque') await (await caches.open(CACHE)).put(key, res); };

async function page(e) {
  const old = await caches.match('./', { cacheName: CACHE });
  const fresh = fetch(e.request).then(async res => { if (res.ok) await keep('./', res.clone()); return res; });
  e.waitUntil(fresh.catch(() => {}));
  if (!old) return fresh;
  /* 느린 인터넷에서는 4초까지만 기다린다 */
  const late = new Promise(ok => setTimeout(ok, 4000, old));
  return Promise.race([fresh.then(res => res.ok ? res : old).catch(() => old), late]);
}
async function asset(req) {
  const hit = await caches.match(req, { cacheName: CACHE }); if (hit) return hit;
  const res = await fetch(req); await keep(req, res.clone()); return res;
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url); if (req.method !== 'GET') return;
  const here = new URL(self.registration.scope);
  if (req.mode === 'navigate') { if (url.pathname === here.pathname || url.pathname === here.pathname + 'index.html') e.respondWith(page(e)); return; }
  /* 목록에 있는 파일과 글꼴만 맡는다. 나중에 만들 서버 주소(api)는 항상 인터넷으로 간다 */
  if (FONT.test(req.url) || FILES.some(f => f !== './' && url.href === new URL(f, here).href)) e.respondWith(asset(req));
});
/* 첫 방문에서 이미 받은 글꼴도 저장해 둔다 */
self.addEventListener('message', e => {
  const list = (e.data?.keep || []).filter(u => FONT.test(u));
  e.waitUntil(Promise.all(list.map(u => fetch(u, { mode: u.includes('googleapis') ? 'no-cors' : 'cors' }).then(r => keep(u, r)).catch(() => {}))));
});
