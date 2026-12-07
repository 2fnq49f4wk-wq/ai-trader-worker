/* [V33.156] 서비스워커 — ★설치형 앱으로 쓰되, 옛 화면을 되살리지 않는다★
 *
 *   이 저장소는 "배포는 성공했는데 화면이 그대로다" 를 여러 번 겪었다(V33.145 가 판 배너를
 *   넣은 이유다). 서비스워커는 그 문제를 ★증폭시키기 가장 쉬운 장치★ 다 — 흔한 예제처럼
 *   cache-first 로 index.html 을 캐시하면, 앱이 영원히 옛 판을 띄우고 사용자는 지울 방법도 모른다.
 *
 *   그래서 규칙을 뒤집는다:
 *     · HTML·API : ★네트워크 우선★. 캐시는 오프라인일 때만 꺼낸다.
 *     · 아이콘/매니페스트 같은 불변 자산 : 캐시 우선(빨라도 틀릴 수 없다).
 *     · 새 워커는 즉시 인수한다(skipWaiting + clients.claim) — 판이 두 개 도는 시간을 없앤다.
 *   결과: 앱으로 설치해도 온라인이면 언제나 최신 판을 본다. 오프라인이면 마지막 화면이라도 뜬다.
 */
const VER = 'lux-v33.932';
const SHELL = 'shell-' + VER;
const RUNTIME = 'rt-' + VER;
/* [V33.498] 배포 분할 빌드(tools/build-split.mjs)의 /_b/<내용해시>.js|css — 이름이 곧 내용이라 ★영원히 같다★.
   캐시 우선 · 재검증 없음. 판이 바뀌면 HTML 이 새 이름을 부르므로 옛 파일은 안 쓰인다 — 최근 24개만 남긴다.
   VER 과 무관한 캐시 이름이다(워커 판이 바뀌어도 같은 해시는 다시 받지 않는다). */
const BUILD = 'b-immutable';
const BUILD_KEEP = 24;
/* [V33.932] 오프라인 안내 화면(화면 사본이 없을 때만) — 다시 연결되면 저절로 새로고침 */
const OFFLINE_HTML = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>LUX-INV · 오프라인</title>' +
  '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0f17;color:#e8edf6;font:15px/1.6 -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;padding:24px;box-sizing:border-box}' +
  '.b{max-width:420px;text-align:center}h1{font-size:20px;margin:14px 0 6px}p{color:#9aa6bb;margin:6px 0}ul{text-align:left;color:#c8d1e0;font-size:13.5px;padding-left:18px}button{margin-top:16px;min-height:44px;padding:0 22px;border-radius:12px;border:0;background:#2563eb;color:#fff;font-weight:700;font-size:15px}</style></head>' +
  '<body><div class="b"><div style="font-size:42px">📡</div><h1>인터넷 연결 없음</h1><p>LUX-INV 에 연결할 수 없습니다. 연결되면 자동으로 다시 불러옵니다.</p>' +
  '<ul><li>와이파이·모바일 데이터가 켜져 있는지, 비행기 모드가 꺼져 있는지 확인해 주세요.</li><li>공용 와이파이라면 로그인 화면을 먼저 통과해 주세요.</li><li>VPN·광고 차단기를 쓰고 있다면 잠시 꺼 보세요.</li></ul>' +
  '<button onclick="location.reload()">다시 시도</button></div><script>addEventListener("online",function(){location.reload()});</script></body></html>';
const PRECACHE = ['/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
                  '/apple-touch-icon.png', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    // 실패해도 설치는 계속한다 — 아이콘 하나 때문에 앱이 안 깔리면 안 된다.
    await Promise.allSettled(PRECACHE.map((u) => c.add(u)));
    // [V33.932] 첫 방문 뒤 바로 오프라인이 되어도 화면이 뜨게 — 첫 화면 사본을 설치 때 한 번 받아 둔다(온라인이면 언제나 네트워크 판을 쓴다)
    try { const r = await fetch('/', { cache: 'no-cache' }); if (r && r.ok) { const rt = await caches.open(RUNTIME); await rt.put('/', r); } } catch (e2) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== SHELL && k !== RUNTIME && k !== BUILD).map((k) => caches.delete(k)));
    // [V33.498] 내비게이션 미리받기 — 문서 요청이 서비스워커가 깨어나는 동안 ★동시에★ 출발한다.
    //   실측(폰 속도): 재방문 문서가 워커를 거치며 2.4초(첫 방문 0.6초) — 워커 기동을 기다린 뒤에야 받기 시작했다.
    try { if (self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch (e2) {}
    await self.clients.claim();
  })());
});

// 페이지가 "지금 바로 새 판으로" 를 요청할 수 있게 한다(판 배너의 새로고침과 짝).
self.addEventListener('message', (e) => {
  if (e.data === 'lux-skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isApi = url.pathname.startsWith('/api/');
  const isImmutable = PRECACHE.includes(url.pathname);

  if (url.pathname.startsWith('/_b/')) {
    e.respondWith((async () => {
      const c = await caches.open(BUILD);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) {
        await c.put(req, res.clone());
        try { const ks = await c.keys(); for (let i = 0; i < ks.length - BUILD_KEEP; i++) await c.delete(ks[i]); } catch (e3) {}
      }
      return res;
    })());
    return;
  }

  if (isImmutable) {
    // 불변 자산만 캐시 우선 — 내용이 바뀌면 VER 이 바뀌어 캐시가 통째로 갈린다.
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }

  if (isDoc || isApi) {
    // ★네트워크 우선★ — 온라인이면 언제나 서버 판을 쓴다. 캐시는 오프라인 대비 사본일 뿐이다.
    e.respondWith((async () => {
      try {
        // 문서는 미리받기 응답이 있으면 그것(이미 네트워크에서 오는 중) — 없으면 바로 네트워크. 둘 다 ★네트워크★ 다(캐시 아님).
        const pre = (isDoc && e.preloadResponse) ? await e.preloadResponse.catch(() => null) : null;
        const res = pre || await fetch(req);
        if (res && res.ok && isDoc) {
          const c = await caches.open(RUNTIME);
          c.put(req, res.clone());          // 다음 오프라인을 위해 사본만 남긴다
        }
        return res;
      } catch (err) {
        const hit = isDoc ? await caches.match(req, { ignoreSearch: true }) : await caches.match(req);
        if (hit) return hit;
        if (isDoc) {
          const shell = await caches.match('/');
          if (shell) return shell;
          // [V33.932] 화면 사본조차 없으면 JSON 글자 대신 안내 화면 — 종전엔 {"error":"offline"} 이 그대로 떴다
          return new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
        }
        // API 는 오프라인 사실을 ★조용히 숨기지 않는다★ — 화면이 "옛 값" 을 최신처럼 그리면 안 된다.
        return new Response(JSON.stringify({ error: 'offline', offline: true }),
          { status: 503, headers: { 'Content-Type': 'application/json', 'X-Lux-Offline': '1' } });
      }
    })());
    return;
  }

  // 그 외 정적 자산 — 캐시를 먼저 보되 뒤에서 갱신한다(stale-while-revalidate)
  e.respondWith((async () => {
    const hit = await caches.match(req);
    const net = fetch(req).then(async (res) => {
      if (res && res.ok) { const c = await caches.open(RUNTIME); c.put(req, res.clone()); }
      return res;
    }).catch(() => null);
    return hit || (await net) || new Response('', { status: 504 });
  })());
});

/* [V33.677] ★웹 푸시★ — 워커(pushNotifyTick)가 체결 때 보낸 알림을 앱이 닫혀 있어도 띄운다. 누르면 거래 화면으로(열린 창이 있으면 그 창으로). */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'LUX', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'LUX', {
    body: d.body || '', tag: d.tag || undefined, icon: '/icon-192.png', badge: '/icon-192.png',
    data: { url: d.url || '/?p=trades' }, renotify: !!d.tag,
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { try { await c.navigate(url); } catch (err) {} return c.focus(); } }
    return self.clients.openWindow(url);
  })());
});
