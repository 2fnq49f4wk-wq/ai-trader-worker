/* [V33.1000] ★AI 성능★(사용자 12-27 "현재 AI 상태랑 성능 수준을 직관적으로 그래프로 · S&P500 과 대조") — AI 작동원리 03 탭(#aiPerf).
   자료: GET /api/ai-perf(워커 swrJson 30분 · 날짜별 총자산 + 지수 종가) · 채점 상태는 공개 사본 pub/f/uq_comp.js. 계산(초과수익·낙폭·운 검정)은 모두 화면에서 한다. */
(function () {
  'use strict';
  function EN() { try { return !!(window.luxLang && window.luxLang.get && window.luxLang.get() === 'en'); } catch (e) { return false; } }
  function L(k, e) { return EN() ? e : k; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pct(v, d) { return v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d == null ? 1 : d) + '%'; }
  function pp(v) { return v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + L('%p', ' pp'); }
  var MK = ['us', 'kr', 'cn', 'jp'], root = null, DATA = null, CPS = null, mk = 'us', per = 'all', off = {}, timer = 0, busy = false, err = false;
  function mName(k) { return { us: L('미국', 'US'), kr: L('한국', 'Korea'), cn: L('중국', 'China'), jp: L('일본', 'Japan') }[k]; }
  function iName(n) { return EN() ? ({ '나스닥': 'Nasdaq', '다우': 'Dow', '코스피': 'KOSPI', '코스닥': 'KOSDAQ', '상해종합': 'Shanghai', '닛케이 225': 'Nikkei 225' }[n] || n) : n; }
  var PER = [['all', '전체', 'All'], ['3m', '3개월', '3M'], ['1m', '1개월', '1M'], ['new', '새 AI 이후', 'New AI']];

  var CSS = '#aiPerf{--p-c:#11161e;--p-l:rgba(230,233,238,.12);--p-g:rgba(230,233,238,.08);--p-t:#e9edf3;--p-s:#a7b0be;--s0:#3987e5;--s1:#d95926;--s2:#199e70;--s3:#9085e9;--ok:#3ddc97;--wa:#f5c451;--no:#ff7a86;color:var(--p-t);font-size:14px;line-height:1.5;display:none}' +
    'html[data-theme="light"] #aiPerf{--p-c:rgba(255,255,255,.86);--p-l:rgba(16,24,40,.12);--p-g:rgba(16,24,40,.08);--p-t:#141a22;--p-s:#434e5e;--s0:#2a78d6;--s1:#eb6834;--s2:#1baf7a;--s3:#4a3aa7;--ok:#0a7048;--wa:#855800;--no:#b82533}' +
    '#page-nnviz[data-brain-view="perf"] #aiPerf{display:block}#page-nnviz[data-brain-view="perf"] .nnviz-content>:not(.nnv-head):not(.mission-nav):not(#aiPerf){display:none!important}' +
    '#aiPerf *{box-sizing:border-box}#aiPerf .c{background:var(--p-c);border:1px solid var(--p-l);border-radius:18px;padding:18px 20px;margin:0 0 14px;min-width:0}' +
    '#aiPerf h3{margin:0;font-size:16px;font-weight:700;letter-spacing:-.2px}#aiPerf .sub{color:var(--p-s);font-size:13px;margin:2px 0 0}' +
    '#aiPerf .bar{display:flex;gap:10px 14px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:14px 0}' +
    '#aiPerf .sg{display:inline-flex;gap:3px;padding:3px;border:1px solid var(--p-l);border-radius:12px;background:var(--p-c);max-width:100%}#aiPerf .sg button{border:0;background:none;color:var(--p-s);font:600 13px/1 inherit;font-family:inherit;min-height:38px;padding:0 14px;border-radius:9px;cursor:pointer;white-space:nowrap}#aiPerf .sg button[aria-pressed="true"]{background:var(--p-t);color:var(--p-bg,#11161e)}html[data-theme="light"] #aiPerf .sg button[aria-pressed="true"]{color:#fff}#aiPerf button:focus-visible{outline:2px solid var(--s0);outline-offset:2px}' +
    '#aiPerf .hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:18px 28px;align-items:center}#aiPerf .big{font-size:44px;font-weight:800;letter-spacing:-1.4px;line-height:1.05;margin:6px 0 4px}#aiPerf .vs{display:flex;gap:6px 18px;flex-wrap:wrap;color:var(--p-s);font-size:13.5px}#aiPerf .vs b{color:var(--p-t);font-variant-numeric:tabular-nums}' +
    '#aiPerf .vd{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px}#aiPerf .vd i{width:10px;height:10px;border-radius:50%;background:currentColor;flex:none}#aiPerf .ok{color:var(--ok)}#aiPerf .wa{color:var(--wa)}#aiPerf .no{color:var(--no)}' +
    '#aiPerf .mt{position:relative;height:10px;border-radius:6px;background:var(--p-g);margin:12px 0 6px;overflow:hidden}#aiPerf .mt i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:var(--s0)}#aiPerf .ml{display:flex;justify-content:space-between;font-size:12px;color:var(--p-s)}' +
    '#aiPerf .lg{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 2px}#aiPerf .lg button{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--p-l);background:none;color:var(--p-t);font:500 13px/1 inherit;font-family:inherit;border-radius:999px;min-height:34px;padding:0 12px;cursor:pointer}#aiPerf .lg button i{width:14px;height:3px;border-radius:2px;background:var(--k)}#aiPerf .lg button[aria-pressed="false"]{opacity:.5;text-decoration:line-through}' +
    '#aiPerf .pl{position:relative;touch-action:pan-y}#aiPerf .pl svg{display:block;width:100%;overflow:visible}#aiPerf svg text{fill:var(--p-s);font-size:12px;font-family:inherit;font-variant-numeric:tabular-nums}#aiPerf svg text.e{font-weight:700;fill:var(--p-t)}' +
    '#aiPerf .tp{position:absolute;top:0;pointer-events:none;background:var(--p-tip,#0b0f15);color:#f2f5f9;border-radius:10px;padding:8px 11px;font-size:12.5px;line-height:1.55;box-shadow:0 8px 24px rgba(0,0,0,.28);white-space:nowrap;opacity:0;transition:opacity .1s;z-index:3}#aiPerf .tp b{font-variant-numeric:tabular-nums;margin-left:auto}#aiPerf .tp div{display:flex;gap:8px;align-items:center}#aiPerf .tp i{width:10px;height:3px;border-radius:2px}' +
    '#aiPerf .kp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0 0 14px}#aiPerf .kp>div{background:var(--p-c);border:1px solid var(--p-l);border-radius:16px;padding:14px 16px;min-width:0}#aiPerf .kp span{display:block;color:var(--p-s);font-size:12.5px}#aiPerf .kp b{display:block;font-size:24px;font-weight:750;letter-spacing:-.5px;margin:3px 0 1px}#aiPerf .kp small{color:var(--p-s);font-size:12px}' +
    '#aiPerf .g2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}#aiPerf .st{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:12px}#aiPerf .st>div{border:1px solid var(--p-l);border-radius:14px;padding:12px 14px;font-size:13px;color:var(--p-s)}#aiPerf .st b{color:var(--p-t);font-size:14.5px}#aiPerf .st .vd{font-size:13px;margin:4px 0 6px}' +
    '#aiPerf details{margin-top:10px;color:var(--p-s);font-size:13px}#aiPerf summary{cursor:pointer;min-height:32px;display:flex;align-items:center}#aiPerf table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}#aiPerf th,#aiPerf td{padding:7px 6px;text-align:right;border-bottom:1px solid var(--p-g);font-weight:500}#aiPerf th:first-child,#aiPerf td:first-child{text-align:left}#aiPerf td{color:var(--p-t)}' +
    '#aiPerf .ld{padding:40px 10px;text-align:center;color:var(--p-s)}' +
    '@media (max-width:760px){#aiPerf .c{padding:15px 14px;border-radius:16px}#aiPerf .hero,#aiPerf .g2{grid-template-columns:minmax(0,1fr)}#aiPerf .kp,#aiPerf .st{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#aiPerf .big{font-size:36px}#aiPerf .sg{width:100%}#aiPerf .sg button{flex:1;padding:0 4px}#aiPerf .kp b{font-size:20px}}';

  /* 날짜 정렬: AI 의 날마다 '그날까지의 마지막 지수 종가' */
  function at(a, d) { var r = null; for (var i = 0; i < a.length; i++) { if (a[i][0] > d) break; r = a[i][1]; } return r; }
  function build() {
    var h = (DATA.ai[mk] || []).filter(function (x) { return x[1] > 0; }); if (h.length < 2) return null;
    var ix = (DATA.ix[mk] || []).filter(function (x) { return x.p && x.p.length > 2; }), i0 = 0, last = h[h.length - 1][0];
    if (per !== 'all') {
      var cut = per === 'new' ? DATA.newAi : new Date(Date.parse(last + 'T00:00:00Z') - (per === '1m' ? 30 : 91) * 864e5).toISOString().slice(0, 10);
      while (i0 < h.length - 2 && h[i0 + 1][0] < cut) i0++;
    }
    var v = h.slice(i0), b = v[0][1], S = [{ n: 'AI', k: 0, y: v.map(function (x) { return (x[1] / b - 1) * 100; }) }];
    ix.forEach(function (x, j) { var b0 = at(x.p, v[0][0]); if (b0 > 0) S.push({ n: x.n, k: j + 1, y: v.map(function (q) { return (at(x.p, q[0]) / b0 - 1) * 100; }) }); });
    return { d: v.map(function (x) { return x[0]; }), S: S };
  }
  function ret(y) { var o = []; for (var i = 1; i < y.length; i++) o.push(((1 + y[i] / 100) / (1 + y[i - 1] / 100) - 1) * 100); return o; }
  function mdd(y) { var p = -1e9, m = 0; y.forEach(function (x) { p = Math.max(p, 1 + x / 100); m = Math.min(m, (1 + x / 100) / p - 1); }); return m * 100; }
  function phi(z) { var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
  function stats(B) {
    var a = B.S[0].y, x = B.S[1] && B.S[1].y, o = { r: a[a.length - 1], dd: mdd(a), n: a.length - 1 }; if (!x) return o;
    var ra = ret(a), rx = ret(x), e = ra.map(function (v, i) { return v - rx[i]; }), m = e.reduce(function (s, v) { return s + v; }, 0) / e.length, sd = Math.sqrt(e.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0) / Math.max(1, e.length - 1));
    o.x = x[x.length - 1]; o.ddx = mdd(x); o.ex = o.r - o.x; o.t = sd > 0 ? m / (sd / Math.sqrt(e.length)) : 0; o.p = 1 - phi(o.t); o.win = e.filter(function (v) { return v > 0; }).length / e.length * 100;
    var vol = function (q) { var u = q.reduce(function (s, v) { return s + v; }, 0) / q.length; return Math.sqrt(q.reduce(function (s, v) { return s + (v - u) * (v - u); }, 0) / Math.max(1, q.length - 1) * 252); };
    o.vol = vol(ra); o.volx = vol(rx); o.need = o.t > 0.05 ? Math.max(0, Math.ceil(e.length * Math.pow(1.645 / o.t, 2) - e.length)) : null; return o;
  }
  function verdict(s) {
    if (s.ex == null) return ['wa', L('비교할 지수 자료가 없습니다', 'No index data to compare')];
    if (s.n < 20) return ['wa', L('판단하기엔 너무 짧습니다', 'Too short to judge')];
    if (s.ex <= 0) return ['no', L('지수에 뒤지고 있습니다', 'Behind the index')];
    if (s.p < 0.05) return ['ok', L('지수를 앞섭니다 · 운으로 보기 어렵습니다', 'Ahead of the index · unlikely to be luck')];
    return ['wa', L('지수를 앞서지만 아직 운일 수 있습니다', 'Ahead of the index, but it could still be luck')];
  }
  function dur(d) { var m = Math.max(1, Math.round(d / 21)); return m < 24 ? m + L('개월', ' months') : Math.round(m / 12) + L('년', ' years'); }
  function nice(a, b, n) { var r = b - a || 1, s = Math.pow(10, Math.floor(Math.log(r / n) / Math.LN10)), m = r / n / s; s *= m > 5 ? 10 : m > 2 ? 5 : m > 1 ? 2 : 1; var o = []; for (var v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) o.push(+v.toFixed(6)); return o; }
  function md(d) { return +d.slice(5, 7) + '/' + +d.slice(8); }

  function lines(host, B, H, fill) {
    var W = Math.max(280, host.clientWidth), S = fill ? B.S : B.S.filter(function (s) { return !off[s.n]; }), R = fill ? 8 : (W < 520 ? 58 : 96), l = 42, t = 10, b = 24, n = B.d.length;
    var all = [0]; S.forEach(function (s) { all = all.concat(s.y); }); var mn = Math.min.apply(null, all), mx = Math.max.apply(null, all), pd = (mx - mn) * .06 || 1; mn -= pd; mx += pd;
    var X = function (i) { return l + i / Math.max(1, n - 1) * (W - l - R); }, Y = function (v) { return t + (mx - v) / (mx - mn) * (H - t - b); }, h = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="' + esc(host.getAttribute('data-al') || '') + '">';
    nice(mn, mx, H < 180 ? 3 : 5).forEach(function (v) { h += '<line x1="' + l + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="var(--p-g)" stroke-width="' + (v === 0 ? 1.6 : 1) + '"' + (v === 0 ? ' style="stroke:var(--p-l)"' : '') + '/><text x="' + (l - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%</text>'; });
    var step = Math.max(1, Math.ceil(n / (W < 520 ? 4 : 7))); for (var i = 0; i < n; i += step) { if (n - 1 - i < step * .6 && i !== n - 1 && i) continue; h += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i ? 'middle' : 'start') + '">' + md(B.d[i]) + '</text>'; }
    if (!fill && per !== 'new' && DATA.newAi) { var ni = -1; for (i = 0; i < n; i++) if (B.d[i] >= DATA.newAi) { ni = i; break; } if (ni > 0) h += '<line x1="' + X(ni).toFixed(1) + '" x2="' + X(ni).toFixed(1) + '" y1="' + (t + 12) + '" y2="' + (H - b) + '" stroke="var(--p-s)" stroke-dasharray="3 4"/><text x="' + (X(ni) - 5).toFixed(1) + '" y="' + (t + 8) + '" text-anchor="end">' + L('새 AI 시작', 'New AI') + '</text>'; }
    if (fill) {
      var y = S[0].y, P = y.map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' '), z = Y(0).toFixed(1), id = 'apc' + Math.random().toString(36).slice(2, 7);
      h += '<defs><clipPath id="' + id + 'a"><rect x="0" y="0" width="' + W + '" height="' + z + '"/></clipPath><clipPath id="' + id + 'b"><rect x="0" y="' + z + '" width="' + W + '" height="' + (H - z) + '"/></clipPath></defs>';
      [['a', '--s0'], ['b', '--s1']].forEach(function (c) { h += '<g clip-path="url(#' + id + c[0] + ')"><polygon points="' + X(0) + ',' + z + ' ' + P + ' ' + X(n - 1) + ',' + z + '" fill="var(' + c[1] + ')" opacity=".22"/><polyline points="' + P + '" fill="none" stroke="var(' + c[1] + ')" stroke-width="2" stroke-linejoin="round"/></g>'; });
    } else {
      S.slice().reverse().forEach(function (s) { h += '<polyline points="' + s.y.map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' ') + '" fill="none" stroke="var(--s' + s.k + ')" stroke-width="' + (s.k ? 1.8 : 3) + '" stroke-linejoin="round" stroke-linecap="round"/>'; });
      var lb = S.map(function (s) { return { s: s, y: Y(s.y[n - 1]) }; }).sort(function (a, b) { return a.y - b.y; }); for (i = 1; i < lb.length; i++) if (lb[i].y - lb[i - 1].y < 15) lb[i].y = lb[i - 1].y + 15;
      var ov = lb.length ? lb[lb.length - 1].y - (H - b) : 0; if (ov > 0) for (i = lb.length - 1; i >= 0; i--) { lb[i].y = Math.min(lb[i].y, H - b - (lb.length - 1 - i) * 15); }
      lb.forEach(function (o) { var s = o.s; h += '<circle cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(s.y[n - 1]).toFixed(1) + '" r="' + (s.k ? 3 : 4.5) + '" fill="var(--s' + s.k + ')" stroke="var(--p-c)" stroke-width="2"/><text class="' + (s.k ? '' : 'e') + '" x="' + (W - R + 9) + '" y="' + (o.y + 4).toFixed(1) + '">' + (W < 520 ? '' : esc(iName(s.n)).replace(' 225', '').replace('S&amp;P 500', 'S&amp;P') + ' ') + pct(s.y[n - 1]) + '</text>'; });
    }
    h += '<g class="cr" style="display:none"><line y1="' + t + '" y2="' + (H - b) + '" stroke="var(--p-s)"/></g></svg><div class="tp" role="status"></div>'; host.innerHTML = h;
    var cr = host.querySelector('.cr'), tp = host.querySelector('.tp');
    var mv = function (ev) { var r = host.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((ev.clientX - r.left - l) / (W - l - R) * (n - 1)))), x = X(i); cr.style.display = ''; cr.firstChild.setAttribute('x1', x); cr.firstChild.setAttribute('x2', x);
      tp.innerHTML = '<div style="opacity:.8">' + esc(B.d[i]) + '</div>' + S.map(function (s) { return '<div><i style="background:var(--s' + (fill ? (s.y[i] < 0 ? 1 : 0) : s.k) + ')"></i>' + (fill ? L('AI − 지수', 'AI − index') : esc(iName(s.n))) + '<b>' + (fill ? pp(s.y[i]) : pct(s.y[i])) + '</b></div>'; }).join(''); tp.style.opacity = 1; var w = tp.offsetWidth; tp.style.left = (x + 14 + w > W ? Math.max(0, x - w - 14) : x + 14) + 'px'; };
    host.onpointermove = mv; host.onpointerdown = mv; host.onpointerleave = function () { cr.style.display = 'none'; tp.style.opacity = 0; };
  }
  function months(B) { var o = [], x = B.S[1], a = B.S[0].y, pa = 0, px = 0; for (var i = 1; i < B.d.length; i++) if (i === B.d.length - 1 || B.d[i + 1].slice(0, 7) !== B.d[i].slice(0, 7)) { var g = function (y, p) { return ((1 + y / 100) / (1 + p / 100) - 1) * 100; }; o.push([B.d[i].slice(0, 7), g(a[i], pa), x ? g(x.y[i], px) : null]); pa = a[i]; px = x ? x.y[i] : 0; } return o; }
  function bars(host, M, nm) {
    var W = Math.max(280, host.clientWidth), H = 210, l = 42, t = 12, b = 24, all = [0]; M.forEach(function (m) { all.push(m[1]); if (m[2] != null) all.push(m[2]); }); var mn = Math.min.apply(null, all) * 1.1, mx = Math.max.apply(null, all) * 1.1 || 1, Y = function (v) { return t + (mx - v) / (mx - mn || 1) * (H - t - b); }, g = (W - l - 6) / M.length, w = Math.min(22, g * .34);
    var h = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="' + L('월별 수익률 비교', 'Monthly returns') + '">'; nice(mn, mx, 4).forEach(function (v) { h += '<line x1="' + l + '" x2="' + W + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="var(--p-g)"/><text x="' + (l - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%</text>'; });
    M.forEach(function (m, i) { var c = l + g * i + g / 2; [[m[1], -w - 1, 0], [m[2], 1, 1]].forEach(function (q) { if (q[0] == null) return; var y0 = Y(0), y1 = Y(q[0]), hh = Math.max(1.5, Math.abs(y1 - y0)), r = Math.min(4, hh / 2, w / 2), x = c + q[1], u = q[0] >= 0; h += '<path d="' + (u ? 'M' + x + ' ' + y0 + 'v' + -(hh - r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + (hh - r) + 'z' : 'M' + x + ' ' + y0 + 'v' + (hh - r) + 'q0 ' + r + ' ' + r + ' ' + r + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + -r + 'v' + -(hh - r) + 'z') + '" fill="var(--s' + q[2] + ')"/>'; }); h += '<text x="' + c + '" y="' + (H - 6) + '" text-anchor="middle">' + (+m[0].slice(5)) + L('월', '') + '</text><rect data-i="' + i + '" x="' + (l + g * i) + '" y="0" width="' + g + '" height="' + H + '" fill="transparent"/>'; });
    host.innerHTML = h + '</svg><div class="tp"></div>'; var tp = host.querySelector('.tp'); host.onpointermove = host.onpointerdown = function (e) { var i = e.target.getAttribute && e.target.getAttribute('data-i'); if (i == null) return; var m = M[i]; tp.innerHTML = '<div style="opacity:.8">' + m[0] + '</div><div><i style="background:var(--s0)"></i>AI<b>' + pct(m[1]) + '</b></div><div><i style="background:var(--s1)"></i>' + esc(iName(nm)) + '<b>' + pct(m[2]) + '</b></div>'; tp.style.opacity = 1; var x = l + g * i + g / 2; tp.style.left = Math.max(0, Math.min(W - tp.offsetWidth, x - tp.offsetWidth / 2)) + 'px'; }; host.onpointerleave = function () { tp.style.opacity = 0; };
  }
  function state() {
    var M = (CPS && CPS.markets) || {}, now = Date.now();
    return '<div class="c"><h3>' + L('지금 AI 상태', 'AI status now') + '</h3><p class="sub">' + L('매일 장 마감 뒤 순위를 새로 매깁니다', 'Ranks are recomputed after each close') + '</p><div class="st">' + MK.map(function (k) {
      var m = M[k], age = m ? (now - Date.parse(m.day + 'T00:00:00Z')) / 864e5 : null, c = !m ? ['wa', L('확인 중', 'Checking')] : age > 5 ? ['no', L('채점이 밀림', 'Scoring late')] : m.policy === 'switch' ? ['ok', L('새 AI 로 운용 중', 'Run by the new AI')] : ['wa', L('종전 규칙으로 운용', 'Run by the previous rules')];
      return '<div><b>' + mName(k) + '</b><div class="vd ' + c[0] + '"><i></i>' + c[1] + '</div>' + (m ? L('채점일 ', 'Scored ') + esc(m.day.slice(5).replace('-', '/')) + '<br>' + L('투자 비중 목표 ', 'Target exposure ') + Math.round(m.exposure * 100) + '%<br>' + (m.bear ? L('지수 약세 — 비중 조절', 'Index weak') : L('지수 추세 정상', 'Index trend normal')) : '') + '</div>'; }).join('') + '</div></div>';
  }
  function draw() {
    if (!root) return;
    if (!DATA) { root.innerHTML = '<div class="c ld">' + (err ? L('자료를 못 받았습니다 — 잠시 뒤 다시 시도합니다', 'Could not load data — retrying shortly') : L('성능 자료를 불러오는 중…', 'Loading performance…')) + '</div>'; return; }
    var B = build(), tabs = '<div class="bar"><div class="sg" role="group" aria-label="' + L('시장', 'Market') + '">' + MK.map(function (k) { return '<button type="button" data-m="' + k + '" aria-pressed="' + (k === mk) + '">' + mName(k) + '</button>'; }).join('') + '</div><div class="sg" role="group" aria-label="' + L('기간', 'Period') + '">' + PER.map(function (p) { return '<button type="button" data-p="' + p[0] + '" aria-pressed="' + (p[0] === per) + '">' + L(p[1], p[2]) + '</button>'; }).join('') + '</div></div>';
    if (!B) { root.innerHTML = tabs + '<div class="c ld">' + L('아직 기록이 부족합니다', 'Not enough history yet') + '</div>' + state(); return; }
    var s = stats(B), v = verdict(s), bn = B.S[1] ? iName(B.S[1].n) : '', conf = s.p == null ? 0 : Math.max(3, Math.min(100, (0.5 - s.p) / 0.45 * 100));   // 0 = 운과 같음(50%) · 100 = 실력으로 볼 기준(95%)
    root.innerHTML = tabs +
      '<div class="c hero"><div><h3>' + mName(mk) + L(' AI 수익률', ' AI return') + '</h3><p class="sub">' + esc(B.d[0]) + ' ~ ' + esc(B.d[B.d.length - 1]) + '</p><div class="big">' + pct(s.r) + '</div><div class="vs">' + B.S.slice(1).map(function (x) { return '<span>' + esc(iName(x.n)) + ' <b>' + pct(x.y[x.y.length - 1]) + '</b></span>'; }).join('') + '</div></div>' +
      '<div><div class="vd ' + v[0] + '"><i></i>' + v[1] + '</div>' + (s.p != null && s.n >= 20 ? '<div class="mt"><i style="width:' + conf.toFixed(0) + '%"></i></div><div class="ml"><span>' + L('운과 같음', 'Same as luck') + '</span><span>' + L('실력으로 볼 기준', 'Skill threshold') + '</span></div><p class="sub" style="margin-top:8px">' + (s.ex > 0 ? L('실력이 없어도 우연히 이만큼 앞설 확률은 약 ' + Math.round(s.p * 100) + '%입니다. ', 'With no skill, the chance of being this far ahead is about ' + Math.round(s.p * 100) + '%. ') + (s.p >= .05 && s.need ? L('지금 추세가 이어져도 기준을 넘으려면 약 ' + dur(s.need) + '이 더 필요합니다.', 'At this pace it needs about ' + dur(s.need) + ' more to pass.') : '') : L('이 기간에는 ' + bn + '에 투자하는 편이 나았습니다.', 'Over this period ' + bn + ' did better.')) + '</p>' : '<p class="sub" style="margin-top:8px">' + L('거래일 ' + s.n + '일치뿐이라 실력과 운을 가를 수 없습니다.', 'Only ' + s.n + ' trading days, too few to tell skill from luck.') + '</p>') + '</div></div>' +
      '<div class="c"><h3>' + L('AI 와 지수 비교', 'AI vs the indexes') + '</h3><p class="sub">' + L('기간 첫날을 0%로 맞춘 누적 수익률 · 비용을 뺀 AI 계좌 기준', 'Cumulative return from the first day · AI account after costs') + '</p><div class="lg">' + B.S.map(function (x) { return '<button type="button" data-s="' + esc(x.n) + '" aria-pressed="' + !off[x.n] + '" style="--k:var(--s' + x.k + ')"><i></i>' + esc(iName(x.n)) + '</button>'; }).join('') + '</div><div class="pl" id="apL" data-al="' + L('AI 와 지수 누적 수익률', 'AI and index cumulative returns') + '"></div></div>' +
      '<div class="kp"><div><span>' + L('지수 대비', 'vs index') + '</span><b>' + pp(s.ex) + '</b><small>' + esc(bn) + L(' 기준', '') + '</small></div><div><span>' + L('최대 낙폭', 'Max drawdown') + '</span><b>' + pct(s.dd) + '</b><small>' + L('지수 ', 'Index ') + pct(s.ddx) + '</small></div><div><span>' + L('흔들림(연 변동성)', 'Volatility (annual)') + '</span><b>' + (s.vol ? s.vol.toFixed(0) + '%' : '—') + '</b><small>' + L('지수 ', 'Index ') + (s.volx ? s.volx.toFixed(0) + '%' : '—') + '</small></div><div><span>' + L('지수를 이긴 날', 'Days ahead of index') + '</span><b>' + (s.win != null ? s.win.toFixed(0) + '%' : '—') + '</b><small>' + s.n + L('거래일 중', ' trading days') + '</small></div></div>' +
      '<div class="g2"><div class="c"><h3>' + L('지수보다 얼마나 앞섰나', 'Lead over the index') + '</h3><p class="sub">' + L('0 위(파랑) = AI 가 앞섬 · 아래(주황) = 지수가 앞섬', 'Above 0 (blue): AI ahead · below (orange): index ahead') + '</p><div class="pl" id="apX" data-al="' + L('AI 누적 수익률 − 지수', 'AI minus index') + '"></div></div><div class="c"><h3>' + L('월별 수익률', 'Monthly returns') + '</h3><p class="sub"><span style="color:var(--s0)">■</span> AI &nbsp; <span style="color:var(--s1)">■</span> ' + esc(bn) + '</p><div class="pl" id="apM"></div></div></div>' +
      '<div class="c" style="padding-top:10px;padding-bottom:10px"><details style="margin:0"><summary>' + L('표로 보기', 'Show as table') + '</summary><table><thead><tr><th>' + L('월', 'Month') + '</th><th>AI</th><th>' + esc(bn) + '</th><th>' + L('차이', 'Diff') + '</th></tr></thead><tbody>' + months(B).map(function (m) { return '<tr><td>' + m[0] + '</td><td>' + pct(m[1]) + '</td><td>' + pct(m[2]) + '</td><td>' + pp(m[2] == null ? null : m[1] - m[2]) + '</td></tr>'; }).join('') + '</tbody></table></details></div>' + state() +
      '<p class="sub" style="margin:0 4px 16px;font-size:12px">' + L('가상 자금 성적이며 미래 수익을 보장하지 않습니다. 지수는 배당을 뺀 값입니다. 12월 15일 전은 옛 AI 성적입니다.', 'Virtual-money results; no guarantee of future returns. Indexes exclude dividends. Results before 15 December come from the previous AI.') + '</p>';
    plot(B);
  }
  function plot(B) { B = B || build(); if (!B) return; var q = function (i) { return root.querySelector('#' + i); }; if (q('apL')) lines(q('apL'), B, window.innerWidth < 760 ? 250 : 330); if (B.S[1]) { if (q('apX')) lines(q('apX'), { d: B.d, S: [{ n: 'x', k: 0, y: B.S[0].y.map(function (v, i) { return v - B.S[1].y[i]; }) }] }, 210, true); if (q('apM')) bars(q('apM'), months(B), B.S[1].n); } }
  function pull() {
    if (busy) return; busy = true;
    var j = function (u, o) { return fetch(u, o).then(function (r) { if (!r.ok) throw 0; return r.json(); }); };
    Promise.all([j('/api/ai-perf'), j((window.LUX_PUB_BASE || (location.protocol + '//data.' + location.hostname.replace(/^www\./, ''))) + '/pub/f/uq_comp.js', { mode: 'cors', credentials: 'omit' })['catch'](function () { return j('/api/uq-composite')['catch'](function () { return null; }); })])
      .then(function (r) { busy = false; if (r[0] && r[0].ai) { DATA = r[0]; err = false; } else err = true; CPS = r[1]; draw(); })['catch'](function () { busy = false; err = true; if (!DATA) draw(); setTimeout(function () { if (vis()) pull(); }, 8000); });
  }
  function vis() { var p = document.getElementById('page-nnviz'); return !!(root && !document.hidden && p && p.classList.contains('active') && p.getAttribute('data-brain-view') === 'perf'); }
  window.AiPerf = { mount: function (el) {
    if (root === el) { if (!DATA) pull(); else plot(); return; }
    root = el; if (!document.getElementById('aiPerfCss')) { var st = document.createElement('style'); st.id = 'aiPerfCss'; st.textContent = CSS; document.head.appendChild(st); }
    el.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var m = b.getAttribute('data-m'), p = b.getAttribute('data-p'), s = b.getAttribute('data-s'); if (m) { mk = m; off = {}; } else if (p) per = p; else if (s) { off[s] = !off[s]; if (build().S.every(function (x) { return off[x.n]; })) off[s] = false; } else return; draw(); });
    var rz = 0; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (vis()) plot(); }, 150); });
    document.addEventListener('lux:lang', function () { draw(); }); clearInterval(timer); timer = setInterval(function () { if (vis()) pull(); }, 30 * 60000); draw(); pull();
  } };
})();
