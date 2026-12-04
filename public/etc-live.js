/* [V33.915] ★기타 주식(일본 TOPIX 500) — 실시간 시세만★ (사용자 12/4 "일본 주식은 AI 가 보지 않고 실시간 시세만 · 회사 정보 · 초보자 화면엔 '기타 주식'")
   · 원천: Durable Object 가 도쿄 정규장 동안 10초마다 R2 에 쓰는 사본(data.lux-inv.com/pub/f/live_jp.js · CDN 8초) — 워커·D1 을 부르지 않는다.
   · 화면이 '기타' 를 보고 있을 때만 10초마다 받는다(window.luxEtc.want(true)). 장이 닫혀 있으면 마지막 값(전일 종가 기준 등락)을 그대로 보인다.
   · 시세 객체는 다른 시장과 같은 모양(symbol·name·market·price·regPrice·dayPct·regPct·prevClose·mcap·vol) — market = "etc".
   · 서버 매매·AI 는 이 값을 쓰지 않는다(executeBuy 입구에서 .T 거부 · 거래 사이클 미사용 — tools/check-jp-ingest.mjs). */
(function () {
  "use strict";
  var URL = "https://data.lux-inv.com/pub/f/live_jp.js", MAP = {}, ARR = [], at = 0, busy = 0, want = 0, subs = [];
  function conv(sym, v) {
    var px = +v[0]; if (!(px > 0)) return null;
    var pc = v[2] > 0 ? +v[2] : null, pct = typeof v[1] === "number" ? v[1] : (pc ? (px / pc - 1) * 100 : null);
    var q = MAP[sym] || (MAP[sym] = { symbol: sym, market: "etc", isEtf: false, cur: "JPY" });
    q.name = v[6] || q.name || sym.replace(/\.T$/, ""); q.price = px; q.regPrice = px; q.dayPct = pct; q.regPct = pct; q.prevClose = pc;
    q.mcap = v[3] > 0 ? +v[3] : q.mcap || 0; q.vol = v[5] > 0 ? +v[5] : 0; q.ts = v[4] || Date.now(); q.mstate = "REGULAR";
    return q;
  }
  function pull() {
    if (busy || document.hidden) return; busy = 1;
    fetch(URL, { mode: "cors", credentials: "omit", cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      busy = 0; if (!j || !j.q || !(j._pubAt > at)) return; at = j._pubAt;
      var a = []; for (var s in j.q) { if (s.charAt(0) === "^") { var x = conv(s, j.q[s]); if (x) x.isIndex = true; continue; } var q = conv(s, j.q[s]); if (q) a.push(q); }
      ARR = a; for (var i = 0; i < subs.length; i++) { try { subs[i](ARR); } catch (e) {} }
      try { window.dispatchEvent(new Event("lux:etc")); } catch (e) {}
    })["catch"](function () { busy = 0; });
  }
  setInterval(function () { if (want) pull(); }, 10000);
  window.luxEtc = {
    want: function (on) { var was = want; want = on ? 1 : 0; if (want && !was) pull(); },
    list: function () { return ARR; },
    get: function (sym) { return MAP[sym] || null; },
    index: function () { return MAP["^N225"] || null; },
    isEtc: function (sym) { return /\.T$/.test(String(sym || "")); },
    at: function () { return at; },
    on: function (cb) { subs.push(cb); }
  };
})();
