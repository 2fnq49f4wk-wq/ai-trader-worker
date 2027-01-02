/* [V33.948] ★What-if 연구실★ — MY 의 'What-if' 탭(사용자 12/8 "what if 를 더 구체적이고 정교한 시스템으로 · MY 메뉴로 · 모든 주식·ETF ·
   다수가 써도 CPU·비용·느려짐 절대 없게 · UI 새로 · 리퀴드 글라스 · 폰에서 안 잘리게 · 유저 개인별로 따로").
   · 계산은 전부 이 화면(브라우저)이 한다 — 서버는 종목별 2년 일봉 종가 사본(/api/wi-hist · swrJson 6시간 · 같은 종목은 사람 수와 무관하게 6시간에 한 번)만 준다.
     받은 사본은 기기에 6시간 보관(localStorage) → 다시 열어도 요청 0. 시나리오 계산은 종목 수 × 500일 수준이라 폰에서도 수 ms.
   · 두 가지 질문:
     ① 시장 충격 — "미국 10년 금리가 +1%p · 유가 +20% 가 되면 내 종목·바구니는?" (1~3개 변수 동시)
        - 회귀: 보유 기간(1일·1주·1달·3달) 수익률을 변수 변화에 다중 회귀(최소제곱) → 예상 = Σβ×충격, 잔차로 68%·90% 범위
        - 비대칭: 충격과 같은 방향으로 움직였던 날만 따로 회귀(오를 때와 내릴 때 민감도가 다르다)
        - 과거 비슷한 때: 변수들이 충격의 0.6~1.6배(같은 방향)로 움직였던 기간들의 실제 결과 분포(중앙값 · 10~90% · 오른 비율 · 가장 비슷했던 날짜)
        - 최종 = 비슷한 때가 8번 이상이면 회귀와 반반, 적으면 회귀 쪽으로
        - 바구니는 종목별로 따로 계산해 더하지 않고 ★바구니 자체의 수익률 줄★을 만들어 회귀한다(종목끼리의 상관이 자동으로 들어간다)
     ② 그때 샀다면 — "N개월 전에 A 만큼 샀다면 지금?" (한 번에 · 매달 나눠서) — 최대 낙폭 · 지수 대비
   · 개인별: 바구니·저장한 시나리오는 내 프로필(로그인 계정 · mine.js 가 1행으로 모아 저장)과 이 기기에 둔다. */
(function () {
  "use strict";
  var D = document, W = window;
  /* [V33.1029] 변수·종목 수·숫자가 끼어드는 문장은 사전(틀)으로 못 옮겨 한국어·영어가 섞였다("내 symbols은?") — 그런 문장만 여기서 언어별로 쓴다. 고정 문구는 tools/i18n 사전. 언어를 바꾸면 화면이 새로 열린다. */
  var EN = false; try { EN = localStorage.getItem("lux-lang") === "en"; } catch (e) {}
  function L(k, e) { return EN ? e : k; }
  var FAC = {
    rate: { s: "^TNX", n: L("미국 10년 금리", "US 10Y yield"), u: "pp", lvl: true, p: [-1, -0.5, 0.5, 1], ic: "🏦" },
    rate5: { s: "^FVX", n: L("미국 5년 금리", "US 5Y yield"), u: "pp", lvl: true, p: [-1, -0.5, 0.5, 1], ic: "🏦" },
    spx: { s: "^GSPC", n: L("S&P 500", "S&P 500"), u: "%", p: [-10, -5, 5, 10], ic: "📈" },
    ndx: { s: "^IXIC", n: L("나스닥", "Nasdaq"), u: "%", p: [-10, -5, 5, 10], ic: "💻" },
    kospi: { s: "^KS11", n: L("코스피", "KOSPI"), u: "%", p: [-10, -5, 5, 10], ic: "📊" },
    vix: { s: "^VIX", n: L("공포지수 VIX", "VIX (volatility)"), u: "%", p: [-30, 30, 60, 100], ic: "😨" },
    oil: { s: "CL=F", n: L("국제 유가", "Crude oil"), u: "%", p: [-20, -10, 10, 20], ic: "🛢" },
    gold: { s: "GC=F", n: L("금", "Gold"), u: "%", p: [-10, -5, 5, 10], ic: "🥇" },
    usdkrw: { s: "KRW=X", n: L("달러/원", "USD/KRW"), u: "%", p: [-5, -3, 3, 5], ic: "💱" },
    dxy: { s: "DX-Y.NYB", n: L("달러지수", "Dollar index"), u: "%", p: [-5, -3, 3, 5], ic: "💵" },
    copper: { s: "HG=F", n: L("구리", "Copper"), u: "%", p: [-15, -8, 8, 15], ic: "🔶" },
    btc: { s: "BTC-USD", n: L("비트코인", "Bitcoin"), u: "%", p: [-30, -15, 15, 30], ic: "₿" }
  };
  var HZ = [[1, L("1일", "1 day")], [5, L("1주", "1 week")], [21, L("1달", "1 month")], [63, L("3달", "3 months")]];
  var KEY = "lux-wi-v1", HK = "lux-wih:", HTTL = 6 * 3600000;
  var S = load();
  function load() {
    var d = { mode: "shock", src: "acct", basket: [], fac: [["rate", 1]], hz: 21, buyAgo: 12, amt: 1000000, dca: false, saved: [] };
    try { var o = JSON.parse(localStorage.getItem(KEY) || "null"); if (o && typeof o === "object") for (var k in d) if (o[k] != null) d[k] = o[k]; } catch (e) {}
    return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} try { if (W.luxMine && W.luxMine.wiSave) W.luxMine.wiSave({ basket: S.basket, saved: S.saved }); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pct(v, d) { if (v == null || !isFinite(v)) return "—"; return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d == null ? 1 : d) + "%"; }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : ""; }
  function isKr(s) { return /\.(KS|KQ)$/.test(s); }
  function curOf(s) { return isKr(s) ? "KRW" : /\.T$/.test(s) ? "JPY" : /\.SS$/.test(s) ? "CNY" : "USD"; }
  function nameOf(s) {
    try { var a = W.__lastQuotesArr || []; for (var i = 0; i < a.length; i++) if (a[i].symbol === s) return a[i].name || s; } catch (e) {}
    try { var q = W.luxEtc && W.luxEtc.get(s); if (q && q.name) return q.name; } catch (e) {}
    return String(s).replace(/\.(KS|KQ)$/, "");
  }
  /* ── 일봉 사본(기기 6시간) ── */
  var MEM = {}, WAIT = {};
  function hist(sym) {
    if (MEM[sym] && Date.now() - MEM[sym].got < HTTL) return Promise.resolve(MEM[sym]);
    try { var o = JSON.parse(localStorage.getItem(HK + sym) || "null"); if (o && Date.now() - o.got < HTTL) { MEM[sym] = o; return Promise.resolve(o); } } catch (e) {}
    if (WAIT[sym]) return WAIT[sym];
    WAIT[sym] = fetch("/api/wi-hist?s=" + encodeURIComponent(sym)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      delete WAIT[sym]; if (!j || !j.ok) return null;
      var m = {}; for (var i = 0; i < j.d.length; i++) m[j.d0 + j.d[i]] = j.c[i];
      var o = { s: sym, m: m, got: Date.now() }; MEM[sym] = o;
      try { localStorage.setItem(HK + sym, JSON.stringify(o)); } catch (e) { try { for (var k in localStorage) if (k.indexOf(HK) === 0) localStorage.removeItem(k); } catch (e2) {} }
      return o;
    })["catch"](function () { delete WAIT[sym]; return null; });
    return WAIT[sym];
  }
  /* ── 통계 ── */
  function solve(A, b) {   // 작은 정규방정식(가우스 소거 · 3×3 이하)
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var p = c; for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null; var t = M[c]; M[c] = M[p]; M[p] = t;
      for (var r2 = 0; r2 < n; r2++) if (r2 !== c) { var f = M[r2][c] / M[c][c]; for (var k = c; k <= n; k++) M[r2][k] -= f * M[c][k]; }
    }
    return M.map(function (r, i) { return r[n] / r[i]; });
  }
  function ols(X, y) {   // y = a + Xβ
    var n = y.length, k = X[0] ? X[0].length : 0; if (n < k + 8) return null;
    var Z = X.map(function (r) { return [1].concat(r); }), K = k + 1, A = [], b = [];
    for (var i = 0; i < K; i++) { A.push([]); b.push(0); for (var j = 0; j < K; j++) A[i].push(0); }
    for (var t = 0; t < n; t++) for (var i2 = 0; i2 < K; i2++) { b[i2] += Z[t][i2] * y[t]; for (var j2 = 0; j2 < K; j2++) A[i2][j2] += Z[t][i2] * Z[t][j2]; }
    var beta = solve(A, b); if (!beta) return null;
    var my = y.reduce(function (s, v) { return s + v; }, 0) / n, sse = 0, sst = 0;
    for (var t2 = 0; t2 < n; t2++) { var f = beta[0]; for (var q = 0; q < k; q++) f += beta[q + 1] * X[t2][q]; sse += (y[t2] - f) * (y[t2] - f); sst += (y[t2] - my) * (y[t2] - my); }
    /* [V33.949] β 의 표준오차·t — 겹친 표본(간격 H/3)이라 실효 표본은 약 1/3 → 오차를 √3 배로 보수적으로.
       약한 β 는 0 쪽으로 줄인다(축소 b×t²/(t²+4) · t=2 면 절반) — R² 1% 인 변수가 '+7.5%' 같은 그럴듯한 숫자를 만들던 것 */
    var sd = Math.sqrt(sse / Math.max(1, n - K)), se = [], tt = [], bs = [];
    for (var j3 = 1; j3 < K; j3++) { var e = []; for (var i3 = 0; i3 < K; i3++) e.push(i3 === j3 ? 1 : 0); var col = solve(A, e); var v3 = col ? Math.abs(col[j3]) : Infinity; var s3 = sd * Math.sqrt(v3) * Math.sqrt(3); se.push(s3); var t3 = s3 > 0 && isFinite(s3) ? beta[j3] / s3 : 0; tt.push(t3); bs.push(beta[j3] * (t3 * t3) / (t3 * t3 + 4)); }
    return { a: beta[0], b: beta.slice(1), bs: bs, t: tt, se: se, sd: sd, r2: sst > 0 ? 1 - sse / sst : 0, n: n, my: my };
  }
  function qtl(a, p) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  /* 날짜를 맞춘 표: 공통 거래일만(변수는 직전 값으로 채움 — 미국·한국 휴장일이 다르다) */
  function align(series) {   // series: [{m}] → { days, cols }
    var base = series[0].m, days = Object.keys(base).map(Number).sort(function (a, b) { return a - b; });
    var cols = series.map(function () { return []; }), out = [];
    var last = series.map(function () { return null; });
    var allDays = {}; series.forEach(function (x) { for (var k in x.m) allDays[k] = 1; });
    var ad = Object.keys(allDays).map(Number).sort(function (a, b) { return a - b; }), bi = 0, bset = base;
    for (var i = 0; i < ad.length; i++) {
      var d = ad[i];
      for (var j = 0; j < series.length; j++) if (series[j].m[d] != null) last[j] = series[j].m[d];
      if (bset[d] == null) continue;
      if (last.some(function (v) { return v == null; })) continue;
      out.push(d); for (var j2 = 0; j2 < series.length; j2++) cols[j2].push(last[j2]);
    }
    return { days: out, cols: cols };
  }
  function chg(arr, i, h, lvl) { var a = arr[i - h], b = arr[i]; return lvl ? (b - a) : (b / a - 1) * 100; }
  /* 시장 충격 분석: y = 바구니(또는 종목) 종가 줄 · facs = [[key, shock]] */
  function shockModel(yser, fser, facs, H) {
    var al = align([yser].concat(fser)); var n = al.days.length; if (n < H + 40) return null;
    var step = Math.max(1, Math.floor(H / 3)), X = [], Y = [], when = [];
    for (var i = H; i < n; i += step) {
      var row = []; for (var j = 0; j < facs.length; j++) row.push(chg(al.cols[j + 1], i, H, FAC[facs[j][0]].lvl));
      X.push(row); Y.push(chg(al.cols[0], i, H, false)); when.push(al.days[i]);
    }
    var shock = facs.map(function (f) { return f[1]; });
    var all = ols(X, Y); if (!all) return null;
    var est = all.a + all.bs.reduce(function (s, b, q) { return s + b * shock[q]; }, 0);
    // 비대칭: 충격과 같은 방향으로 움직였던 표본만(첫 변수 기준)
    var sg = shock[0] >= 0 ? 1 : -1, Xs = [], Ys = [];
    for (var t = 0; t < X.length; t++) if (X[t][0] * sg > 0) { Xs.push(X[t]); Ys.push(Y[t]); }
    var asym = ols(Xs, Ys), estA = asym ? asym.a + asym.bs.reduce(function (s, b, q) { return s + b * shock[q]; }, 0) : null;
    // 과거 비슷한 때: 모든 변수가 충격의 0.6~1.6배(같은 방향) · 겹침을 줄이려 H 간격 이상 떨어진 것만
    var an = [], lastD = -1e9;
    for (var t2 = 0; t2 < X.length; t2++) {
      var ok = true, dist = 0;
      for (var q2 = 0; q2 < shock.length; q2++) { var r = shock[q2] !== 0 ? X[t2][q2] / shock[q2] : 0; if (!(r >= 0.6 && r <= 1.6)) { ok = false; break; } dist += Math.abs(r - 1); }
      if (ok && when[t2] - lastD >= H * 1.4) { an.push({ d: when[t2], y: Y[t2], x: X[t2], dist: dist }); lastD = when[t2]; }
    }
    var ay = an.map(function (x) { return x.y; }), aMed = qtl(ay, 0.5);
    var wA = an.length >= 8 ? 0.5 : an.length >= 4 ? 0.25 : 0;
    var final = (1 - wA) * (estA != null && asym.n >= 25 ? (est + estA) / 2 : est) + wA * (aMed != null ? aMed : est);
    return { est: est, estA: estA, all: all, asym: asym, an: an, aMed: aMed, aLo: qtl(ay, 0.1), aHi: qtl(ay, 0.9), aUp: an.length ? an.filter(function (x) { return x.y > 0; }).length / an.length : null,
      final: final, weak: all.r2 < 0.05 || all.t.every(function (x) { return Math.abs(x) < 2; }), lo68: final - all.sd, hi68: final + all.sd, lo90: final - 1.645 * all.sd, hi90: final + 1.645 * all.sd, n: X.length, span: [al.days[0], al.days[n - 1]] };
  }
  /* 바구니 수익률 줄(매일 다시 맞춘 비중 · 통화는 각자 수익률로 — 원화로 본 손익이 아니다) */
  function basketSeries(items) {
    var al = align(items.map(function (x) { return x.h; })), n = al.days.length; if (n < 30) return null;
    var tw = items.reduce(function (s, x) { return s + x.w; }, 0) || 1, m = {}, v = 100; m[al.days[0]] = v;
    for (var i = 1; i < n; i++) { var r = 0; for (var j = 0; j < items.length; j++) r += items[j].w / tw * (al.cols[j][i] / al.cols[j][i - 1] - 1); v *= 1 + r; m[al.days[i]] = v; }
    return { m: m };
  }
  /* ── 바구니 출처 ── */
  function acctBasket() {
    var out = [];
    try { var pf = W.luxMine && W.luxMine.pf ? W.luxMine.pf() : null; if (pf) ["us", "kr", "jp", "cn"].forEach(function (mk) { var a = pf[mk]; if (!a) return; Object.keys(a.pos || {}).forEach(function (s) { var p = a.pos[s]; if (p.q > 0) out.push([s, p.q * p.avg, mk]); }); }); } catch (e) {}
    return out;
  }
  function watchBasket() { try { var w = W.luxMine && W.luxMine.watch ? W.luxMine.watch() : []; return (w || []).slice(0, 12).map(function (s) { return [s, 1]; }); } catch (e) { return []; } }
  var FX = { USD: 1 };
  function usdW(list) {   // 계좌 바구니: 통화가 섞이면 달러로 맞춘 비중
    var need = {}; list.forEach(function (x) { var c = curOf(x[0]); if (c !== "USD") need[c] = 1; });
    var ps = Object.keys(need).map(function (c) { var s = c === "KRW" ? "KRW=X" : c === "JPY" ? "JPY=X" : "CNY=X"; return hist(s).then(function (h) { if (h) { var ks = Object.keys(h.m).map(Number).sort(function (a, b) { return a - b; }); FX[c] = h.m[ks[ks.length - 1]]; } }); });
    return Promise.all(ps).then(function () { return list.map(function (x) { return [x[0], x[1] / (FX[curOf(x[0])] || 1)]; }); });
  }
  function curBasket() { return S.src === "acct" ? acctBasket() : S.src === "watch" ? watchBasket() : S.basket.slice(); }
  /* ── 화면 ── */
  var root = null, busy = 0, last = null, tok = 0;
  function css() {
    if (D.getElementById("wiLabCss")) return; var st = D.createElement("style"); st.id = "wiLabCss";
    st.textContent =
      ".wil{--g1:rgba(255,255,255,.62);--g2:rgba(255,255,255,.22);--gb:rgba(255,255,255,.7);--tx:#101828;--t2:#5b6475;--ac:#2563EB;--up:#D42F2F;--dn:#2160D8;color:var(--tx);display:flex;flex-direction:column;gap:12px;min-width:0}" +
      "html[data-theme=dark] .wil,html:not([data-theme=light]) .wil.dk{--g1:rgba(40,48,64,.62);--g2:rgba(20,24,34,.38);--gb:rgba(255,255,255,.14);--tx:#E8ECF2;--t2:#98A2B3;--ac:#7FA6FF;--up:#FF6B6B;--dn:#6BA5FF}" +
      ".wil *{box-sizing:border-box}.wil .gc{position:relative;border-radius:22px;padding:16px;background:linear-gradient(155deg,var(--g1),var(--g2));border:1px solid var(--gb);box-shadow:0 10px 30px rgba(16,24,40,.10),inset 0 1px 0 rgba(255,255,255,.55);-webkit-backdrop-filter:blur(20px) saturate(1.6);backdrop-filter:blur(20px) saturate(1.6);min-width:0;overflow:hidden}" +
      ".wil .gc::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(120% 60% at 10% 0%,rgba(255,255,255,.35),transparent 60%)}" +
      "html:not([data-theme=light]) .wil .gc{box-shadow:0 10px 30px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.10)}html:not([data-theme=light]) .wil .gc::before{background:radial-gradient(90% 90px at 12% 0%,rgba(255,255,255,.07),transparent 100%)}" +
      "html:not(.lg-on) .wil .gc{-webkit-backdrop-filter:none;backdrop-filter:none}@media (max-width:760px){.wil .gc{-webkit-backdrop-filter:none;backdrop-filter:none}}" +
      ".wil h3{margin:0 0 10px;font-size:13px;font-weight:700;letter-spacing:.02em;color:var(--t2);display:flex;align-items:center;gap:8px;position:relative}.wil h3 b{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--ac);color:#fff;font-size:11px}" +
      ".wil .hero{display:flex;flex-direction:column;gap:4px}.wil .hero .t{font-size:20px;font-weight:800;letter-spacing:-.01em}.wil .hero .s{font-size:12.5px;color:var(--t2);line-height:1.5}" +
      ".wil .seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:rgba(127,127,127,.12);flex-wrap:wrap;position:relative}.wil .seg button{flex:1 1 auto;min-height:36px;border:0;border-radius:10px;background:none;color:var(--t2);font:inherit;font-size:13px;font-weight:600;padding:0 10px;cursor:pointer;white-space:nowrap}.wil .seg button.on{background:var(--g1);color:var(--tx);box-shadow:0 2px 8px rgba(16,24,40,.12)}" +
      ".wil .chips{display:flex;flex-wrap:wrap;gap:6px;position:relative}.wil .chip{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 12px;border-radius:99px;border:1px solid var(--gb);background:rgba(127,127,127,.08);color:var(--tx);font:inherit;font-size:12.5px;cursor:pointer;max-width:100%}.wil .chip.on{background:var(--ac);border-color:var(--ac);color:#fff}" +
      ".wil .chip input{width:52px;border:0;background:rgba(127,127,127,.15);border-radius:8px;padding:3px 6px;font:inherit;color:inherit;text-align:right}.wil .chip .x{opacity:.6;font-weight:700;padding-left:2px}" +
      ".wil .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;position:relative;margin-top:8px}.wil .lab{font-size:12px;color:var(--t2);min-width:64px}" +
      ".wil .inp{flex:1 1 160px;min-width:0;min-height:40px;border-radius:12px;border:1px solid var(--gb);background:rgba(127,127,127,.08);color:var(--tx);font:inherit;font-size:14px;padding:0 12px}" +
      ".wil .sug{display:flex;flex-direction:column;gap:2px;margin-top:6px;position:relative}.wil .sug button{display:flex;justify-content:space-between;gap:10px;min-height:38px;border:0;border-radius:10px;background:rgba(127,127,127,.08);color:var(--tx);font:inherit;font-size:13px;padding:0 12px;cursor:pointer;text-align:left}.wil .sug small{color:var(--t2)}" +
      ".wil .fac{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:6px;position:relative}.wil .fac button{min-height:40px;border-radius:12px;border:1px solid var(--gb);background:rgba(127,127,127,.07);color:var(--tx);font:inherit;font-size:12.5px;cursor:pointer;text-align:left;padding:0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wil .fac button.on{border-color:var(--ac);background:rgba(37,99,235,.14);font-weight:700}" +
      ".wil .shk{display:flex;flex-direction:column;gap:8px;margin-top:10px;position:relative}.wil .shk .one{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;align-items:center;padding:10px 12px;border-radius:14px;background:rgba(127,127,127,.08)}" +
      ".wil .shk .nm{font-size:13px;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wil .shk .v{font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}.wil .shk input[type=range]{grid-column:1/-1;width:100%;accent-color:var(--ac)}.wil .shk .pre{grid-column:1/-1;display:flex;gap:4px;flex-wrap:wrap}.wil .shk .pre button{flex:1 1 0;min-width:44px;min-height:30px;border-radius:9px;border:1px solid var(--gb);background:none;color:var(--tx);font:inherit;font-size:12px;cursor:pointer}" +
      ".wil .res{display:flex;flex-direction:column;gap:12px;position:relative}.wil .big{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.wil .big b{font-size:34px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.wil .big span{font-size:13px;color:var(--t2)}" +
      ".wil .up{color:var(--up)}.wil .dn{color:var(--dn)}" +
      ".wil .band{position:relative;height:30px;border-radius:10px;background:rgba(127,127,127,.12);overflow:hidden}.wil .band i{position:absolute;top:0;bottom:0;border-radius:10px}.wil .band .b90{background:rgba(37,99,235,.16)}.wil .band .b68{background:rgba(37,99,235,.32)}.wil .band .z{width:2px;background:var(--t2);opacity:.6}.wil .band .pt{width:4px;background:var(--tx);border-radius:2px}" +
      ".wil .bandl{display:flex;justify-content:space-between;font-size:11.5px;color:var(--t2);font-variant-numeric:tabular-nums;gap:8px}" +
      ".wil .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px}.wil .kpi{padding:10px 12px;border-radius:14px;background:rgba(127,127,127,.08);min-width:0}.wil .kpi span{display:block;font-size:11.5px;color:var(--t2)}.wil .kpi b{font-size:17px;font-variant-numeric:tabular-nums}.wil .kpi small{display:block;font-size:11px;color:var(--t2);margin-top:2px;line-height:1.35}" +
      ".wil .tbl{display:flex;flex-direction:column}.wil .tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;align-items:center;padding:9px 2px;border-top:1px solid rgba(127,127,127,.16);font-size:13px;font-variant-numeric:tabular-nums}.wil .tr:first-child{border-top:0}.wil .tr .n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wil .tr .n small{display:block;color:var(--t2);font-size:11px}.wil .tr .r{text-align:right}" +
      ".wil .ep{display:flex;flex-wrap:wrap;gap:6px}.wil .ep span{font-size:12px;padding:5px 10px;border-radius:99px;background:rgba(127,127,127,.1);font-variant-numeric:tabular-nums}" +
      ".wil .note{font-size:11.5px;color:var(--t2);line-height:1.55;position:relative}.wil .go{width:100%;min-height:46px;border:0;border-radius:14px;background:linear-gradient(135deg,#2563EB,#7C3AED);color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 8px 20px rgba(37,99,235,.28);position:relative}.wil .go:disabled{opacity:.5}" +
      ".wil .sv{display:flex;flex-wrap:wrap;gap:6px;position:relative}.wil .sv .chip{max-width:100%}.wil .sv .chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:180px}" +
      ".wil .shk input[type=range]{-webkit-appearance:none;appearance:none;height:22px;margin:0;background:none;cursor:pointer;--a:min(50%,var(--p,50%));--b:max(50%,var(--p,50%))}" +
      ".wil .shk input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:6px;background:linear-gradient(90deg,transparent calc(50% - 1px),var(--t2) calc(50% - 1px) calc(50% + 1px),transparent calc(50% + 1px)),linear-gradient(90deg,rgba(127,127,127,.22) var(--a),var(--ac) var(--a) var(--b),rgba(127,127,127,.22) var(--b))}" +
      ".wil .shk input[type=range]::-moz-range-track{height:6px;border-radius:6px;background:linear-gradient(90deg,rgba(127,127,127,.22) var(--a),var(--ac) var(--a) var(--b),rgba(127,127,127,.22) var(--b))}" +
      ".wil .shk input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6px;border-radius:50%;background:#fff;border:5px solid var(--ac);box-shadow:0 1px 4px rgba(16,24,40,.28)}.wil .shk input[type=range]::-moz-range-thumb{width:8px;height:8px;border-radius:50%;background:#fff;border:5px solid var(--ac)}" +
      "#mineRoot .wil .row{border-top:0;cursor:default}#mineRoot .wil .gc .empty{flex:1 1 100%;min-height:64px;margin:0;padding:12px 16px}.wil .sug:empty{display:none}" +
      "#mineRoot .wil .shk .pre button{border:1px solid color-mix(in srgb,var(--t2) 26%,transparent);font-variant-numeric:tabular-nums}#mineRoot .wil .shk .pre button.on{border-color:var(--ac);color:var(--ac);font-weight:700}" +
      ".wil .bandl.zl{position:relative;display:block;height:16px}.wil .bandl.zl span{position:absolute;top:0;white-space:nowrap}.wil .bandl.zl span:first-child{left:0}.wil .bandl.zl span:last-child{right:0}.wil .bandl.zl .zz{transform:translateX(-50%);color:var(--tx);font-weight:600}" +
      "@media (min-width:1000px){.wil .fac{grid-template-columns:repeat(6,minmax(0,1fr))}}" +
      ".wil svg.sp{display:block;width:100%;height:120px}.wil .empty{font-size:13px;color:var(--t2);padding:6px 0}";
    D.head.appendChild(st);
  }
  function srcLabel() { return S.src === "acct" ? L("내 모의계좌", "My paper account") : S.src === "watch" ? L("관심종목", "Watchlist") : L("직접 고른 바구니", "My basket"); }
  function basketHtml() {
    var b = curBasket();
    var chips = b.length ? b.map(function (x, i) {
      return '<span class="chip">' + esc(nameOf(x[0])) + (S.src === "mine" ? '<input inputmode="decimal" aria-label="비중" data-bw="' + i + '" value="' + (+x[1]).toFixed(0) + '"><button type="button" class="x" data-bx="' + i + '" aria-label="빼기" style="border:0;background:none;color:inherit;cursor:pointer">✕</button>' : "") + "</span>";
    }).join("") : '<span class="empty">' + (S.src === "acct" ? L("모의계좌에 보유 종목이 없어요 — '직접 고르기'로 아무 종목·ETF 나 넣어 보세요", "No holdings in your paper account — use 'Pick my own' to add any stock or ETF") : S.src === "watch" ? "관심종목이 없어요" : "아래에서 종목·ETF 를 찾아 넣으세요") + "</span>";
    return '<div class="chips">' + chips + "</div>" + (S.src === "mine" ? '<div class="row"><input class="inp" id="wiQ" placeholder="종목·ETF 검색 (예: NVDA, QQQ, 삼성전자, 069500.KS, 7203.T)" autocomplete="off" enterkeyhint="search"></div><div class="sug" id="wiSug"></div><div class="note" style="margin-top:6px">숫자 = 비중(합이 100 이 아니어도 비율로 계산)</div>' : "");
  }
  function facHtml() {
    var keys = S.fac.map(function (f) { return f[0]; });
    var h = '<div class="fac">' + Object.keys(FAC).map(function (k) { return '<button type="button" data-fk="' + k + '" class="' + (keys.indexOf(k) >= 0 ? "on" : "") + '">' + FAC[k].ic + " " + FAC[k].n + "</button>"; }).join("") + "</div>";
    h += '<div class="shk">' + S.fac.map(function (f, i) {
      var F = FAC[f[0]], mx = F.u === "pp" ? 3 : Math.max(50, Math.abs(F.p[3]) * 2), st = F.u === "pp" ? 0.05 : 1;
      return '<div class="one"><span class="nm">' + F.ic + " " + F.n + '</span><span class="v ' + cls(f[1]) + '">' + (f[1] > 0 ? "+" : f[1] < 0 ? "−" : "") + Math.abs(+f[1]).toFixed(F.u === "pp" ? 2 : 0) + (F.u === "pp" ? "%p" : "%") + "</span>" +
        '<input type="range" min="' + (-mx) + '" max="' + mx + '" step="' + st + '" value="' + f[1] + '" style="--p:' + ((f[1] + mx) / mx * 50).toFixed(1) + '%" data-fr="' + i + '" aria-label="' + F.n + L(' 변화', ' change') + '">' +
        '<div class="pre">' + F.p.map(function (v) { return '<button type="button" data-fp="' + i + ":" + v + '"' + (v === f[1] ? ' class="on"' : "") + '>' + (v > 0 ? "+" : "−") + Math.abs(v) + (F.u === "pp" ? "%p" : "%") + "</button>"; }).join("") + "</div></div>";
    }).join("") + "</div>";
    return h + '<div class="row"><span class="lab">기간</span><div class="seg" style="flex:1">' + HZ.map(function (z) { return '<button type="button" data-hz="' + z[0] + '" class="' + (S.hz === z[0] ? "on" : "") + '">' + z[1] + "</button>"; }).join("") + "</div></div>" +
      '<div class="note" style="margin-top:6px">변수는 3개까지 함께 · 금리는 %p(1%p = 4.0%→5.0%) · 나머지는 %</div>';
  }
  function buyHtml() {
    return '<div class="row"><span class="lab">언제</span><div class="seg" style="flex:1">' + [[1, L("1달 전", "1 mo ago")], [3, L("3달 전", "3 mo ago")], [6, L("6달 전", "6 mo ago")], [12, L("1년 전", "1 yr ago")], [23, L("2년 전", "2 yr ago")]].map(function (z) { return '<button type="button" data-ago="' + z[0] + '" class="' + (S.buyAgo === z[0] ? "on" : "") + '">' + z[1] + "</button>"; }).join("") + "</div></div>" +
      '<div class="row"><span class="lab">얼마</span><input class="inp" id="wiAmt" inputmode="numeric" value="' + S.amt + '" aria-label="투자 금액"></div>' +
      '<div class="row"><span class="lab">방법</span><div class="seg" style="flex:1"><button type="button" data-dca="0" class="' + (!S.dca ? "on" : "") + '">한 번에</button><button type="button" data-dca="1" class="' + (S.dca ? "on" : "") + '">매달 나눠서</button></div></div>' +
      '<div class="note" style="margin-top:6px">금액은 통화 구분 없이 비율로 봅니다(₩ 로 넣으면 ₩ 로 · $ 로 넣으면 $ 로) · 비교 지수: 미국 종목 S&P 500 · 한국 종목 코스피</div>';
  }
  function savedHtml() {
    return S.saved.length ? '<div class="sv">' + S.saved.map(function (x, i) { return '<span class="chip"><span data-sl="' + i + '" style="cursor:pointer">' + esc(x.n) + '</span><button type="button" class="x" data-sd="' + i + '" aria-label="지우기" style="border:0;background:none;color:inherit;cursor:pointer">✕</button></span>'; }).join("") + "</div>" : '<span class="empty">저장한 시나리오가 없어요 — 계산 뒤 ‘저장’을 누르면 내 계정에 남습니다(최대 8개)</span>';
  }
  function render() {
    if (!root) return; css();
    var dk = D.documentElement.getAttribute("data-theme") !== "light";
    var h = '<div class="wil' + (dk ? " dk" : "") + '">' +
      '<section class="gc hero"><span class="t">What-if 연구실</span><span class="s">"금리가 1%p 오르면 내 종목은?" · "1년 전에 샀다면 지금?" — 2년 일봉으로 회귀·과거 비슷한 때·범위까지 계산합니다. 계산은 이 기기에서만 하고, 시나리오는 내 계정에 따로 저장됩니다.</span></section>' +
      '<section class="gc"><h3><b>1</b>무엇을 볼까</h3><div class="seg">' + [["acct", L("내 모의계좌", "My holdings")], ["watch", "관심종목"], ["mine", "직접 고르기"]].map(function (z) { return '<button type="button" data-src="' + z[0] + '" class="' + (S.src === z[0] ? "on" : "") + '">' + z[1] + "</button>"; }).join("") + '</div><div style="margin-top:10px;position:relative">' + basketHtml() + "</div></section>" +
      '<section class="gc"><h3><b>2</b>만약…</h3><div class="seg"><button type="button" data-mode="shock" class="' + (S.mode === "shock" ? "on" : "") + '">시장이 이렇게 움직이면</button><button type="button" data-mode="buy" class="' + (S.mode === "buy" ? "on" : "") + '">그때 샀다면</button></div><div style="margin-top:10px;position:relative">' + (S.mode === "shock" ? facHtml() : buyHtml()) + '</div><div class="row" style="margin-top:12px"><button type="button" class="go" id="wiGo">' + (busy ? "계산 중…" : "계산하기") + "</button></div></section>" +
      '<section class="gc" id="wiRes"' + (last ? "" : ' hidden') + "></section>" +
      '<section class="gc"><h3>저장한 시나리오</h3>' + savedHtml() + "</section>" +
      '<p class="note" style="text-align:center">과거 2년의 움직임에서 뽑은 통계입니다 — 미래를 보장하지 않으며 투자 권유가 아닙니다.</p></div>';
    root.innerHTML = h; if (last) drawRes(last);
  }
  function scenName() {
    if (S.mode === "buy") return srcLabel() + " · " + (EN ? S.buyAgo + " mo ago, " + (S.dca ? "monthly" : "all at once") : S.buyAgo + "달 전 " + (S.dca ? "매달" : "한 번에"));
    return S.fac.map(function (f) { var F = FAC[f[0]]; return F.n + " " + (f[1] > 0 ? "+" : f[1] < 0 ? "−" : "") + Math.abs(f[1]) + (F.u === "pp" ? "%p" : "%"); }).join(" · ") + " · " + (HZ.filter(function (z) { return z[0] === S.hz; })[0] || [0, ""])[1];
  }
  function drawRes(R) {
    var el = D.getElementById("wiRes"); if (!el) return; el.hidden = false;
    if (R.err) { el.innerHTML = '<h3>결과</h3><div class="empty">' + esc(R.err) + "</div>"; return; }
    var h = '<h3>' + L("결과", "Result") + ' · ' + esc(R.title) + '</h3><div class="res">';
    if (R.kind === "shock") {
      var M = R.port, lo = Math.min(M.lo90, 0, M.aLo == null ? 0 : M.aLo), hi = Math.max(M.hi90, 0, M.aHi == null ? 0 : M.aHi), sp = (hi - lo) || 1, X = function (v) { return ((v - lo) / sp * 100).toFixed(2) + "%"; };
      h += '<div class="big"><b class="' + cls(M.final) + '">' + pct(M.final) + '</b><span>' + esc(R.who) + L(" 예상 · 68% 범위 ", " estimate · 68% range ") + pct(M.lo68) + " ~ " + pct(M.hi68) + "</span></div>" +
        '<div class="band" aria-label="예상 범위"><i class="b90" style="left:' + X(M.lo90) + ";width:calc(" + X(M.hi90) + " - " + X(M.lo90) + ')"></i><i class="b68" style="left:' + X(M.lo68) + ";width:calc(" + X(M.hi68) + " - " + X(M.lo68) + ')"></i><i class="z" style="left:' + X(0) + '"></i><i class="pt" style="left:calc(' + X(M.final) + ' - 2px)"></i></div>' +
        '<div class="bandl zl"><span>' + L("90% 하단 ", "90% low ") + pct(M.lo90) + "</span>" + (parseFloat(X(0)) > 32 && parseFloat(X(0)) < 68 ? '<span class="zz" style="left:' + X(0) + '">0%</span>' : "") + "<span>" + L("90% 상단 ", "90% high ") + pct(M.hi90) + "</span></div>" +
        '<div class="kpis"><div class="kpi"><span>회귀(민감도)</span><b class="' + cls(M.est) + '">' + pct(M.est) + "</b><small>" + L("설명력 R² ", "Fit R² ") + (M.all.r2 * 100).toFixed(0) + L("% · 표본 ", "% · samples ") + M.n + "</small></div>" +
        '<div class="kpi"><span>같은 방향일 때만</span><b class="' + cls(M.estA) + '">' + pct(M.estA) + "</b><small>" + (M.asym ? L("표본 ", "Samples ") + M.asym.n + L(" · 오를 때·내릴 때 민감도 차이", " · up and down moves differ") : L("표본 부족", "Too few samples")) + "</small></div>" +
        '<div class="kpi"><span>과거 비슷한 때</span><b class="' + cls(M.aMed) + '">' + (M.an.length ? pct(M.aMed) : "—") + "</b><small>" + (M.an.length ? M.an.length + L("번 · 오른 비율 ", " times · rose ") + Math.round(M.aUp * 100) + "% · 10~90% " + pct(M.aLo) + " ~ " + pct(M.aHi) : L("2년 안에 이만큼 움직인 때가 없음", "No move this large in 2 years")) + "</small></div>" +
        '<div class="kpi"><span>민감도 β (t)</span><b>' + R.facs.map(function (f, q) { return (M.all.b[q] >= 0 ? "+" : "−") + Math.abs(M.all.b[q]).toFixed(2) + '<small style="display:inline;font-size:11px"> (' + M.all.t[q].toFixed(1) + ")</small>"; }).join(" / ") + "</b><small>" + R.facs.map(function (f) { var F = FAC[f[0]]; return EN ? "% per 1" + (F.u === "pp" ? "%p" : "%") + " in " + F.n : F.n + " 1" + (F.u === "pp" ? "%p" : "%") + "당 %"; }).join(" · ") + L(" · |t|<2 면 약해서 0 쪽으로 줄여 씀", " · |t|<2 is weak, so shrunk toward 0") + "</small></div></div>" +
        (M.weak ? '<div class="note" style="padding:10px 12px;border-radius:12px;background:rgba(212,47,47,.08)">' + (EN ? '⚠ These factors explain almost none of the moves in ' + esc(R.who) + ' (fit ' + (M.all.r2 * 100).toFixed(0) + '%). The estimate is mostly its usual drift, and the wide range is the honest answer. Try adding other factors such as an index or VIX.' : '⚠ 이 변수로는 ' + esc(R.who) + '의 움직임이 거의 설명되지 않습니다(설명력 ' + (M.all.r2 * 100).toFixed(0) + '%) — 예상치는 대부분 \'평소 흐름\'이고, 범위가 넓은 것이 정직한 답입니다. 다른 변수(지수·VIX 등)를 함께 넣어 보세요.') + '</div>' : "") +
        '<div class="note">' + (EN ? 'Usual drift (' + esc(R.hzName) + ' average with factors unchanged) ' : '평소 흐름(변수가 그대로일 때 ' + esc(R.hzName) + ' 평균) ') + pct(M.all.a) + L(' · 변수 효과 ', ' · factor effect ') + pct(M.final - M.all.a) + '</div>';
      if (M.an.length) h += '<div><div class="note" style="margin-bottom:6px">' + (EN ? "Closest past cases (result over " + esc(R.hzName) + ")" : "가장 비슷했던 때(그 뒤 " + esc(R.hzName) + " 결과)") + "</div><div class=\"ep\">" + M.an.slice().sort(function (a, b) { return a.dist - b.dist; }).slice(0, 6).map(function (a) { return '<span>' + new Date(a.d * 86400000).toISOString().slice(0, 10) + ' <b class="' + cls(a.y) + '">' + pct(a.y) + "</b></span>"; }).join("") + "</div></div>";
      if (R.rows.length > 1) h += '<div><div class="note" style="margin-bottom:4px">종목별(각자 회귀 · 큰 영향 순)</div><div class="tbl">' + R.rows.map(function (r) { return '<div class="tr"><span class="n">' + esc(r.n) + "<small>" + esc(r.s) + " · β " + r.b + " · R² " + r.r2 + '%</small></span><span class="r ' + cls(r.v) + '">' + pct(r.v) + '</span><span class="r" style="color:var(--t2);font-size:11.5px">' + r.w + "%</span></div>"; }).join("") + "</div></div>";
      h += '<div class="note">' + L("기간 ", "Period ") + new Date(M.span[0] * 86400000).toISOString().slice(0, 10) + " ~ " + new Date(M.span[1] * 86400000).toISOString().slice(0, 10) + " · " + (EN ? "overlapping " + esc(R.hzName) + " returns · final = regression" + (M.an.length >= 8 ? " and past cases, half each" : M.an.length >= 4 ? " 75% + past cases 25%" : "") + " · each stock in its own currency" : esc(R.hzName) + " 수익률을 겹치게 잘라 회귀 · 최종 = 회귀" + (M.an.length >= 8 ? "·과거 비슷한 때 반반" : M.an.length >= 4 ? " 75% + 과거 비슷한 때 25%" : "") + " · 통화는 각 종목 자국 통화 기준") + "</div>";
    } else {
      var B = R.buy;
      h += '<div class="big"><b class="' + cls(B.ret) + '">' + pct(B.ret) + "</b><span>" + esc(R.who) + " · " + Math.round(B.val).toLocaleString() + " ← " + Math.round(B.paid).toLocaleString() + "</span></div>" +
        '<div class="kpis"><div class="kpi"><span>지금 가치</span><b>' + Math.round(B.val).toLocaleString() + "</b><small>" + L("넣은 돈 ", "Invested ") + Math.round(B.paid).toLocaleString() + "</small></div>" +
        '<div class="kpi"><span>최대 낙폭</span><b class="dn">' + pct(B.mdd) + "</b><small>가장 많이 빠졌을 때</small></div>" +
        '<div class="kpi"><span>지수였다면</span><b class="' + cls(B.idx) + '">' + pct(B.idx) + "</b><small>" + esc(B.idxN) + L(" 같은 방법", ", same method") + "</small></div>" +
        '<div class="kpi"><span>지수보다</span><b class="' + cls(B.ret - B.idx) + '">' + (B.idx == null ? "—" : (B.ret - B.idx >= 0 ? "+" : "−") + Math.abs(B.ret - B.idx).toFixed(1) + "%p") + "</b><small>초과 성과</small></div></div>" + B.svg;
      if (R.rows.length > 1) h += '<div class="tbl">' + R.rows.map(function (r) { return '<div class="tr"><span class="n">' + esc(r.n) + "<small>" + esc(r.s) + '</small></span><span class="r ' + cls(r.v) + '">' + pct(r.v) + '</span><span class="r" style="color:var(--t2);font-size:11.5px">' + r.w + "%</span></div>"; }).join("") + "</div>";
    }
    h += '<div class="row"><button type="button" class="chip" id="wiSave">☆ 이 시나리오 저장</button></div></div>';
    el.innerHTML = h;
  }
  function run() {
    var b = curBasket(); if (!b.length) { last = { err: L(srcLabel() + "에 종목이 없습니다 — '직접 고르기'에서 아무 종목·ETF 나 넣어 보세요", srcLabel() + " is empty — use 'Pick my own' to add any stock or ETF") }; drawRes(last); return; }
    var my = ++tok; busy = 1; var g = D.getElementById("wiGo"); if (g) { g.disabled = true; g.textContent = "계산 중…"; }
    var done = function (R) { if (my !== tok) return; busy = 0; last = R; var g2 = D.getElementById("wiGo"); if (g2) { g2.disabled = false; g2.textContent = "계산하기"; } drawRes(R); var e = D.getElementById("wiRes"); if (e && e.scrollIntoView) e.scrollIntoView({ behavior: "smooth", block: "start" }); };
    (S.src === "acct" ? usdW(b) : Promise.resolve(b)).then(function (bw) {
      bw = bw.filter(function (x) { return x[1] > 0; }).slice(0, 20);
      var syms = bw.map(function (x) { return x[0]; }), extra = S.mode === "shock" ? S.fac.map(function (f) { return FAC[f[0]].s; }) : [isKr(syms[0]) ? "^KS11" : "^GSPC"];
      return Promise.all(syms.concat(extra).map(hist)).then(function (hs) {
        var items = [], miss = [];
        bw.forEach(function (x, i) { if (hs[i]) items.push({ s: x[0], w: x[1], h: hs[i] }); else miss.push(x[0]); });
        var fx = hs.slice(syms.length);
        if (!items.length) return done({ err: L("시세 기록을 받지 못했습니다(", "Could not load price history (") + miss.join(", ") + ")" });
        if (fx.some(function (x) { return !x; })) return done({ err: "비교 변수 기록을 받지 못했습니다 — 잠시 뒤 다시 시도해 주세요" });
        var tw = items.reduce(function (s, x) { return s + x.w; }, 0);
        var who = items.length === 1 ? nameOf(items[0].s) : srcLabel() + " " + (EN ? "(" + items.length + (items.length > 1 ? " stocks)" : " stock)") : items.length + "종목") + (miss.length ? L(" (기록 없음 ", " (no history: ") + miss.length + ")" : "");
        if (S.mode === "shock") {
          var port = items.length === 1 ? items[0].h : basketSeries(items); if (!port) return done({ err: "공통 거래일이 부족합니다" });
          var M = shockModel(port, fx, S.fac, S.hz); if (!M) return done({ err: "기록이 부족해 계산할 수 없습니다(상장 2년 미만일 수 있어요)" });
          var rows = items.length > 1 ? items.map(function (it) { var m1 = shockModel(it.h, fx, S.fac, S.hz); return m1 ? { s: it.s, n: nameOf(it.s), v: m1.final, b: m1.all.b.map(function (x) { return x.toFixed(2); }).join("/"), r2: Math.round(m1.all.r2 * 100), w: Math.round(it.w / tw * 100) } : null; }).filter(Boolean).sort(function (a, c) { return Math.abs(c.v * c.w) - Math.abs(a.v * a.w); }) : [];
          done({ kind: "shock", title: scenName(), who: who, port: M, rows: rows, facs: S.fac.slice(), hzName: (HZ.filter(function (z) { return z[0] === S.hz; })[0] || [0, ""])[1] });
        } else {
          var r = buyHold(items, fx[0], S.buyAgo, +S.amt || 1000000, S.dca); if (!r) return done({ err: "그 시점의 기록이 없습니다(상장 전일 수 있어요)" });
          r.buy.idxN = isKr(syms[0]) ? L("코스피", "KOSPI") : "S&P 500";
          done({ kind: "buy", title: scenName(), who: who, buy: r.buy, rows: r.rows });
        }
      });
    })["catch"](function (e) { done({ err: L("계산 중 오류: ", "Calculation error: ") + (e && e.message || e) }); });
  }
  function buyHold(items, idx, ago, amt, dca) {
    var al = align(items.map(function (x) { return x.h; }).concat([idx])), n = al.days.length; if (n < 30) return null;
    var startDay = al.days[n - 1] - Math.round(ago * 30.44), i0 = 0; while (i0 < n && al.days[i0] < startDay) i0++; if (i0 >= n - 5) return null;
    var tw = items.reduce(function (s, x) { return s + x.w; }, 0), K = items.length;
    var buyDays = [i0]; if (dca) { for (var m = 1; m < ago; m++) { var t = startDay + Math.round(m * 30.44), j = i0; while (j < n && al.days[j] < t) j++; if (j < n) buyDays.push(j); } }
    var per = amt / buyDays.length, sh = items.map(function () { return 0; }), ish = 0, paid = 0, path = [], ipath = [], peak = 0, mdd = 0, bi = 0;
    for (var i = i0; i < n; i++) {
      while (bi < buyDays.length && buyDays[bi] === i) { for (var k = 0; k < K; k++) sh[k] += per * items[k].w / tw / al.cols[k][i]; ish += per / al.cols[K][i]; paid += per; bi++; }
      var v = 0; for (var k2 = 0; k2 < K; k2++) v += sh[k2] * al.cols[k2][i]; var iv = ish * al.cols[K][i];
      path.push(v / paid); ipath.push(iv / paid); peak = Math.max(peak, v); mdd = Math.min(mdd, (v / peak - 1) * 100);
    }
    var val = path[path.length - 1] * paid, ret = (val / paid - 1) * 100, idxR = (ipath[ipath.length - 1] - 1) * 100;
    var all = path.concat(ipath), mn = Math.min.apply(null, all), mx = Math.max.apply(null, all), rg = (mx - mn) || 1, Wd = 320, Ht = 110;
    var pl = function (a) { return a.map(function (y, i) { return (i / Math.max(1, a.length - 1) * Wd).toFixed(1) + "," + (Ht - 6 - (y - mn) / rg * (Ht - 12)).toFixed(1); }).join(" "); };
    var y1 = (Ht - 6 - (1 - mn) / rg * (Ht - 12)).toFixed(1);
    var svg = '<svg class="sp" viewBox="0 0 ' + Wd + " " + Ht + '" preserveAspectRatio="none" aria-label="가치 흐름"><line x1="0" x2="' + Wd + '" y1="' + y1 + '" y2="' + y1 + '" stroke="rgba(127,127,127,.5)" stroke-dasharray="3 4"/><polyline points="' + pl(ipath) + '" fill="none" stroke="rgba(127,127,127,.8)" stroke-width="1.5" vector-effect="non-scaling-stroke"/><polyline points="' + pl(path) + '" fill="none" stroke="' + (ret >= 0 ? "#D42F2F" : "#2160D8") + '" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg><div class="note">굵은 선 = 이 바구니 · 회색 = 지수 · 점선 = 넣은 돈</div>';
    var rows = items.length > 1 ? items.map(function (it, k) { return { s: it.s, n: nameOf(it.s), v: (al.cols[k][n - 1] / al.cols[k][i0] - 1) * 100, w: Math.round(it.w / tw * 100) }; }).sort(function (a, b) { return b.v - a.v; }) : [];
    return { buy: { val: val, paid: paid, ret: ret, mdd: mdd, idx: idxR, svg: svg }, rows: rows };
  }
  /* 검색: 화면이 가진 미국·한국 시세 + 일본·중국 목록 + 직접 입력한 기호 */
  function suggest(t) {
    var el = D.getElementById("wiSug"); if (!el) return; t = String(t || "").trim(); if (!t) { el.innerHTML = ""; return; }
    var tl = t.toLowerCase(), pool = [];
    try { (W.__lastQuotesArr || []).forEach(function (q) { pool.push([q.symbol, q.name || ""]); }); } catch (e) {}
    try { if (W.luxEtc) W.luxEtc.list().forEach(function (q) { pool.push([q.symbol, q.name || ""]); }); } catch (e) {}
    if (W.luxFind) { W.luxFindReady(); pool = W.luxFind(t, 7).map(function (f) { return [f.r.y, f.r.nm]; }); }   // [V33.1053] 공용 찾기(초성·오타·한영 자판)
    var r = W.luxFind ? pool : pool.filter(function (x) { return x[0] && (x[0].toLowerCase().indexOf(tl) >= 0 || x[1].toLowerCase().indexOf(tl) >= 0); }).slice(0, 7);
    var raw = t.toUpperCase().replace(/\s+/g, "");
    if (/^[A-Z0-9.^=\-]{1,16}$/.test(raw) && !r.some(function (x) { return x[0] === raw; })) r.push([raw, "기호 그대로 넣기 (모든 상장 주식·ETF)"]);
    el.innerHTML = r.map(function (x) { return '<button type="button" data-add="' + esc(x[0]) + '"><span>' + esc(x[1] || x[0]) + "</span><small>" + esc(x[0]) + "</small></button>"; }).join("");
  }
  function onClick(e) {
    var b = e.target.closest("button,[data-sl]"); if (!b || !root.contains(b)) return; var d = b.dataset;
    if (d.src) { S.src = d.src; save(); render(); return; }
    if (d.mode) { S.mode = d.mode; save(); render(); return; }
    if (d.fk) { var i = S.fac.map(function (f) { return f[0]; }).indexOf(d.fk); if (i >= 0) { if (S.fac.length > 1) S.fac.splice(i, 1); } else { if (S.fac.length >= 3) S.fac.shift(); S.fac.push([d.fk, FAC[d.fk].p[2]]); } save(); render(); return; }
    if (d.fp) { var a = d.fp.split(":"); S.fac[+a[0]][1] = +a[1]; save(); render(); return; }
    if (d.hz) { S.hz = +d.hz; save(); render(); return; }
    if (d.ago) { S.buyAgo = +d.ago; save(); render(); return; }
    if (d.dca) { S.dca = d.dca === "1"; save(); render(); return; }
    if (d.add) { if (S.basket.length >= 20) return; if (!S.basket.some(function (x) { return x[0] === d.add; })) S.basket.push([d.add, 10]); save(); render(); var q = D.getElementById("wiQ"); if (q) q.focus(); return; }
    if (d.bx) { S.basket.splice(+d.bx, 1); save(); render(); return; }
    if (d.sd) { S.saved.splice(+d.sd, 1); save(); render(); return; }
    if (d.sl) { var sc = S.saved[+d.sl]; if (sc) { ["mode", "src", "fac", "hz", "buyAgo", "amt", "dca"].forEach(function (k) { if (sc.v[k] != null) S[k] = JSON.parse(JSON.stringify(sc.v[k])); }); if (sc.v.basket) S.basket = sc.v.basket.slice(); save(); render(); run(); } return; }
    if (b.id === "wiGo") { run(); return; }
    if (b.id === "wiSave") { var v = { mode: S.mode, src: S.src, fac: S.fac, hz: S.hz, buyAgo: S.buyAgo, amt: S.amt, dca: S.dca, basket: S.src === "mine" ? S.basket : null }; S.saved = [{ n: scenName().slice(0, 40), v: JSON.parse(JSON.stringify(v)) }].concat(S.saved).slice(0, 8); save(); var el = D.getElementById("wiSave"); if (el) el.textContent = "★ 저장했어요"; var sv = root.querySelector(".gc:last-of-type"); render(); return; }
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === "wiQ") { suggest(t.value); return; }
    if (t.dataset.fr != null) { var i = +t.dataset.fr; S.fac[i][1] = +t.value; t.style.setProperty("--p", ((+t.value - t.min) / (t.max - t.min) * 100).toFixed(1) + "%"); var v = t.parentNode.querySelector(".v"); var F = FAC[S.fac[i][0]]; if (v) { v.textContent = (S.fac[i][1] > 0 ? "+" : S.fac[i][1] < 0 ? "−" : "") + Math.abs(+S.fac[i][1]).toFixed(F.u === "pp" ? 2 : 0) + (F.u === "pp" ? "%p" : "%"); v.className = "v " + cls(S.fac[i][1]); } return; }
    if (t.dataset.bw != null) { var w = +String(t.value).replace(/[^0-9.]/g, ""); if (w >= 0) S.basket[+t.dataset.bw][1] = w; return; }
    if (t.id === "wiAmt") { var a = +String(t.value).replace(/[^0-9.]/g, ""); if (a > 0) S.amt = a; return; }
  }
  function onChange(e) { var t = e.target; if (t.dataset.fr != null || t.dataset.bw != null || t.id === "wiAmt") save(); }
  W.luxWI = {
    mount: function (el) {
      if (!el) return; var fresh = root !== el; root = el;
      if (fresh) { el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onChange); }
      try { var pv = W.luxMine && W.luxMine.wiLoad ? W.luxMine.wiLoad() : null; if (pv && !S.__synced) { if (Array.isArray(pv.basket) && pv.basket.length) S.basket = pv.basket; if (Array.isArray(pv.saved)) S.saved = pv.saved; S.__synced = 1; } } catch (e) {}
      render();
    }
  };
})();
