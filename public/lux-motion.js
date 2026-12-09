/* [UI1 motion] anime.js(vendor 로컬) 모션 — 사이드바/폰 탭 미끄럼 표시기 · 페이지 전환 · 카드 등장 · 숫자 카운트업 · 첫 방문 소개 마무리.
   첫 페인트를 막지 않는다(defer + 유휴 때 anime 로드). anime 가 없거나 모션 줄이기면 CSS 전환/무동작으로 안전하게 물러난다. */
(function () {
  "use strict";
  var D = document, H = D.documentElement, RM = false;
  try { RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  var lastIn = 0;
  ["pointerdown", "keydown", "touchstart"].forEach(function (t) { addEventListener(t, function () { lastIn = Date.now(); }, { passive: true, capture: true }); });
  function A() { return window.anime || null; }
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }

  /* 미끄러지는 알약 표시기 */
  function Pill(host, itemSel, rectOf, pad) {
    var pill = D.createElement("i"); pill.className = "lux-pill"; pill.setAttribute("aria-hidden", "true");
    host.insertBefore(pill, host.firstChild);
    var cur = null, first = true, rc = [];
    /* [V33.869] 메뉴 자리는 기억해 둔다 — 종전엔 화면을 바꿀 때마다 offsetLeft/Top 을 다시 읽어, 막 바뀐 새 화면(요소 수천 개)의 배치를 그 자리에서 한 번 더 강제했다
       (데스크톱 CPU 4배 실측: 시장 화면 전환 때 132ms). 크기 변화·글꼴·복귀·메뉴 보임/숨김(style/class 변경) 때만 다시 잰다. */
    function rectOfC(a) {
      for (var i = 0; i < rc.length; i++) if (rc[i][0] === a) return rc[i][1];
      rc = []; $$(itemSel, host).forEach(function (it) { var q = rectOf(it); if (q && q.w) rc.push([it, q]); });   // 한 번 잴 때 메뉴 전부(배치는 어차피 한 번)
      for (var j = 0; j < rc.length; j++) if (rc[j][0] === a) return rc[j][1];
      return rectOf(a);
    }
    function place(animate) {
      if (first) rc = [];
      var act = $(itemSel + ".active", host), r = act && rectOfC(act);
      if (!r || !r.w) { pill.classList.remove("on"); cur = null; return; }
      var x = r.x - pad[0], y = r.y - pad[1], w = r.w + pad[0] * 2, h = r.h + pad[1] * 2, a = A();
      if (first || !animate || RM || !a || !cur) {
        pill.style.transition = "none"; pill.style.width = w + "px"; pill.style.height = h + "px"; pill.style.transform = "translateX(" + x + "px) translateY(" + y + "px)";
        void pill.offsetWidth; pill.style.transition = ""; pill.classList.add("on");
      } else {
        a.remove(pill);
        /* [UI3] 액체 늘어났다 자리잡기: 움직이는 방향으로 길게 늘어났다가(stretch) 스프링으로 되돌아온다(settle) */
        var m = pill._m || { x: x, y: y }, dx = Math.abs(x - m.x), dy = Math.abs(y - m.y), st = 1 + Math.min(0.38, Math.max(dx, dy) / 520);
        var ax = dx >= dy ? "scaleX" : "scaleY", o = { targets: pill, translateX: x, translateY: y, width: w, height: h, duration: 760, easing: "spring(1, 90, 12, 0)" };
        o[ax] = [{ value: st, duration: 170, easing: "easeOutQuad" }, { value: 1, duration: 620, easing: "spring(1, 120, 9, 0)" }];
        a(o);
      }
      if (animate && !RM && a && act !== cur) pop(act);
      pill._m = { x: x, y: y }; cur = act; first = false;
      /* [V33.886] 사용자 11/29 스크린샷: 선택 알약이 메뉴 줄을 벗어나 한 칸 아래에 떠 있었다 — 기억해 둔 자리(rc)가 낡으면(사이드바 높이·메뉴 간격·초보자/전문가로 메뉴 수가 바뀜) 그대로 갔다.
         움직임이 끝난 뒤 화면이 조용할 때 한 번 실제 자리를 다시 재고 어긋났으면 바로 맞춘다(배치는 이미 끝나 있어 강제 배치 없음). */
      clearTimeout(pill._v); pill._v = setTimeout(function () { var ac = $(itemSel + ".active", host); if (!ac) return; var r2 = rectOf(ac);
        if (r2 && r2.w && (Math.abs(r2.x - pad[0] - pill._m.x) > 1 || Math.abs(r2.y - pad[1] - pill._m.y) > 1 || Math.abs(r2.h + pad[1] * 2 - h) > 1)) { rc = []; first = true; place(false); } }, 900);
    }
    function pop(act) {
      var a = A(); if (!a) return;
      var ic = $(".nav-item-icon,.ic", act), tx = $(".nav-item-label,.tx", act);
      if (ic) a({ targets: ic, scale: [0.72, 1], duration: 650, easing: "spring(1, 80, 9, 0)" });
      if (tx) a({ targets: tx, opacity: [0.3, 1], duration: 380, easing: "easeOutQuad" });
    }
    var q = 0; function sched(anim) { if (q) return; q = requestAnimationFrame(function () { setTimeout(function () { q = 0; place(anim); }, 0); }); }   /* [V33.838] 위치는 그 프레임 배치가 끝난 뒤 잰다 — rAF 안에서 재면 사이드바 접기 직후 문서 전체 배치를 앞당겨 강제했다(0.46초 · 4배 감속) */
    new MutationObserver(function (ms) {
      var hit = false;
      for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t === pill) continue;
        var isItem = t.classList && t.classList.contains(itemSel.slice(1));
        if (t === host || (ms[i].attributeName === "style" ? isItem : (!isItem && t.parentNode === host))) rc = [];   // 메뉴가 보이거나 숨음(style) · 묶음 모양이 바뀜 → 자리 다시 잼(아이콘 튀는 효과의 style 은 무시)
        if (ms[i].attributeName === "class") hit = true; }
      if (hit) sched(true);
    }).observe(host, { subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    addEventListener("resize", function () { first = true; sched(false); }, { passive: true });
    /* [V33.849] 사이트를 나갔다 들어오면(뒤로 가기 캐시 · 탭 복귀) 알약이 옛 자리에 남아 선택 메뉴가 검은 글자로 어긋나 보였다 — 다시 잰다.
       사이드바 폭이 바뀔 때(접기·펼치기·다른 탭에서 바꾼 설정)도 크기 관찰로 다시 잰다. */
    addEventListener("pageshow", function () { first = true; sched(false); });
    D.addEventListener("visibilitychange", function () { if (!D.hidden) { first = true; sched(false); } });
    if (typeof ResizeObserver === "function") { var rw = 0; new ResizeObserver(function (es) { var w = Math.round(es[0].contentRect.width), hh = Math.round(es[0].contentRect.height); if ((rw && Math.abs(w - rw) > 2) || (pill._rh && Math.abs(hh - pill._rh) > 2)) { first = true; sched(false); } rw = w; pill._rh = hh; }).observe(host); }
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(function () { first = true; sched(false); });
    H.classList.add("lux-ind"); place(false);
  }
  var sbWait = 0;
  function mountPills() {
    var nav = $(".sb-nav"), tb = $(".m-tabbar"), ok = false;
    /* [V33.860] 폰(사이드바 display:none)에서도 사이드바 알약을 달아 두면 화면을 바꿀 때마다(.nav-item 클래스 변경) 위치를 재며 문서 전체 배치를 한 번 더 시켰다
       (폰 전문가 축소 보기 로딩 실측 place 140ms). 사이드바가 안 보이는 동안은 달지 않고, 화면이 넓어져(가로 회전 등) 사이드바가 보이면 그때 단다. */
    var sbPill = function () { if (!$(".lux-pill", nav)) Pill(nav, ".nav-item", function (a) { return { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }; }, [0, 0]); };
    var sbHidden = function () { var sb = nav.closest("nav.sidebar") || nav; return getComputedStyle(sb).display === "none"; };
    if (nav) { ok = true; if (!sbHidden()) sbPill(); else if (!sbWait) { sbWait = 1; var chk = function () { if (sbHidden()) return; removeEventListener("resize", chk); sbPill(); }; addEventListener("resize", chk, { passive: true }); } }
    /* [V33.813] 폰 아래 탭은 떠다니는 알약을 쓰지 않는다 — 아이폰 사파리에서 위치를 잘못 재(줌·safe-area) 엉뚱한 곳에 가고 파란 불이 안 켜졌다. 활성 탭 아이콘 자체를 CSS 로 칠한다. */
    if (tb) { ok = true; tabPill(tb); }
    if (false && tb) { if (!$(".lux-pill", tb)) Pill(tb, ".m-tab", function (act) { var ic = $(".ic", act) || act; return { x: act.offsetLeft + ic.offsetLeft, y: act.offsetTop + ic.offsetTop, w: ic.offsetWidth, h: ic.offsetHeight }; }, [4, 2]); }
    return ok;
  }

  /* [V33.820] 폰 아래 탭 미끄럼 표시(사용자 11/11 "패드 사이드바 버튼처럼 스무스하게") — 예전 알약은 offsetLeft 로 재서 아이폰(축소 보기·safe-area)에서
     엉뚱한 곳에 갔다. 이번엔 화면 좌표(getBoundingClientRect)를 탭바 기준으로 빼고 탭바 배율로 나눠 놓는다 · 움직임은 CSS transform 전환만(anime 불필요). */
  function tabPill(tb) {
    if ($(".lux-tpill", tb)) return;
    var p = D.createElement("i"); p.className = "lux-tpill"; p.setAttribute("aria-hidden", "true"); tb.insertBefore(p, tb.firstChild);
    /* [V33.824] 화면을 바꾸는 동안 위치를 재지 않는다 — V33.823 은 누를 때·200ms·760ms 마다 getBoundingClientRect 로 다시 재서
       화면 전환 중 문서 전체 배치를 2~3번 더 시켰다(폰 실측 한 번 160~190ms). 이제 탭 크기·아이콘 자리는 화면이 조용할 때 한 번 재어 CSS 변수로 두고,
       누르면 몇 번째 탭인지(--tp-i)만 바꾼다 → 이동은 CSS transform 전환(합성기)이라 화면을 그리는 동안에도 부드럽다. 느리고 부드러운 곡선(0.65s). */
    function tabs() { return $$(".m-tab", tb).filter(function (t) { return t.style.display !== "none"; }); }
    function measure() {
      var ts = tabs(), t0 = ts[0]; if (!t0 || !t0.offsetWidth) return;
      var ic = $(".ic", t0) || t0, st = tb.style;
      st.setProperty("--tp-l", t0.offsetLeft + "px"); st.setProperty("--tp-tw", (ts[1] ? ts[1].offsetLeft - t0.offsetLeft : t0.offsetWidth) + "px");
      st.setProperty("--tp-x", (ic === t0 ? 0 : ic.offsetLeft) + "px"); st.setProperty("--tp-y", (ic === t0 ? 0 : ic.offsetTop) + "px");
      st.setProperty("--tp-w", ic.offsetWidth + "px"); st.setProperty("--tp-h", ic.offsetHeight + "px");
      H.classList.add("lux-tpill-on");
    }
    var lastW = -1;
    /* [V33.935] 아이폰 사파리에서 초보↔전문(화면 폭 393↔1180) 전환 뒤 resize 가 늦거나 빠져 표시가 옛 치수로 남았다(탭 사이에 걸침) — 탭바 폭이 바뀌었으면 옮기기 전에 다시 잰다 */
    /* [V33.953] ★종목상세 → 대시보드 렉★(사용자 12/9) — setI 가 탭을 누를 때·활성 클래스가 바뀔 때마다 tb.offsetWidth 를 읽어
       화면이 바뀌는 그 순간 대시보드 전체 배치를 강제로 계산시켰다(폰 CPU4× 실측 한 번 872ms). 폭 변화는 아래 ResizeObserver(배치가 끝난 뒤 알려 줌)·
       lux:dzdone·pageshow 가 맡는다 → 여기서는 몇 번째 탭인지만 바꾼다(배치 읽기 0). */
    function setI(t) { var i = tabs().indexOf(t); if (i < 0) return; tb.style.setProperty("--tp-i", i); p.classList.add("on"); }
    /* [V33.860] 로그인 전에 MY·AI 원리를 누르면 화면은 그대로고 가입 창만 뜨는데(index.html luxGuard), 표시는 먼저 그 탭으로 가 있어
       파란 표시(MY)와 실제 화면(종목)이 어긋난 채 남았다 → luxGuard 와 같은 조건(대시보드·종목 말고는 lux-auth 필요)이면 표시를 옮기지 않는다. */
    function blocked(t) { var id = t.getAttribute("data-page"); if (!id || id === "dashboard" || id === "detail") return false; try { return !localStorage.getItem("lux-auth"); } catch (e) { return false; } }
    tb.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest(".m-tab"); if (!t || t.getAttribute("data-more") || t.getAttribute("data-search")) return;
      if (blocked(t)) return;
      setI(t);
      /* [V33.932] 화면 전환이 실패하면(오프라인에서 화면 모듈을 못 받음 · 가입 창 등) 표시만 옮겨 간 채 남았다 — 잠시 뒤 실제 켜진 탭으로 되돌린다 */
      clearTimeout(tb.__tpFix); tb.__tpFix = setTimeout(function () { var a = $(".m-tab.active", tb); if (a && a !== t) setI(a); }, 900);
    }, true);
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].target !== p) { var a = $(".m-tab.active", tb); if (a) setI(a); return; } })
      .observe(tb, { subtree: true, attributes: true, attributeFilter: ["class"] });
    var rt = 0; addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { requestAnimationFrame(measure); }, 400); }, { passive: true });
    // [V33.935] 탭바 자체 크기 변화(화면 폭 전환·글꼴 로드·탭 추가)를 직접 감시 — resize 이벤트에 기대지 않는다
    /* [V33.953] 크기 변화는 관찰자 콜백 안에서 바로 잰다 — 배치가 막 끝난 시점이라 읽기가 공짜(종전: 120ms 뒤 rAF 에서 읽어 다시 강제 배치 · 285ms) */
    if (window.ResizeObserver) { var roW = -1; var ro = new ResizeObserver(function (es) { var w = -1; for (var k = 0; k < es.length; k++) if (es[k].target === tb) w = Math.round(es[k].contentRect.width); if (w < 0 || w === roW) return; roW = w; lastW = -1; measure(); var a = $(".m-tab.active", tb); if (a) setI(a); }); ro.observe(tb); }
    try { if (D.fonts && D.fonts.ready) D.fonts.ready.then(function () { requestAnimationFrame(function () { measure(); var a = $(".m-tab.active", tb); if (a) setI(a); }); }); } catch (e) {}   // 글꼴이 늦게 오면 아이콘 자리가 바뀐다 — 한 번 다시 잰다
    addEventListener("pageshow", function () { requestAnimationFrame(function () { lastW = tb.offsetWidth; measure(); var a = $(".m-tab.active", tb); if (a) setI(a); }); });
    /* [V33.947] 보기 폭 전환(대시보드 축소 보기 ↔ 폰)이 끝나면 표시를 애니메이션 없이 새 치수로 — 가림막이 걷히기 전에 */
    addEventListener("lux:dzdone", function () { p.style.transition = "none"; lastW = tb.offsetWidth; measure(); var a = $(".m-tab.active", tb); if (a) setI(a); requestAnimationFrame(function () { requestAnimationFrame(function () { p.style.transition = ""; }); }); });
    D.addEventListener("visibilitychange", function () { if (!D.hidden) requestAnimationFrame(function () { if (tb.offsetWidth !== lastW) { lastW = tb.offsetWidth; measure(); } var a = $(".m-tab.active", tb); if (a) setI(a); }); });
    p.style.transition = "none"; lastW = tb.offsetWidth; measure(); var a0 = $(".m-tab.active", tb); if (a0) setI(a0);
    requestAnimationFrame(function () { requestAnimationFrame(function () { p.style.transition = ""; }); });
  }

  /* 페이지 전환 */
  function pageFx() {
    var seen = null;
    if (innerWidth <= 760) return;   /* [V33.813] 폰은 화면 전환 애니메이션을 끈다(아이폰 전환 렉) */
    var mo = new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var p = ms[i].target;
        if (!p.classList || !p.classList.contains("page") || !p.classList.contains("active") || p === seen) continue;
        seen = p;
        if (RM || p.id === "page-detail" || p.id === "page-dashboard" || Date.now() - lastIn > 1500) continue;   /* [V33.834] 대시보드는 들어올 때 투명→보임 효과를 빼다 — 그리는 동안 효과가 멈춰 빈 화면처럼 보였다 */
        /* [V33.869] anime(JS) 대신 브라우저 애니메이션(WAAPI) — anime 는 시작할 때 대상의 계산 스타일을 읽어 막 바뀐 화면 전체 배치를 클릭 처리 안에서 강제했고
           (데스크톱 CPU 4배 실측: 시장 화면 클릭 처리 255ms 중 배치 252ms) 이후 380ms 동안 매 프레임 인라인 style 을 써 화면 전체를 다시 칠했다.
           WAAPI 의 opacity·transform 은 합성기에서 돌아 메인 스레드가 바빠도 부드럽다. 모양(투명→보임 · 12px 올라옴 · 380ms)은 같다. */
        if (p.animate) p.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.215,.61,.355,1)" });
      }
    });
    $$(".page").forEach(function (pg) { mo.observe(pg, { attributes: true, attributeFilter: ["class"] }); });   /* 페이지 요소만 본다 */
  }

  /* 카드 등장(한 번) · 숫자 카운트업(한 번) */
  var staggered = {}, counted = {};
  function stagger(key, sel, root) {
    if (staggered[key] || RM) return;
    var els = $$(sel, root).filter(function (e) { return e.offsetHeight > 0; }).slice(0, 24);
    if (!els.length) return; staggered[key] = 1;
    var a = A();
    var clear = function () { els.forEach(function (e) { e.style.opacity = ""; e.style.transform = ""; }); };
    if (a) { els.forEach(function (e) { e.style.opacity = "0"; }); a({ targets: els, opacity: [0, 1], translateY: [16, 0], delay: a.stagger(55), duration: 520, easing: "easeOutCubic", complete: clear }); setTimeout(clear, 2600); }
    else els.forEach(function (e, i) { if (e.animate) e.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: i * 45, easing: "ease-out", fill: "backwards" }); });
  }
  var NUM = /^([^\d+\-−]*)([+\-−]?)(\d[\d,]*(?:\.\d+)?)(.*)$/;
  function countUp(key, sel, root) {
    if (counted[key] || RM) return;
    var els = $$(sel, root).filter(function (e) { return e.offsetHeight > 0 && NUM.test((e.textContent || "").trim()); }).slice(0, 12);
    if (!els.length) return; counted[key] = 1;
    var a = A(); if (!a) return;
    els.forEach(function (el) {
      var txt = el.textContent.trim(), m = txt.match(NUM), raw = m[3], dec = (raw.split(".")[1] || "").length, comma = raw.indexOf(",") >= 0, to = parseFloat(raw.replace(/,/g, "")), o = { v: 0 };
      var fmt = function (v) { var s = v.toFixed(dec); if (comma) { var pp = s.split("."); pp[0] = pp[0].replace(/\B(?=(\d{3})+(?!\d))/g, ","); s = pp.join("."); } return m[1] + m[2] + s + m[4]; };
      var w = el.offsetWidth; if (w) el.style.minWidth = w + "px";
      a({ targets: o, v: to, duration: 1100, easing: "easeOutExpo", update: function () { el.textContent = fmt(o.v); }, complete: function () { el.textContent = txt; el.style.minWidth = ""; } });
    });
  }
  function dashFx() {
    var tries = 0;
    (function tick() {
      var ez = $("#easyDash"), pro = $("#page-dashboard");
      if (pro && pro.classList.contains("active")) {
        if (H.classList.contains("lux-easy")) {
          if (ez && ez.offsetHeight > 0 && $(".c", ez)) { stagger("ez", ".hd,.ix,.c,.bri", ez); setTimeout(function () { countUp("ezix", ".ix .v", ez); }, 250); }
        } else { stagger("pro", ".idx-card,.fv-panel", pro); setTimeout(function () { countUp("proix", ".idx-card .idx-price", pro); }, 250); }
      }
      if (++tries < 80 && !((staggered.ez || staggered.pro) && (counted.ezix || counted.proix))) setTimeout(tick, 600);
    })();
  }

  /* 소개 배너 마무리(인라인 CSS 로 이미 그려져 있음) */
  function heroFx() {
    var h = $("#luxHero"); if (!h || !H.classList.contains("lux-hero")) return;
    var a = A(); if (!a || RM) return;
    if (false) a({ targets: $$(".lh-chip", h), translateY: [-3, 3], direction: "alternate", loop: true, delay: a.stagger(300), duration: 1800, easing: "easeInOutSine" });
    var n = $(".lh-num", h);
    if (n) { var o = { v: 0 }; a({ targets: o, v: 48785, duration: 1800, delay: 500, round: 1, easing: "easeOutExpo", update: function () { n.textContent = "$" + String(o.v).replace(/\B(?=(\d{3})+(?!\d))/g, ","); } }); }
  }
  window.luxHeroOut = function (done) {
    var h = $("#luxHero"), a = A();
    if (!h) { done && done(); return; }
    if (a && !RM) a({ targets: h, opacity: 0, duration: 200, easing: "easeInQuad", complete: function () { done && done(); } });
    else { h.style.transition = "opacity .25s"; h.style.opacity = "0"; setTimeout(function () { done && done(); }, 260); }
  };

  function loadAnime(cb) {
    if (window.anime) return cb();
    var s = D.createElement("script"); s.src = "/vendor/anime.min.js?v=3.2.2"; s.async = true; s.onload = cb; s.onerror = function () {}; D.head.appendChild(s);
  }
  function init() {
    var tries = 0;
    (function m() { if (!mountPills() && ++tries < 40) setTimeout(m, 300); })();
    pageFx(); dashFx();
    loadAnime(heroFx);
  }
  window.luxMotion = { A: A };
  function boot() { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(init, { timeout: 1500 }); }
  if (D.readyState === "complete") boot(); else addEventListener("load", boot);
})();
