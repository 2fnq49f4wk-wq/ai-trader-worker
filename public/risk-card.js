/* [V33.921] 리스크 엔진(알라딘식) 카드 — 두뇌 페이지 01 작동 화면. 사용자 12/5 "블랙록 알라딘처럼 우리 AI 에 통합".
   데이터: GET /api/risk (크론 30분마다 1행 · 읽기 전용). 시장별: 투자 비중 · 종목/섹터 집중 · 베타 · 연 변동성 · 1일 VaR/CVaR 95% · 충격 시나리오 · 한도 경고.
   AI 의 신규 매수는 같은 수치로 주문 전에 확인한다(한 종목 > 15% · 한 섹터 > 35% 면 거부). workspace-ui.js 가 #rkObs 가 가까워지면 불러와 mount. */
(function () {
  'use strict';
  var CSS = [
    '#rkObs{--r-panel:#11161e;--r-line:rgba(230,233,238,.10);--r-ink:#e6e9ee;--r-sub:#8b95a5;--r-acc:#39d0ff;--r-good:#3ddc97;--r-bad:#ff5d6c;--r-warn:#f5c451;--r-mono:"JetBrains Mono",ui-monospace,monospace;display:block;margin-top:14px;color:var(--r-ink)}',
    'html[data-theme="light"] #rkObs{--r-panel:#fff;--r-line:#dde2ea;--r-ink:#141a22;--r-sub:#5a6474;--r-acc:#0a6fb3;--r-good:#0d8a5c;--r-bad:#c8323f;--r-warn:#9a6a00}',
    '#rkObs .rk-panel{background:var(--r-panel);border:1px solid var(--r-line);border-radius:12px;overflow:hidden}',
    'html.lg-on #rkObs .rk-panel{background:rgba(17,22,30,.55)}',
    '#rkObs .rk-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid var(--r-line)}',
    '#rkObs .rk-h b{font-family:var(--r-mono);font-size:12px;letter-spacing:1.4px}#rkObs .rk-h small{margin-left:auto;color:var(--r-sub);font-size:11px;font-family:var(--r-mono)}',
    '#rkObs .rk-tabs{display:flex;gap:6px}#rkObs .rk-tabs button{font:inherit;font-size:12px;padding:3px 11px;border-radius:999px;border:1px solid var(--r-line);background:transparent;color:var(--r-sub);cursor:pointer}',
    '#rkObs .rk-tabs button[aria-pressed="true"]{color:var(--r-ink);border-color:var(--r-acc)}',
    '#rkObs .rk-body{padding:12px 14px;display:flex;flex-direction:column;gap:12px}',
    '#rkObs .rk-kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}@media(max-width:700px){#rkObs .rk-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '#rkObs .rk-kpi div{border:1px solid var(--r-line);border-radius:10px;padding:9px 11px}#rkObs .rk-kpi dt{font-size:11px;color:var(--r-sub)}#rkObs .rk-kpi dd{margin:3px 0 0;font-family:var(--r-mono);font-size:19px;font-weight:600}',
    '#rkObs .rk-kpi dd small{display:block;font-size:10.5px;color:var(--r-sub);font-weight:400}',
    '#rkObs .rk-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:700px){#rkObs .rk-two{grid-template-columns:1fr}}',
    '#rkObs h4{margin:0 0 6px;font-size:12px;color:var(--r-sub);font-weight:600}',
    '#rkObs .rk-row{display:flex;align-items:center;gap:8px;font-size:12.5px;padding:3px 0}#rkObs .rk-row span{min-width:0;flex:0 0 96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#rkObs .rk-row i{flex:1;height:6px;border-radius:3px;background:var(--r-line);position:relative;overflow:hidden}#rkObs .rk-row i b{position:absolute;left:0;top:0;bottom:0;background:var(--r-acc);border-radius:3px}',
    '#rkObs .rk-row i b.over{background:var(--r-bad)}#rkObs .rk-row em{font-style:normal;font-family:var(--r-mono);font-size:11.5px;min-width:46px;text-align:right}',
    '#rkObs .rk-scen{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}@media(max-width:700px){#rkObs .rk-scen{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '#rkObs .rk-scen div{border:1px solid var(--r-line);border-radius:10px;padding:8px 10px;font-size:11.5px;color:var(--r-sub)}#rkObs .rk-scen b{display:block;font-family:var(--r-mono);font-size:16px;color:var(--r-bad)}',
    '#rkObs .rk-flag{border:1px solid var(--r-line);border-left:3px solid var(--r-warn);border-radius:10px;padding:8px 12px;font-size:12px}#rkObs .rk-flag.ok{border-left-color:var(--r-good);color:var(--r-sub)}',
    '#rkObs .rk-note{font-size:11px;color:var(--r-sub);line-height:1.6}'
  ].join('');
  var el = null, D = null, mk = 'us', at = 0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nm(sym) { var a = window.__lastQuotesArr || []; for (var i = 0; i < a.length; i++) if (a[i].symbol === sym && a[i].name && a[i].name !== sym) return a[i].name; return sym; }
  function num(v, d) { return v == null || !isFinite(v) ? '—' : Number(v).toFixed(d == null ? 1 : d); }
  var SEC = { TECH: '기술', FINANCE: '금융', HEALTH: '헬스케어', CONSUMER: '소비재', INDUSTRIAL: '산업재', RESOURCES: '에너지·원자재', OTHER: '기타', INDEX: '지수 ETF', HEDGE: '헤지(인버스)' };
  function bars(list, lim, label) {
    return (list || []).slice(0, 6).map(function (x) { var w = +x.w || 0; return '<div class="rk-row"><span title="' + esc(label(x)) + '">' + esc(label(x)) + '</span><i><b class="' + (lim && w > lim && !/^(HEDGE|INDEX)$/.test(x.k || x.sec) ? 'over' : '') + '" style="width:' + Math.min(100, w).toFixed(1) + '%"></b></i><em>' + num(w) + '%</em></div>'; }).join('') || '<div class="rk-note">보유 없음</div>';
  }
  function draw() {
    if (!el) return;
    var M = D && D.mk && D.mk[mk], S = M && M.stats, age = D && D.ts ? Math.round((Date.now() - D.ts) / 60000) : null;
    var h = '<div class="rk-panel"><div class="rk-h"><b>리스크 엔진</b><span class="rk-note">알라딘식 · 전 포트폴리오 위험</span>' +
      '<span class="rk-tabs">' + ['us', 'kr'].map(function (m) { return '<button type="button" data-rkm="' + m + '" aria-pressed="' + (m === mk) + '">' + (m === 'us' ? '🇺🇸 미국' : '🇰🇷 한국') + '</button>'; }).join('') + '</span>' +
      '<small>' + (age == null ? '' : age + '분 전 계산') + '</small></div><div class="rk-body">';
    /* [V33.923] 전체(미국+한국 · 원화) 한 줄 */
    var T = D && D.total;
    if (T) h += '<div class="rk-flag ok" style="border-left-color:var(--r-acc)">전체 자산 ₩' + Math.round(T.eqKrw / 1e6).toLocaleString() + '백만(미국 ' + num(T.usShare) + '% · 환율 ' + Math.round(T.usdkrw).toLocaleString() + ') · 투자 ' + num(T.invested) + '% · 전체 1일 VaR 95% −' + num(T.var95, 2) + '%(₩' + Math.round(T.var95Krw / 1e4).toLocaleString() + '만 · 두 시장 상관 0 근사)</div>';
    if (!M || !(M.eq > 0)) { el.innerHTML = h + '<div class="rk-note">' + (D ? '이 시장 보유·자산 자료가 아직 없습니다.' : '불러오는 중…') + '</div></div></div>'; return; }
    h += '<dl class="rk-kpi">' +
      '<div><dt>투자 비중</dt><dd>' + num(M.invested) + '%<small>나머지 현금 · ' + M.n + '종목</small></dd></div>' +
      '<div><dt>지수 대비 베타</dt><dd>' + num(S && S.beta, 2) + '<small>추적오차 ' + num(M.te, 2) + '%/년</small></dd></div>' +
      '<div><dt>연 변동성</dt><dd>' + num(S && S.volAnn) + '%<small>최근 ' + (S ? S.n : '—') + '거래일 · 지금 비중</small></dd></div>' +
      '<div><dt>1일 VaR 95%</dt><dd class="dn">−' + num(S && S.var95, 2) + '%<small>나쁜 날 평균(CVaR) −' + num(S && S.cvar95, 2) + '%</small></dd></div></dl>';
    h += '<div class="rk-two"><div><h4>종목 집중 (한도 ' + M.limits.maxName + '%)</h4>' + bars(M.top, M.limits.maxName, function (x) { return nm(x.s); }) + '</div>' +
      '<div><h4>섹터 집중 (한도 ' + M.limits.maxSector + '%)</h4>' + bars(M.sectors, M.limits.maxSector, function (x) { return SEC[x.k] || x.k; }) + '</div></div>';
    /* [V33.923] 위험 기여 · 분산 · 사건 */
    if (M.contrib && M.contrib.length) h += '<div class="rk-two"><div><h4>위험 기여 — 어느 종목이 변동을 만드나(합 100%)</h4>' + M.contrib.slice(0, 6).map(function (c) { var w = Math.abs(c.c); return '<div class="rk-row"><span>' + esc(nm(c.s)) + '</span><i><b class="' + (c.c < 0 ? '' : (w > 40 ? 'over' : '')) + '" style="width:' + Math.min(100, w).toFixed(1) + '%;' + (c.c < 0 ? 'background:var(--r-good)' : '') + '"></b></i><em>' + (c.c > 0 ? '' : '') + num(c.c) + '%</em></div>'; }).join('') + '<div class="rk-note">음수 = 위험을 줄이는 쪽(헤지)</div></div>' +
      '<div><h4>분산</h4><div class="rk-note" style="font-size:12.5px;line-height:1.9">보유 종목 평균 상관 <b>' + num(M.avgCorr, 2) + '</b><br>실질 분산 개수 <b>' + num(M.effN) + '</b>개(비중 기준) → 상관 반영 <b>' + num(M.effNCorr) + '</b>개<br><span>1에 가까울수록 한 방향 베팅 · 클수록 고르게 나뉨</span></div></div></div>';
    if (M.events && M.events.length) h += '<div class="rk-flag">📅 7일 안 사건(보유 연결): ' + M.events.map(function (e) { return esc(nm(e.s)) + ' ' + esc(e.kind) + ' ' + new Date(e.ts).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) + '(비중 ' + num(e.w, 2) + '%)'; }).join(' · ') + '</div>';
    if (M.scen && M.scen.length) h += '<div><h4>충격 시나리오 — 총자산 영향</h4><div class="rk-scen">' + M.scen.map(function (s) { return '<div>' + esc(s.nm) + '<b style="color:var(' + (s.pct >= 0 ? '--r-good' : '--r-bad') + ')">' + (s.pct > 0 ? '+' : '') + num(s.pct, 2) + '%</b></div>'; }).join('') + '</div></div>';
    h += M.flags && M.flags.length ? '<div class="rk-flag">⚠ 한도 넘음: ' + M.flags.map(function (f) { return esc(f.replace(/^(섹터 집중) (\w+)/, function (a, b, k) { return b + ' ' + (SEC[k] || k); })); }).join(' · ') + ' — 이 방향 신규 매수는 AI 가 주문 전에 거부합니다.</div>'
      : '<div class="rk-flag ok">한도 안 — AI 신규 매수는 매번 이 수치로 주문 전에 확인합니다(한 종목 ' + M.limits.maxName + '% · 한 섹터 ' + M.limits.maxSector + '% 넘으면 거부).</div>';
    if (M.why) h += '<div class="rk-flag">계산 못 함: ' + esc(M.why) + '</div>';
    if (M.missing && M.missing.length) h += '<div class="rk-note">일봉 없는 보유 ' + M.missing.length + '개(' + M.missing.slice(0, 5).map(function (x) { return esc(nm(x)); }).join(', ') + ')는 지수로 대신 계산했습니다.</div>';
    var B = (D && D.breach || []).filter(function (b) { return b.mk === mk; });
    if (B.length) h += '<div><h4>위반 이력 (최근)</h4>' + B.slice(-5).reverse().map(function (b) { return '<div class="rk-row" style="font-size:12px"><span style="flex:0 0 74px">' + esc(b.kind) + '</span><em style="text-align:left;flex:1;font-family:inherit">' + esc(b.msg) + '</em><em>' + new Date(b.to).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</em></div>'; }).join('') + '</div>';
    h += '<div class="rk-note">과거 일봉을 지금 비중으로 다시 계산한 값입니다(미래 보장 아님). 지수 충격은 베타로 추정 · 헤지(인버스)와 지수 ETF는 집중 한도에서 뺍니다.</div>';
    el.innerHTML = h + '</div></div>';
  }
  function load() {
    if (Date.now() - at < 60000) return; at = Date.now();
    fetch('/api/risk').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.empty && !D) { fetch('/api/risk?run=1').then(function (r) { return r.json(); }).then(function (k) { D = k && !k.empty ? k : null; draw(); }).catch(function () {}); return; } D = j && !j.empty ? j : D; draw(); }).catch(function () { draw(); });
  }
  window.RiskCard = { mount: function (host) {
    el = host; if (!document.getElementById('rkCss')) { var s = document.createElement('style'); s.id = 'rkCss'; s.textContent = CSS; document.head.appendChild(s); }
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-rkm]'); if (b) { mk = b.getAttribute('data-rkm'); draw(); } });
    draw(); load(); setInterval(function () { if (!document.hidden && el.offsetParent) load(); }, 300000);
  } };
})();
