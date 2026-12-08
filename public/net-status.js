/* [V33.932] 연결 상태 · 오류 설명 · 연결 진단 — 사용자 12/7 "인터넷 연결 안 되어 있을 때 표시 · 오류 번호에 설명 · 사용자 쪽 문제면 해결 방법/진단 도구".
 *  ① 오프라인: 화면 위에 '인터넷 연결 없음' 띠 + 마지막으로 받은 시각 · 무한 '로딩 중…' 칸은 '오프라인 — 연결되면 불러옵니다' 로 바꾼다 · 다시 연결되면 자동 새로고침.
 *  ② 오류 설명: luxErrExplain(msg) — HTTP 번호·브라우저 오류 문구를 한국어 설명 + 누구 쪽 문제인지 + 해결 방법으로.
 *  ③ 연결 진단: luxDiag.open() — 인터넷·서버·데이터 서버·기기 시계·앱 캐시(서비스워커)·저장소를 점검하고, 문제마다 고치는 버튼/방법.
 *  비용: 진단을 열 때만 요청 2~3건(사람이 누를 때만) · 평소엔 요청 0. */
(function () {
  "use strict";
  if (window.luxNet) return;
  var D = document, H = D.documentElement;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ── ② 오류 설명표 ── who: me(사용자 기기·네트워크) / srv(우리 서버) / both */
  var HTTP = {
    400: ["잘못된 요청", "보낸 값의 형식이 맞지 않습니다.", "srv", "새로고침 뒤 다시 해 보세요."],
    401: ["로그인 필요", "로그인이 풀렸거나 만료되었습니다.", "me", "다시 로그인해 주세요."],
    403: ["접근 거부", "이 기능을 쓸 권한이 없거나, 보안 장치가 요청을 막았습니다.", "both", "로그인 상태를 확인하고, VPN·광고 차단기를 끄고 다시 해 보세요."],
    404: ["찾을 수 없음", "요청한 자료나 종목이 없습니다.", "srv", "종목 코드(예: 005930.KS · AAPL)를 확인해 주세요."],
    408: ["요청 시간 초과", "응답을 기다리다 시간이 지났습니다.", "both", "인터넷 상태를 확인하고 다시 해 보세요."],
    409: ["충돌", "같은 작업이 동시에 처리 중입니다.", "srv", "잠시 뒤 다시 해 보세요."],
    413: ["요청이 너무 큼", "보낸 자료가 허용 크기를 넘었습니다.", "me", "자료를 줄여서 다시 보내 주세요."],
    429: ["요청이 너무 잦음", "짧은 시간에 요청이 몰려 잠시 막혔습니다.", "both", "1분쯤 기다렸다가 다시 해 보세요."],
    500: ["서버 내부 오류", "우리 서버에서 처리 중 오류가 났습니다.", "srv", "잠시 뒤 다시 해 보세요. 계속되면 알려 주세요."],
    502: ["게이트웨이 오류", "서버 사이의 연결이 잠깐 끊겼습니다.", "srv", "잠시 뒤 다시 해 보세요."],
    503: ["일시적으로 사용 불가", "서버가 잠시 쉬고 있거나, 기기가 오프라인입니다.", "both", "인터넷 연결을 확인하고 잠시 뒤 다시 해 보세요."],
    504: ["응답 시간 초과", "서버 응답이 너무 늦었습니다.", "srv", "잠시 뒤 다시 해 보세요."],
    520: ["알 수 없는 서버 응답", "서버가 예상 못 한 응답을 보냈습니다(Cloudflare 520).", "srv", "잠시 뒤 다시 해 보세요."],
    521: ["서버 꺼짐", "원본 서버가 응답하지 않습니다(Cloudflare 521).", "srv", "잠시 뒤 다시 해 보세요."],
    522: ["연결 시간 초과", "서버와 연결을 맺지 못했습니다(Cloudflare 522).", "srv", "잠시 뒤 다시 해 보세요."],
    523: ["서버에 닿을 수 없음", "서버 경로를 찾지 못했습니다(Cloudflare 523).", "srv", "잠시 뒤 다시 해 보세요."],
    524: ["처리 시간 초과", "서버 처리가 너무 오래 걸렸습니다(Cloudflare 524).", "srv", "잠시 뒤 다시 해 보세요."],
    525: ["보안 연결(SSL) 실패", "서버 사이의 HTTPS 보안 연결이 실패했습니다(Cloudflare 525).", "srv", "서버 쪽 문제입니다. 잠시 뒤 다시 해 보세요."],
    526: ["인증서 오류", "서버 인증서를 확인하지 못했습니다(Cloudflare 526).", "srv", "서버 쪽 문제입니다. 잠시 뒤 다시 해 보세요."]
  };
  var MSG = [
    [/failed to fetch|load failed|networkerror|network request failed|err_internet_disconnected|err_network|net::err/i,
      ["네트워크 연결 실패", "서버에 요청을 보내지 못했습니다. 인터넷이 끊겼거나, VPN·광고 차단기·회사/학교 방화벽이 막았을 수 있습니다.", "me", "와이파이·데이터를 확인하고, VPN·광고 차단기를 끈 뒤 다시 해 보세요."]],
    [/\bssl\b|\btls\b|certificate|cert_|err_cert|secure connection/i,
      ["보안 연결(HTTPS) 오류", "기기와 서버 사이의 보안 연결을 맺지 못했습니다. 기기 날짜·시간이 틀렸거나, 공용 와이파이 로그인 화면·백신의 HTTPS 검사가 끼어든 경우가 많습니다.", "me", "기기 날짜·시간을 '자동'으로 맞추고, 공용 와이파이라면 로그인 화면을 먼저 통과한 뒤 다시 해 보세요."]],
    [/abort|timeout|timed out|시간 초과/i,
      ["시간 초과", "응답을 기다리다 중단했습니다. 인터넷이 느리거나 서버가 바쁩니다.", "both", "잠시 뒤 다시 해 보세요."]],
    [/unexpected token|json|syntaxerror|is not valid/i,
      ["응답 형식 오류", "서버 응답이 깨졌거나, 중간 장치(공용 와이파이 로그인 화면 등)가 다른 페이지를 끼워 넣었습니다.", "both", "공용 와이파이라면 로그인 화면을 통과하고, 새로고침해 보세요."]],
    [/offline|오프라인/i,
      ["오프라인", "기기가 인터넷에 연결되어 있지 않습니다.", "me", "와이파이·데이터를 켜면 자동으로 다시 불러옵니다."]],
    [/quota|storage/i,
      ["저장 공간 부족", "브라우저 저장 공간이 가득 찼습니다.", "me", "연결 진단의 '앱 캐시 비우기'를 눌러 주세요."]]
  ];
  var WHO = { me: "내 기기·네트워크 쪽 문제일 가능성이 큽니다", srv: "서버 쪽 문제입니다 — 기다리면 대개 풀립니다", both: "기기 또는 서버 어느 쪽일 수도 있습니다" };
  function explain(msg) {
    var s = String(msg == null ? "" : msg), m = s.match(/(?:HTTP|status|오류|error)\s*[:#]?\s*(\d{3})\b/i) || s.match(/\b([45]\d{2})\b/);
    var hit = null, code = null;
    if (m && HTTP[+m[1]]) { code = +m[1]; hit = HTTP[code]; }
    if (!hit) for (var i = 0; i < MSG.length; i++) if (MSG[i][0].test(s)) { hit = MSG[i][1]; break; }
    if (!hit && navigator.onLine === false) hit = MSG[4][1];
    if (!hit) return null;
    return { code: code, title: hit[0], desc: hit[1], who: hit[2], whoTxt: WHO[hit[2]], fix: hit[3] };
  }

  /* ── 스타일 ── */
  var css = D.createElement("style");
  css.textContent =
    "#luxNetBar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:2147482000;display:none;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;" +
    "max-width:calc(100vw - 24px);width:max-content;padding:8px 8px 8px 14px;border-radius:999px;background:#b4232f;color:#fff;font:600 13px/1.3 -apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3)}" +
    "@media (min-width:901px){#luxNetBar{bottom:20px}}" +
    "#luxNetBar.on{display:flex}#luxNetBar.back{background:#1f7a46}#luxNetBar small{font-weight:400;opacity:.92}" +
    "#luxNetBar button{all:unset;cursor:pointer;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.22);font-weight:700;font-size:.92em;min-height:22px;display:inline-flex;align-items:center}" +
    "html.lux-offline .toast.err{bottom:calc(140px + env(safe-area-inset-bottom,0px))}" +
    "html.lux-offline .lux-off-dim{opacity:.55;filter:grayscale(.4)}" +
    ".lux-offtxt{color:#c0392b!important;font-weight:600}" +
    "#luxDiag{position:fixed;inset:0;z-index:2147482500;display:none;align-items:center;justify-content:center;background:rgba(8,12,20,.55);padding:16px}" +
    "#luxDiag.on{display:flex}#luxDiag .bx{width:min(520px,100%);max-height:86vh;overflow:auto;background:var(--s1,#fff);color:var(--t1,#111);border-radius:18px;padding:18px 18px 14px;box-shadow:0 20px 60px rgba(0,0,0,.35);font:14px/1.5 -apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif}" +
    "#luxDiag h3{margin:0 0 4px;font-size:17px}#luxDiag .sub{color:var(--t3,#667);font-size:12px;margin-bottom:12px}" +
    "#luxDiag .row{display:flex;gap:10px;padding:9px 0;border-top:1px solid rgba(127,127,127,.18)}#luxDiag .ic{flex:0 0 22px;text-align:center;font-weight:800}" +
    "#luxDiag .ok{color:#1f9d55}#luxDiag .bad{color:#d63031}#luxDiag .warn{color:#d68910}#luxDiag .nm{font-weight:700}#luxDiag .d{font-size:12.5px;color:var(--t2,#445)}" +
    "#luxDiag .act{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#luxDiag .act button{flex:1 1 auto;min-height:40px;border-radius:12px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;font:600 13px/1 inherit;cursor:pointer;padding:0 12px}" +
    "#luxDiag .act button.p{background:#2563eb;border-color:#2563eb;color:#fff}#luxDiag pre{white-space:pre-wrap;font-size:11px;background:rgba(127,127,127,.1);padding:8px;border-radius:8px;margin:8px 0 0;max-height:140px;overflow:auto}" +
    ".lux-errbox{margin-top:4px;font-size:12px;line-height:1.45;font-weight:400}.lux-errbox b{font-weight:700}.lux-errbox a{color:inherit;text-decoration:underline;cursor:pointer}";
  (D.head || H).appendChild(css);

  /* ── ① 오프라인 띠 ── */
  var bar = null, offSince = 0, backT = 0, swapped = [];
  function lastTxt() {
    var t = window.__lastDataReceived || 0;
    if (!t) return "";
    var m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "방금 받은 값" : m < 60 ? m + "분 전 값" : Math.round(m / 60) + "시간 전 값";
  }
  function ensureBar() {
    if (bar) return bar;
    bar = D.createElement("div"); bar.id = "luxNetBar"; bar.setAttribute("role", "status"); bar.setAttribute("aria-live", "polite");
    (D.body || H).appendChild(bar);
    bar.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("button"); if (!b) return; if (b.getAttribute("data-a") === "diag") open(); else if (b.getAttribute("data-a") === "retry") location.reload(); });
    return bar;
  }
  /* 하단 탭 바로 위에 띄운다 — 폰 전문가(1180 폭 축소 화면)에선 탭이 CSS 픽셀로 훨씬 높아 고정값(84px)이면 탭 글자를 가렸다 */
  function placeBar() {
    try {
      var tb = D.querySelector(".m-tabbar"), r = tb && tb.getBoundingClientRect();
      bar.style.bottom = (r && r.height > 0 && getComputedStyle(tb).display !== "none") ? Math.round(innerHeight - r.top + 10) + "px" : "";
      var sc = Math.max(1, innerWidth / 430);   // 축소 화면이면 글자도 같은 비율로
      bar.style.fontSize = innerWidth > 900 && tb && r && r.height > 0 ? Math.round(13 * sc) + "px" : "";
    } catch (e) {}
  }
  addEventListener("resize", function () { if (bar && bar.classList.contains("on")) placeBar(); }, { passive: true });
  var LOADRX = /^(로딩\s*중?[.…]*|로딩…|지수 로딩 중[.…]*|뉴스 로딩 중[.…]*|불러오는 중[.…]*|확인 중[.…]*|loading[.…]*|섹터 뉴스 대기 중[.…]*|오프라인 — 연결되면 불러옵니다)$/i;
  function swapLoading(root) {
    var els = (root || D).querySelectorAll(".empty,.loading,[class*='load'],div,span,p,td");
    for (var i = 0; i < els.length; i++) {
      var e = els[i]; if (e.children.length || e.__luxOff) continue;
      var t = (e.textContent || "").trim(); if (!t || t.length > 24 || !LOADRX.test(t)) continue;
      e.__luxOff = t; swapped.push(e); e.textContent = "오프라인 — 연결되면 불러옵니다"; e.classList.add("lux-offtxt");
    }
  }
  var mo = null;
  function setOffline(off) {
    ensureBar();
    if (off) {
      if (!offSince) offSince = Date.now();
      H.classList.add("lux-offline"); bar.classList.remove("back");
      var lt = lastTxt();
      bar.innerHTML = "<span>⚠ 인터넷 연결 없음</span><small>" + (lt ? "숫자는 " + esc(lt) + " · " : "") + "연결되면 자동 갱신</small>" +
        "<button type='button' data-a='diag'>연결 진단</button>";
      bar.classList.add("on");
      placeBar();
      swapLoading();
      if (!mo && window.MutationObserver) { mo = new MutationObserver(function () { if (H.classList.contains("lux-offline")) swapLoading(); }); mo.observe(D.body || H, { childList: true, subtree: true }); }
    } else if (offSince) {
      var dur = Date.now() - offSince; offSince = 0;
      H.classList.remove("lux-offline");
      if (mo) { mo.disconnect(); mo = null; }
      for (var i = 0; i < swapped.length; i++) { var e = swapped[i]; if (e.__luxOff && e.classList.contains("lux-offtxt")) { e.textContent = e.__luxOff; e.classList.remove("lux-offtxt"); } e.__luxOff = null; }
      swapped = [];
      bar.classList.add("back"); bar.innerHTML = "<span>✓ 다시 연결됨</span><small>최신 값으로 새로 불러옵니다</small>"; bar.classList.add("on"); placeBar();
      clearTimeout(backT); backT = setTimeout(function () { bar.classList.remove("on"); }, 2500);
      // 화면 데이터 다시 받기 — 이 파일 밖 함수가 있으면 그것, 없으면(첫 화면이 오프라인으로 떠서 데이터가 하나도 없으면) 새로고침
      try {
        if (!window.__lastDataReceived && dur > 1500) { setTimeout(function () { location.reload(); }, 900); return; }
        if (typeof window.__luxHeal === "function") window.__luxHeal(); else if (typeof window.__luxRefreshAll === "function") window.__luxRefreshAll();
        heals = 0; healAt = Date.now();
        window.dispatchEvent(new CustomEvent("lux:online"));
      } catch (e2) {}
    }
  }
  /* [V33.935] ★'로딩 중'에 멈춘 칸 자가 복구★ — 사용자 12/8(5G · 전문가): 접속 중 연결이 잠깐 흔들리면 지수·TOP MOVERS·위기 게이지·이슈·한국장 정지·시장심리 칸이
     한 번 실패한 채 '로딩 중'으로 남았다(위기 3분·이슈 4분 뒤에야 재시도). 온라인이고 화면이 보이는데 같은 칸이 15초 넘게 '로딩 중'이면 그 칸들을 다시 불러온다(30초에 한 번).
     세 번 해도 안 되면 '불러오지 못했습니다 · 누르면 다시'로 바꾼다. 요청은 멈춘 칸이 있을 때만. */
  var stuckSeen = new WeakMap(), healAt = 0, heals = 0;
  function stuckList() {
    var out = [], els = D.querySelectorAll(".page.active .empty, .page.active [id$='Body'], .page.active [id$='Badge'], #intelRiskScore, .page.active td.empty");
    for (var i = 0; i < els.length; i++) {
      var e = els[i]; if (e.children.length > 1) continue;
      var t = (e.textContent || "").trim(); if (!t || t.length > 24 || !LOADRX.test(t)) continue;
      var r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) continue;
      out.push(e);
    }
    return out;
  }
  function healTick() {
    if (D.hidden || navigator.onLine === false || H.classList.contains("lux-offline")) return;
    var now = Date.now(), ls = stuckList(), old = [];
    for (var i = 0; i < ls.length; i++) { var e = ls[i], s0 = stuckSeen.get(e); if (!s0) stuckSeen.set(e, now); else if (now - s0 > 15000) old.push(e); }
    if (!old.length) { if (!ls.length) heals = 0; return; }
    if (heals >= 3) {
      for (var j = 0; j < old.length; j++) { var x = old[j]; if (x.__luxFail) continue; x.__luxFail = 1; x.innerHTML = "불러오지 못했습니다 · <a data-luxheal='1' style='text-decoration:underline;cursor:pointer'>다시 시도</a> · <a data-luxdiag='1' style='text-decoration:underline;cursor:pointer'>연결 진단</a>"; }
      return;
    }
    if (now - healAt < 30000) return;
    healAt = now; heals++;
    try { note("자가 복구 " + heals + "회 · 멈춘 칸 " + old.length); } catch (e) {}
    try { if (typeof window.__luxHeal === "function") window.__luxHeal(); } catch (e) {}
  }
  setInterval(healTick, 5000);
  D.addEventListener("visibilitychange", function () { if (!D.hidden) { healAt = 0; setTimeout(healTick, 3000); } });
  D.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-luxheal]"); if (!a) return; e.preventDefault(); heals = 0; healAt = 0; try { window.__luxHeal && window.__luxHeal(); } catch (e2) {} var c = a.parentNode; if (c) c.textContent = "다시 불러오는 중…"; });
  addEventListener("offline", function () { setOffline(true); });
  addEventListener("online", function () { setOffline(false); });
  function boot() { if (navigator.onLine === false) setOffline(true); }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();

  /* ── ③ 연결 진단 ── */
  var box = null;
  function row(st, nm, d) { return "<div class='row'><div class='ic " + st + "'>" + (st === "ok" ? "✓" : st === "bad" ? "✕" : st === "warn" ? "!" : "…") + "</div><div><div class='nm'>" + esc(nm) + "</div><div class='d'>" + d + "</div></div></div>"; }
  function timed(url, opt, ms) {
    var ac = window.AbortController ? new AbortController() : null, t0 = performance.now();
    var to = setTimeout(function () { if (ac) ac.abort(); }, ms || 8000);
    return fetch(url, Object.assign({ cache: "no-store", credentials: "same-origin" }, opt || {}, ac ? { signal: ac.signal } : {}))
      .then(function (r) { clearTimeout(to); return { ok: r.ok, status: r.status, ms: Math.round(performance.now() - t0), date: r.headers.get("date"), r: r }; })
      .catch(function (e) { clearTimeout(to); return { ok: false, status: 0, err: String((e && e.name === "AbortError") ? "시간 초과" : (e && e.message) || e), ms: Math.round(performance.now() - t0) }; });
  }
  function run() {
    var out = box.querySelector(".rs"), log = [], rows = [];
    out.innerHTML = row("", "점검 중…", "몇 초 걸립니다");
    var on = navigator.onLine !== false;
    rows.push(on ? row("ok", "인터넷 연결", "기기가 네트워크에 연결되어 있습니다.") : row("bad", "인터넷 연결 없음", "와이파이·모바일 데이터를 켜 주세요. 비행기 모드도 확인해 주세요."));
    log.push("online=" + on, "ua=" + navigator.userAgent, "lang=" + navigator.language, "page=" + location.pathname + location.search, "build=" + ((D.querySelector("meta[name=lux-build]") || {}).content || "?"));
    var pubUrl = (window.LUX_PUB_BASE || "https://data.lux-inv.com") + "/pub/f/live.js?diag=" + Date.now();
    Promise.all([timed("/api/data-health?diag=" + Date.now(), null, 8000), timed(pubUrl, { mode: "cors", credentials: "omit" }, 8000)]).then(function (rs) {
      var a = rs[0], b = rs[1];
      log.push("api=" + a.status + " " + a.ms + "ms " + (a.err || ""), "data=" + b.status + " " + b.ms + "ms " + (b.err || ""));
      if (a.ok) rows.push(row(a.ms > 2500 ? "warn" : "ok", "서버 응답", "lux-inv.com 응답 " + a.ms + "ms" + (a.ms > 2500 ? " — 느립니다(네트워크가 혼잡하거나 신호가 약합니다)." : " — 정상.")));
      else {
        var ex = explain(a.err || ("HTTP " + a.status)) || {};
        rows.push(row("bad", "서버에 닿지 못함" + (a.status ? " (오류 " + a.status + ")" : ""), esc((ex.title ? ex.title + " — " : "") + (ex.desc || a.err || "")) + (ex.fix ? "<br><b>해결:</b> " + esc(ex.fix) : "")));
      }
      if (b.ok) rows.push(row("ok", "시세 데이터 서버", "data.lux-inv.com 응답 " + b.ms + "ms — 정상."));
      else if (a.ok) rows.push(row("bad", "시세 데이터 서버가 막힘", "본 서버는 되는데 데이터 서버(data.lux-inv.com)만 실패합니다 — <b>광고 차단기·콘텐츠 차단기·회사/학교 방화벽</b>이 막는 경우가 대부분입니다.<br><b>해결:</b> 이 사이트를 차단기 예외에 넣거나 잠시 꺼 주세요."));
      else rows.push(row("bad", "시세 데이터 서버", "연결되지 않습니다(인터넷 연결을 먼저 확인해 주세요)."));
      // 기기 시계 — HTTPS 인증서 오류의 흔한 원인
      if (a.date) {
        var sk = Math.round((Date.now() - Date.parse(a.date)) / 1000);
        log.push("clockSkew=" + sk + "s");
        if (Math.abs(sk) > 300) rows.push(row("bad", "기기 시계가 " + Math.round(Math.abs(sk) / 60) + "분 " + (sk > 0 ? "빠릅니다" : "느립니다"), "시계가 틀리면 HTTPS 보안 연결(인증서)이 실패하고 장 시간 표시도 틀립니다.<br><b>해결:</b> 설정 → 일반 → 날짜 및 시간 → '자동으로 설정'을 켜 주세요."));
        else rows.push(row("ok", "기기 시계", "서버와 " + Math.abs(sk) + "초 차이 — 정상."));
      }
      // 서비스워커·캐시
      var swp = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
      return swp.then(function (regs) {
        log.push("sw=" + regs.length + " ctrl=" + !!(navigator.serviceWorker && navigator.serviceWorker.controller));
        rows.push(row("ok", "앱 캐시(서비스워커)", regs.length ? "설치됨 — 화면이 이상하거나 옛 판이 계속 보이면 아래 '앱 캐시 비우기'를 눌러 주세요." : "없음(일반 웹으로 실행 중)."));
        var ls = true; try { localStorage.setItem("__luxd", "1"); localStorage.removeItem("__luxd"); } catch (e) { ls = false; }
        log.push("localStorage=" + ls + " cookies=" + navigator.cookieEnabled);
        rows.push(ls ? row("ok", "기기 저장소", "정상 — 로그인·설정을 기억할 수 있습니다.")
          : row("bad", "기기 저장소를 쓸 수 없음", "사파리 '개인정보 보호 브라우징'이거나 저장 공간이 가득 찼습니다 — 로그인이 자주 풀릴 수 있습니다.<br><b>해결:</b> 일반 창으로 열거나 저장 공간을 비워 주세요."));
        var ers = (window.__luxErrLog || []).slice(-8);
        if (ers.length) log.push("recentErrors:\n" + ers.join("\n"));
        out.innerHTML = rows.join("") + "<pre>" + esc(log.join("\n")) + "</pre>";
      });
    });
  }
  function clearCache() {
    var ps = [];
    try { if (window.caches) ps.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })); } catch (e) {}
    try { if (navigator.serviceWorker) ps.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })); } catch (e) {}
    Promise.all(ps).then(function () { location.replace(location.pathname + "?v=" + Date.now()); }, function () { location.reload(); });
  }
  function open() {
    if (!box) {
      box = D.createElement("div"); box.id = "luxDiag"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "연결 진단");
      box.innerHTML = "<div class='bx'><h3>연결 진단</h3><div class='sub'>인터넷·서버·기기 설정을 점검합니다. 문제가 있으면 해결 방법을 알려 드립니다.</div><div class='rs'></div>" +
        "<div class='act'><button type='button' class='p' data-a='re'>다시 점검</button><button type='button' data-a='clr'>앱 캐시 비우기</button><button type='button' data-a='cp'>결과 복사</button><button type='button' data-a='x'>닫기</button></div></div>";
      (D.body || H).appendChild(box);
      box.addEventListener("click", function (e) {
        if (e.target === box) return close();
        var b = e.target.closest && e.target.closest("button"); if (!b) return;
        var a = b.getAttribute("data-a");
        if (a === "x") close(); else if (a === "re") run(); else if (a === "clr") clearCache();
        else if (a === "cp") { var t = (box.querySelector(".rs") || {}).innerText || ""; try { navigator.clipboard.writeText(t).then(function () { b.textContent = "복사됨"; }); } catch (e2) {} }
      });
      D.addEventListener("keydown", function (e) { if (e.key === "Escape" && box.classList.contains("on")) close(); });
    }
    box.classList.add("on"); run();
  }
  function close() { if (box) box.classList.remove("on"); }

  // 최근 오류 기록(진단 화면에 같이 보여 준다 · 기기 안에만)
  window.__luxErrLog = window.__luxErrLog || [];
  function note(s) { try { window.__luxErrLog.push(new Date().toTimeString().slice(0, 8) + " " + String(s).slice(0, 160)); if (window.__luxErrLog.length > 30) window.__luxErrLog.shift(); } catch (e) {} }
  addEventListener("error", function (e) { if (e && e.message) note("JS " + e.message); });
  addEventListener("unhandledrejection", function (e) { var r = e && e.reason; note("Promise " + ((r && r.message) || r)); });

  /* 오류 문구 → 설명 HTML(토스트용) */
  function errHtml(msg) {
    var ex = explain(msg);
    if (!ex) return null;
    return "<div>" + esc(msg) + "</div><div class='lux-errbox'><b>" + esc(ex.title) + (ex.code ? " (" + ex.code + ")" : "") + "</b> — " + esc(ex.desc) +
      "<br>" + esc(ex.whoTxt) + " · <b>해결:</b> " + esc(ex.fix) + (ex.who !== "srv" ? " <a data-luxdiag='1'>연결 진단 열기</a>" : "") + "</div>";
  }
  D.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-luxdiag]"); if (a) { e.preventDefault(); open(); } });
  if (/[?&]diag=1\b/.test(location.search)) { if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", open); else open(); }

  window.luxErrExplain = explain;
  window.luxErrHtml = errHtml;
  window.luxDiag = { open: open, close: close, run: function () { open(); } };
  window.luxNet = { setOffline: setOffline, explain: explain, note: note };
})();
