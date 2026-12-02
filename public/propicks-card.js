/* [월간 포트폴리오 · 섀도] 두뇌 페이지 01 작동 화면 카드 — ProPicks 식 월간 바구니(미 20 · 한 15 · 같은 비중)와 섀도 성과.
   데이터: GET /api/propicks (워커 swrJson 사본 · 읽기 전용). 섀도 = 별도 가상 현금으로 기록만 — 실전 AI 주문·장부와 무관.
   workspace-ui.js 가 #ppObs 가 화면에 가까워질 때 이 파일을 불러와 mount 한다. */
(function () {
  'use strict';
  var CSS = [
    '#ppObs{--p-panel:#11161e;--p-line:rgba(230,233,238,.10);--p-ink:#e6e9ee;--p-sub:#8b95a5;--p-dim:#5d6676;--p-acc:#39d0ff;--p-good:#3ddc97;--p-bad:#ff5d6c;--p-warn:#f5c451;--p-mono:"JetBrains Mono","SFMono-Regular",ui-monospace,Menlo,Consolas,monospace;color:var(--p-ink);font-size:13px;margin:12px 0}',
    'html[data-theme="light"] #ppObs{--p-panel:#fff;--p-line:#dde2ea;--p-ink:#141a22;--p-sub:#5a6474;--p-dim:#8a93a1;--p-acc:#0a6fb3;--p-good:#0d8a5c;--p-bad:#c8323f;--p-warn:#9a6a00}',
    '#ppObs .pp-panel{background:var(--p-panel);border:1px solid var(--p-line);border-radius:12px;min-width:0;overflow:hidden}',
    'html.lg-on #ppObs .pp-panel{background:rgba(17,22,30,.55);backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2)}',
    '#ppObs .pp-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid var(--p-line)}',
    '#ppObs .pp-h b{font-family:var(--p-mono);font-size:12px;letter-spacing:1.4px;font-weight:700}',
    '#ppObs .pp-h small{color:var(--p-sub);font-size:11px;margin-left:auto;font-family:var(--p-mono)}',
    '#ppObs .pp-tag{font-family:var(--p-mono);font-size:10.5px;padding:2px 8px;border-radius:999px;border:1px solid currentColor;white-space:nowrap}',
    '#ppObs .pp-tag.warn{color:var(--p-warn)}#ppObs .pp-tag.acc{color:var(--p-acc)}#ppObs .pp-tag.sub{color:var(--p-sub)}',
    '#ppObs .pp-tabs{display:flex;gap:6px}#ppObs .pp-tabs button{font:inherit;font-size:12px;padding:4px 12px;border-radius:999px;border:1px solid var(--p-line);background:transparent;color:var(--p-sub);cursor:pointer}',
    '#ppObs .pp-tabs button[aria-pressed="true"]{color:var(--p-ink);border-color:var(--p-acc)}',
    '#ppObs .pp-body{padding:12px 14px;display:flex;flex-direction:column;gap:12px}',
    '#ppObs .pp-kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}',
    '#ppObs .pp-kpi dd small{display:block;font-size:10.5px;color:var(--p-sub);font-weight:400;margin-top:2px}',
    '#ppObs .pp-cmb{border:1px solid var(--p-line);border-left:3px solid var(--p-good);border-radius:10px;padding:10px 12px;font-size:12px;color:var(--p-sub);line-height:1.6}#ppObs .pp-cmb b{color:var(--p-ink);font-family:var(--p-mono);font-weight:600}#ppObs .pp-cmb .t{color:var(--p-ink);font-weight:600;font-size:12.5px}',
    '#ppObs .pp-bar{height:6px;border-radius:3px;background:var(--p-line);overflow:hidden;margin:6px 0 4px}#ppObs .pp-bar i{display:block;height:100%;background:var(--p-good)}',
    '#ppObs .pp-kpi div{border:1px solid var(--p-line);border-radius:10px;padding:10px 12px;min-width:0}',
    '#ppObs .pp-kpi dt{font-size:11px;color:var(--p-sub)}#ppObs .pp-kpi dd{margin:4px 0 0;font-family:var(--p-mono);font-size:20px;font-weight:600}',
    '#ppObs .up{color:var(--p-good)}#ppObs .dn{color:var(--p-bad)}#ppObs .mut{color:var(--p-sub)}',
    '#ppObs .pp-chart svg{width:100%;height:120px;display:block}#ppObs .pp-leg{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:var(--p-sub)}#ppObs .pp-leg i{display:inline-block;width:10px;height:2px;vertical-align:middle;margin-right:4px}',
    '#ppObs .pp-tbl{width:100%;border-collapse:collapse;font-size:12.5px}#ppObs .pp-tbl th{font-weight:500;color:var(--p-sub);text-align:left;padding:6px 6px;border-bottom:1px solid var(--p-line);font-size:11px}',
    '#ppObs .pp-tbl td{padding:7px 6px;border-bottom:1px solid var(--p-line);vertical-align:top}#ppObs .pp-tbl td.n{font-family:var(--p-mono);text-align:right;white-space:nowrap}',
    '#ppObs .pp-tbl .sym{color:var(--p-dim);font-family:var(--p-mono);font-size:10.5px;margin-left:4px}',
    '#ppObs .pp-why{display:flex;gap:4px;flex-wrap:wrap}#ppObs .pp-why span{font-size:11px;padding:1px 7px;border-radius:6px;border:1px solid var(--p-line);color:var(--p-sub);white-space:nowrap}#ppObs .pp-why span.on{color:var(--p-ink);border-color:var(--p-acc)}',
    '#ppObs .pp-tblw{overflow-x:auto;-webkit-overflow-scrolling:touch}',
    '#ppObs .pp-bt{border:1px dashed var(--p-line);border-radius:10px;padding:10px 12px;font-size:12px;color:var(--p-sub);line-height:1.6}#ppObs .pp-bt b{color:var(--p-ink);font-family:var(--p-mono);font-weight:600}',
    '#ppObs .pp-note{font-size:11.5px;color:var(--p-sub);line-height:1.55}',
    '@media (max-width:640px){#ppObs .pp-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}#ppObs .pp-kpi dd{font-size:16px}#ppObs .pp-hide-m{display:none}}'
  ].join('');
  var st = { mk: 'us', data: null, el: null, timer: null };
  try { var m0 = localStorage.getItem('luxPpMk'); if (m0 === 'kr' || m0 === 'us') st.mk = m0; } catch (e) {}
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(v, d) { if (v == null || !isFinite(v)) return '<span class="mut">—</span>'; var c = v > 0 ? 'up' : v < 0 ? 'dn' : 'mut'; return '<span class="' + c + '">' + (v > 0 ? '+' : '') + Number(v).toFixed(d == null ? 2 : d) + '%</span>'; }
  function why(p) {
    var z = [['zm', '모멘텀(12-1) ' + (p.mom >= 0 ? '+' : '') + Math.round(p.mom * 100) + '%'],
             ['zh', '52주 고점 ' + (p.hi >= 0.995 ? '근처' : '대비 ' + Math.round((p.hi - 1) * 100) + '%')],
             ['zv', '낮은 변동성(월 ' + (p.vol * 100).toFixed(1) + '%)']];
    var best = z.reduce(function (a, b) { return (p[b[0]] || -9) > (p[a[0]] || -9) ? b : a; });
    return '<div class="pp-why">' + z.map(function (x) { return '<span' + (x === best ? ' class="on"' : '') + ' title="z ' + (p[x[0]] != null ? p[x[0]] : '—') + '">' + esc(x[1]) + '</span>'; }).join('') + '</div>';
  }
  function chart(c) {
    if (!c || c.length < 2) return '<div class="pp-note">곡선은 진입 다음 날부터 하루 한 점씩 쌓입니다.</div>';
    var W = 600, H = 120, P = 6, all = [];
    c.forEach(function (r) { [1, 2, 3, 4].forEach(function (k) { if (r[k] != null) all.push(r[k]); }); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); if (hi - lo < 1) { hi += 0.5; lo -= 0.5; }
    var x = function (i) { return P + (W - 2 * P) * i / (c.length - 1); }, y = function (v) { return H - P - (H - 2 * P) * (v - lo) / (hi - lo); };
    var line = function (k, col, dash) {
      var d = '', on = false;
      c.forEach(function (r, i) { if (r[k] == null) { on = false; return; } d += (on ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r[k]).toFixed(1); on = true; });
      return d ? '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (k === 1 ? 2 : 1.4) + '"' + (dash ? ' stroke-dasharray="4 3"' : '') + ' vector-effect="non-scaling-stroke"/>' : '';
    };
    var base = (100 >= lo && 100 <= hi) ? '<line x1="0" x2="' + W + '" y1="' + y(100).toFixed(1) + '" y2="' + y(100).toFixed(1) + '" stroke="var(--p-line)" stroke-width="1"/>' : '';
    return '<div class="pp-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="섀도 · 기준지수 · 실전 AI 누적 곡선">' + base +
      line(2, 'var(--p-sub)', true) + line(3, 'var(--p-warn)', false) + line(4, 'var(--p-good)', false) + line(1, 'var(--p-acc)', false) + '</svg></div>';
  }
  /* [결합 모델] 결합 섀도 곡선을 날짜로 바구니 곡선 5번째 칸에 붙인다(결합이 늦게 시작하면 그 전은 빈칸) */
  function mergeCurve(S, C) {
    var c = (S && S.curve) || [];
    if (!C || !C.curve || !C.curve.length) return c;
    var m = {}; C.curve.forEach(function (r) { m[r[0]] = r[1]; });
    return c.map(function (r) { return [r[0], r[1], r[2], r[3], m[r[0]] != null ? m[r[0]] : null]; });
  }
  function cmbPanel(M) {
    var X = M.cmb; if (!X) return '';
    var e = Math.round((X.e || 0) * 100), T = X.bt || {}, A = T.all || {}, R = T.recent || {}, P = (M.bt && M.bt.all) || {};
    var h = '<div class="pp-cmb"><div class="t">결합 모델 = 위 종목 × 시장 노출 ' + e + '% (나머지 현금)</div>' +
      '<div class="pp-bar" role="img" aria-label="노출 ' + e + '%"><i style="width:' + e + '%"></i></div>' +
      '바구니(공격: 오르는 종목을 고른다)에 지금 실전 AI 의 장점(하락장에 현금)을 규칙으로 붙였습니다. 노출 = 평소 지수 변동성 ÷ 최근 ' + (X.vl || 63) + '일 변동성(최대 100%) × 지수가 ' + (X.sma || 200) + '일선 아래면 ' + Math.round((X.floor || 0.3) * 100) + '%. ' +
      '지금: 최근 변동성 <b>' + (X.rv != null ? (X.rv * 100).toFixed(1) : '—') + '%</b> / 평소 <b>' + (X.med != null ? (X.med * 100).toFixed(1) : '—') + '%</b> · 지수 ' + (X.sma || 200) + '일선 <b>' + (X.up ? '위' : '아래') + '</b> · 매달 2일 다시 정합니다.';
    if (A.cagr != null) {
      h += '<br>가상 백테스트(같은 기간·비용): 결합 연 <b>' + A.cagr + '%</b> · 최대낙폭 <b>' + A.mdd + '%</b> · 샤프 <b>' + T.sh + '</b> — 바구니 단독 연 ' + P.cagr + '% · 최대낙폭 ' + P.mdd + '% · 샤프 ' + T.shPP + ' · ' + esc(M.benchNm) + ' 샤프 ' + T.shB + ' · 평균 노출 ' + Math.round((T.avgE || 0) * 100) + '%';
      if (R.cmb != null) h += '<br>' + esc(String(R.from || '').slice(0, 4)) + '년 7~11월: 결합 ' + pct(R.cmb, 1) + ' · 바구니 ' + pct(R.pp, 1) + ' · ' + esc(M.benchNm) + ' ' + pct(R.bench, 1);
      var ys = (T.years || []).slice(-3);
      if (ys.length) h += '<br>연도별(결합 / 바구니 / 지수): ' + ys.map(function (y) { return y[0] + ' ' + pct(y[1], 0) + ' / ' + pct(y[2], 0) + ' / ' + pct(y[3], 0); }).join(' · ');
      h += '<br>' + (T.sh != null && T.shPP != null && T.sh < T.shPP
        ? '⚠ 이 시장에선 백테스트상 결합이 위험 대비 수익도 바구니보다 낮습니다(낙폭만 조금 줄임) — 비교용으로만 기록합니다.'
        : '대가: 큰 하락을 줄이는 대신 변동성이 큰 상승장에서는 덜 먹습니다(위 연도별 참고).') +
        ' 가상 백테스트 · 생존편향 있음 · 수익을 보장하지 않습니다.';
    }
    return h + '</div>';
  }
  function money(v, mk) { if (v == null) return '—'; return mk === 'kr' ? '₩' + Math.round(v).toLocaleString('ko-KR') : '$' + Math.round(v).toLocaleString('en-US'); }
  function render() {
    var el = st.el; if (!el) return;
    var d = st.data, M = d && d.markets ? d.markets[st.mk] : null;
    var h = '<div class="pp-panel"><div class="pp-h"><b>월간 포트폴리오 · 섀도</b><span class="pp-tag warn">기록만 · 실전 무관</span>' +
      '<div class="pp-tabs" role="group" aria-label="시장"><button type="button" data-pp-mk="us" aria-pressed="' + (st.mk === 'us') + '">미국</button><button type="button" data-pp-mk="kr" aria-pressed="' + (st.mk === 'kr') + '">한국</button></div>' +
      '<small>' + (M ? esc(M.asof) + ' 바구니 · 다음 선정 ' + esc(M.next || '—') : '') + '</small></div><div class="pp-body">';
    if (!d) h += '<div class="pp-note">불러오는 중…</div>';
    else if (!M) h += '<div class="pp-note">아직 이 시장의 첫 바구니가 없습니다. 매달 2일(미국 장 마감 뒤) GitHub Actions 가 선정해 올리고, 다음 거래일 종가에 섀도로 진입합니다.</div>';
    else {
      var S = M.shadow, CS = M.cmb && M.cmb.shadow;
      h += '<dl class="pp-kpi"><div><dt>바구니 섀도' + (S && S.start ? ' · ' + esc(S.start) + '~' : '') + '</dt><dd>' + (S ? pct(S.ret) : '<span class="mut">대기</span>') + '</dd></div>' +
        '<div><dt>결합 섀도' + (CS && CS.start && (!S || CS.start !== S.start) ? ' · ' + esc(CS.start) + '~' : '') + '</dt><dd>' + (CS ? pct(CS.ret) : '<span class="mut">' + (M.cmb ? '대기' : '—') + '</span>') +
          (CS && CS.invested != null ? '<small>투자 ' + CS.invested + '% · 현금 ' + Math.round(100 - CS.invested) + '%</small>' : (M.cmb ? '<small>노출 ' + Math.round((M.cmb.e || 0) * 100) + '%</small>' : '')) + '</dd></div>' +
        '<div><dt>' + esc(M.benchNm || '기준지수') + ' (같은 기간)</dt><dd>' + (S ? pct(S.bench && S.bench.ret) : '—') + '</dd></div>' +
        '<div><dt>실전 AI 계좌 (같은 기간)</dt><dd>' + (S ? pct(S.main && S.main.ret) : '—') + '</dd></div></dl>';
      if (S) h += chart(mergeCurve(S, CS)) + '<div class="pp-leg"><span><i style="background:var(--p-acc)"></i>바구니 섀도</span><span><i style="background:var(--p-good)"></i>결합 섀도</span><span><i style="background:var(--p-sub)"></i>' + esc(M.benchNm) + '</span><span><i style="background:var(--p-warn)"></i>실전 AI</span><span>평가액 ' + money(S.value, st.mk) + ' / 시작 ' + money(S.cash0, st.mk) + ' · 보유 ' + S.n + '</span></div>';
      else if (M.pending) h += '<div class="pp-note">새 바구니를 받았습니다 — 다음 거래일 종가에 가상 현금 ' + (st.mk === 'kr' ? '₩1억' : '$100,000') + '으로 진입합니다(비용 ' + (M.cost * 100).toFixed(2) + '% 편도 반영).</div>';
      h += cmbPanel(M);
      h += '<div class="pp-tblw"><table class="pp-tbl"><thead><tr><th>#</th><th>종목</th><th class="n">비중</th><th>고른 이유</th><th class="n pp-hide-m">진입 후</th></tr></thead><tbody>';
      (M.picks || []).forEach(function (p, i) {
        h += '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(p.nm) + '<span class="sym">' + esc(p.s) + '</span>' + (M.added && M.added.indexOf(p.s) >= 0 && M.kept && M.kept.length ? ' <span class="pp-tag acc">신규</span>' : '') + '</td>' +
          '<td class="n">' + (p.w * 100).toFixed(1) + '%</td><td>' + why(p) + '</td><td class="n pp-hide-m">' + (p.ret != null ? pct(p.ret, 1) : '<span class="mut">—</span>') + '</td></tr>';
      });
      h += '</tbody></table></div>';
      if (M.removed && M.removed.length) h += '<div class="pp-note">이번 달 빠진 종목: ' + M.removed.map(function (r) { return esc(r.nm); }).join(' · ') + ' (순위 ' + (M.band || 2 * M.N) + '위 밖)</div>';
      var B = M.bt || {}, A = B.all || {};
      if (B.ok) {
        h += '<div class="pp-bt">같은 규칙 가상 백테스트 ' + esc(B.from) + '~' + esc(B.to) + ' (월 리밸런스 · 비용 ' + (M.cost * 100).toFixed(2) + '% 편도): 연 <b>' + A.cagr + '%</b> vs ' + esc(M.benchNm) + ' ' + A.bench + '% · 최대낙폭 <b>' + A.mdd + '%</b> · 초과수익 t <b>' + A.t + '</b> (앞 절반 t ' + ((B.h1 || {}).t) + ' / 뒤 절반 t ' + ((B.h2 || {}).t) + ')' +
          (B.last12 ? ' · 최근 12개월 ' + pct(B.last12.cagr, 1) + ' vs ' + pct(B.last12.bench, 1) : '') + '<br>' +
          '※ 가상 백테스트입니다. 지금 상장된 종목만으로 과거를 돌려 <b>생존편향</b>(망한 종목이 빠짐)이 있어 실제보다 좋게 보입니다. t 2 미만은 통계적으로 우연과 구별되지 않습니다. 수익을 보장하지 않습니다.</div>';
      }
      h += '<div class="pp-note">규칙: 점수 = 12-1 모멘텀 + 52주 고점 근접 + 낮은 변동성(각 z점수 합) · ETF 제외 · 거래대금 상위 60% · 상위 ' + M.N + '종목 같은 비중(최대 8%) · 보유 종목은 ' + (M.band || 2 * M.N) + '위 안이면 유지 · 매달 2일 선정. 유니버스 ' + (M.nElig || '—') + '/' + (M.nUni || '—') + '종목.</div>';
    }
    h += '</div></div>';
    el.innerHTML = h;
  }
  function load() {
    fetch('/api/propicks').then(function (r) { return r.json(); }).then(function (j) { st.data = j && j.markets ? j : { markets: {} }; render(); })['catch'](function () { if (!st.data) { st.data = { markets: {} }; render(); } });
  }
  function mount(el) {
    if (!el) return;
    if (!document.getElementById('ppObsCss')) { var s = document.createElement('style'); s.id = 'ppObsCss'; s.textContent = CSS; document.head.appendChild(s); }
    if (st.el !== el) {
      st.el = el;
      el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-pp-mk]'); if (!b) return;
        st.mk = b.getAttribute('data-pp-mk'); try { localStorage.setItem('luxPpMk', st.mk); } catch (e2) {}
        render();
      });
    }
    render(); load();
    if (!st.timer) st.timer = setInterval(function () { if (!document.hidden && st.el && st.el.offsetParent) load(); }, 300000);   // 5분(값은 하루 한 번 바뀐다)
  }
  window.ProPicksCard = { mount: mount };
})();
