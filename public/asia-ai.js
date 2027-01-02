/* [V33.943] ★AI 일본 · AI 중국 계좌★ — LUX-POSITION 의 '일본' · '중국' 탭.
   · 서버(cron 5분 · 각 거래소 정규장만)가 R2 에 쓴 요약(data.lux-inv.com/pub/f/ai_jp.js · ai_cn.js · CDN 60초)만 읽는다 — 워커·D1 요청 0.
   · 탭이 보일 때만 60초마다 다시 받는다. 보유 종목 현재가는 etc-live(10초 시세)가 있으면 그것으로 덧칠한다. */
(function () {
  "use strict";
  var D = document, G = { jp: { flag: "🇯🇵", name: "AI 일본", city: "도쿄", hours: "09:00~11:30 · 12:30~15:30", sym: "¥" }, cn: { flag: "🇨🇳", name: "AI 중국", city: "상하이", hours: "09:30~11:30 · 13:00~15:00", sym: "CN¥" } };
  var DATA = {}, AT = {}, timer = 0, cur = null;
  function el(id) { return D.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(g, v) { if (!(isFinite(v))) return "—"; return g === "jp" ? "¥" + Math.round(v).toLocaleString("ko-KR") : "CN¥" + Number(v).toLocaleString("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function px(g, v) { return !(v > 0) ? "—" : g === "jp" ? "¥" + Math.round(v).toLocaleString("ko-KR") : "CN¥" + Number(v).toFixed(2); }
  function pct(v) { if (v == null || !isFinite(v)) return "—"; return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%"; }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "dn" : ""; }
  function when(t) { if (!t) return ""; var d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function nameOf(s, nm) { var E = window.luxEtc, q = E && E.get ? E.get(s) : null; return (q && q.name) || nm || String(s).replace(/\.(T|SS)$/, ""); }
  function css() {
    if (el("asiaAiCss")) return; var st = D.createElement("style"); st.id = "asiaAiCss";
    st.textContent = ".pz-asia{display:none;margin:10px 14px 16px}#page-positions:is([data-pz=jp],[data-pz=cn]) .pz-asia{display:block}" +
      ".az-card{border:1px solid var(--bd,rgba(127,127,127,.22));border-radius:16px;padding:14px 16px;margin:0 0 12px;background:rgba(127,127,127,.05)}" +
      ".az-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.az-h b{font-size:16px}.az-h .st{margin-left:auto;font-size:12px;padding:3px 8px;border-radius:99px;background:rgba(127,127,127,.12)}.az-h .st.on{background:rgba(34,160,90,.16);color:#22A05A}" +
      ".az-big{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;margin:8px 0 2px}.az-sub{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--t2,#98A2B3)}.az-sub b{color:var(--t1,inherit);font-variant-numeric:tabular-nums}" +
      ".az .up{color:#D42F2F}.az .dn{color:#2160D8}.az-spark{display:block;width:100%;height:64px;margin:10px 0 0}" +
      ".az-uqr{display:grid;grid-template-columns:minmax(0,1.4fr) repeat(3,minmax(0,.8fr)) minmax(0,1.1fr);gap:6px;padding:6px 0;font-size:12.5px;border-bottom:1px solid var(--bd2,rgba(127,140,160,.15));align-items:center}.az-uqr.hd{font-size:11.5px;color:var(--t3,#8a94a6)}.az-uqr.me{font-weight:700}.az-uqr span:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}.az-uqr .on{color:#16a34a;font-weight:700}" +
      ".az .az-tg{margin:0;display:flex;justify-content:space-between;align-items:center;width:100%;background:none;border:0;padding:0;cursor:pointer;font-family:inherit;text-align:left}.az .az-tg:not(:only-child){margin-bottom:8px}.az-tg span{font-weight:500}.az-sec{font-size:12px;font-weight:600;color:var(--t2,#98A2B3);margin:0 0 8px;letter-spacing:.02em}" +
      ".az-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;align-items:center;padding:9px 0;border-top:1px solid var(--bd,rgba(127,127,127,.15));font-size:13px;font-variant-numeric:tabular-nums;cursor:pointer;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;width:100%;text-align:left;font-family:inherit}" +
      ".az-row:first-of-type{border-top:0}.az-row .n{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.az-row .n small{display:block;color:var(--t2,#98A2B3);font-size:11px}.az-row .r{text-align:right}" +
      ".az-tr{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 10px;padding:8px 0;border-top:1px solid var(--bd,rgba(127,127,127,.15));font-size:12.5px}.az-tr:first-of-type{border-top:0}.az-tr .sd{font-weight:700}.az-tr .sd.B{color:#D42F2F}.az-tr .sd.S{color:#2160D8}.az-tr .w{grid-column:2/-1;color:var(--t2,#98A2B3);font-size:11.5px}" +
      ".az-alloc{height:10px;border-radius:99px;background:rgba(127,127,127,.18);overflow:hidden;margin-top:10px}.az-alloc i{display:block;height:100%;background:linear-gradient(90deg,#2563EB,#7C3AED);border-radius:99px}" +
      ".az-chips{display:flex;gap:6px;flex-wrap:wrap}.az-chips span{font-size:12px;padding:4px 9px;border-radius:99px;background:rgba(127,127,127,.1)}.az-empty{font-size:13px;color:var(--t2,#98A2B3);padding:6px 0}" +
      ".az details{font-size:12.5px;color:var(--t2,#98A2B3);line-height:1.6}.az summary{cursor:pointer;font-weight:600;color:var(--t1,inherit)}";
    D.head.appendChild(st);
  }
  /* 미국·한국 LUX-POSITION 의 pzViz(index.html)와 같은 마크업·같은 클래스(.pz-viz .pz-don .pz-cur · lux-glass2.css) — 원 그래프(현금+종목 비중) + 총자산 곡선 */
  var PZ_COL = ["#7FA6FF", "#E2C766", "#FF8C7A", "#B9A6FF", "#5FC8E8", "#9BD67A", "#F0A0C8", "#9DB4E8"];
  function viz(g, j, pos, eq) {
    var tot = Math.max(1e-9, eq), parts = pos.map(function (p) { return { n: p.nm, v: p.q * p.c, r: p.pct }; }).sort(function (a, b) { return b.v - a.v; });
    var top = parts.slice(0, 7).map(function (x, i) { x.col = PZ_COL[i % PZ_COL.length]; return x; });
    var rest = parts.slice(7).reduce(function (t, x) { return t + x.v; }, 0);
    if (rest > 0) top.push({ n: "기타 " + (parts.length - 7) + "종목", v: rest, col: "var(--pz-rest)" });
    top.push({ n: "현금", v: Math.max(0, j.cash), col: "var(--pz-cash)" });
    var R = 54, C = 2 * Math.PI * R, off = 0, ring = top.map(function (x) { var len = x.v / tot * C, d = Math.max(0, len - 1.5); var seg = '<circle r="' + R + '" cx="70" cy="70" fill="none" stroke="' + x.col + '" stroke-width="16" stroke-dasharray="' + d.toFixed(2) + " " + (C - d).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 70 70)"/>'; off += len; return seg; }).join("");
    var leg = top.map(function (x) { return '<li><i style="background:' + x.col + '"></i><span>' + esc(x.n) + "</span>" + (x.r != null ? '<em class="' + (x.r >= 0 ? "pos" : "neg") + '">' + (x.r >= 0 ? "+" : "") + x.r.toFixed(1) + "%</em>" : "<em></em>") + "<b>" + (x.v / tot * 100).toFixed(1) + "%</b></li>"; }).join("");
    var stockPct = Math.max(0, Math.min(100, (eq - j.cash) / tot * 100));
    var hh = j.eqh || [], pts = hh.map(function (x) { return [Date.parse(x[0] + "T00:00:00Z"), +x[1]]; }).filter(function (p) { return isFinite(p[0]) && p[1] > 0; });
    var today = new Date().toISOString().slice(0, 10);
    if (!hh.length || hh[hh.length - 1][0] !== today) pts.push([Date.now(), eq]); else pts[pts.length - 1] = [Date.now(), eq];
    var base = j.start > 0 ? j.start : (pts[0] ? pts[0][1] : eq), curve, cap;
    if (pts.length < 2) { curve = '<div class="pz-empty">날짜별 기록을 모으는 중 — 장 마감 뒤 하루 한 번 쌓입니다</div>'; cap = ""; }
    else {
      var W = 360, H = 130, x0 = pts[0][0], x1 = pts[pts.length - 1][0], ys = pts.map(function (p) { return p[1]; }).concat([base]), mn = Math.min.apply(null, ys), mx = Math.max.apply(null, ys), rg = (mx - mn) || 1;
      var X = function (t) { return ((t - x0) / Math.max(1, x1 - x0) * (W - 8) + 4).toFixed(1); }, Y = function (y) { return (H - 10 - (y - mn) / rg * (H - 22)).toFixed(1); };
      var line = pts.map(function (p) { return X(p[0]) + "," + Y(p[1]); }).join(" "), col = eq >= base ? "var(--m2-up,#F04452)" : "var(--m2-dn,#3182F6)";
      var peak = -Infinity, mdd = 0; pts.forEach(function (p) { peak = Math.max(peak, p[1]); mdd = Math.min(mdd, (p[1] / peak - 1) * 100); });
      curve = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-label="총자산 곡선"><defs><linearGradient id="pzg' + g + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".32"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient></defs>' +
        '<line x1="0" x2="' + W + '" y1="' + Y(base) + '" y2="' + Y(base) + '" stroke="var(--pz-base)" stroke-dasharray="3 4"/>' +
        '<polygon points="' + X(x0) + "," + H + " " + line + " " + X(x1) + "," + H + '" fill="url(#pzg' + g + ')"/><polyline points="' + line + '" fill="none" stroke="' + col + '" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>' +
        '<circle cx="' + X(x1) + '" cy="' + Y(pts[pts.length - 1][1]) + '" r="3.5" fill="' + col + '"/></svg>';
      cap = "<span>" + esc(hh.length ? hh[0][0] : "") + " 부터 · " + pts.length + "일</span><span>최대 낙폭 " + mdd.toFixed(1) + "%</span><span>점선 = 시작 자본</span>";
    }
    var chg = (eq / base - 1) * 100;
    return '<div class="pz-viz"><div class="pz-don"><div class="pz-dw"><svg viewBox="0 0 140 140" aria-label="자산 비중"><circle r="' + R + '" cx="70" cy="70" fill="none" stroke="var(--pz-trk)" stroke-width="16"/>' + ring + '</svg><div class="pz-dc"><span>주식</span><b>' + stockPct.toFixed(0) + "%</b><small>" + parts.length + '종목</small></div></div><ul class="pz-leg">' + leg + "</ul></div>" +
      '<div class="pz-cur"><div class="pz-ch"><span>총자산 · 수익률 곡선</span><b class="' + (chg >= 0 ? "pos" : "neg") + '">' + (chg >= 0 ? "+" : "") + chg.toFixed(2) + "%</b></div>" + curve + '<div class="pz-cf">' + cap + "</div></div></div>";
  }
  function trOpen() { try { var v = localStorage.getItem("azTrOpen"); if (v != null) return v === "1"; } catch (e) {} return !!window.__azTr; }
  function draw(g) {
    var box = el("pzAsia"); if (!box) return; css();
    var M = G[g], j = DATA[g];
    /* [V33.951] 첫 판단 전(요약 파일 없음)이어도 빈 안내 대신 계좌 그대로 — 시작금 = 현금 100%(사용자 12/8) */
    if (!j) { var st0 = g === "jp" ? 10000000 : 1000000; j = { g: g, start: st0, cash: st0, eq: st0, ret: 0, day: 0, pos: [], hist: [], eqh: [], last: null, open: false, _pubAt: 0, rule: null, fresh: true }; }
    var E = window.luxEtc, eq = j.cash, pos = (j.pos || []).map(function (p) { var q = E && E.get ? E.get(p.s) : null, c = q && q.price > 0 ? q.price : p.c; eq += p.q * c; return { s: p.s, nm: nameOf(p.s, p.nm), q: p.q, px: p.px, c: c, pct: (c / p.px - 1) * 100, t: p.t }; });
    var ret = (eq / j.start - 1) * 100, L = j.last || {}, CP = !!L.comp;   // [V33.998] 종합 판단 실전(중국) — 옛 규칙(최대 5종목·−3%/+6%) 설명 대신
    if (j.open && j._pubAt && Date.now() - j._pubAt > 12 * 60000) j = Object.assign({}, j, { open: false, idle: true });   // [V33.954] 점심 휴장 등으로 판단이 멈췄는데 마지막 기록의 '장중' 이 남던 것
    var h = '<div class="az"><div class="az-card"><div class="az-h"><span aria-hidden="true">' + M.flag + '</span><b>' + M.name + ' 계좌</b><span class="st' + (j.open ? " on" : "") + '">' + (j.open ? "장중 · 5분마다 판단" : j.idle ? "휴장·대기(점심 등)" : "장 마감") + '</span></div>' +
      '<div class="az-big">' + money(g, eq) + '</div><div class="az-sub"><span>누적 <b class="' + cls(ret) + '">' + pct(ret) + '</b></span><span>오늘 <b class="' + cls(j.day) + '">' + pct(j.day) + '</b></span><span>현금 <b>' + money(g, j.cash) + '</b></span><span>보유 <b>' + pos.length + ' / ' + (CP ? 12 : (j.rule && j.rule.maxPos) || 5) + '</b></span><span>시작 <b>' + money(g, j.start) + "</b></span></div>" +
      viz(g, j, pos, eq) + '<div class="az-sub" style="margin-top:6px;font-size:11.5px"><span>' + (j.fresh ? "아직 매매 전 — " + M.city + " 정규장(" + M.hours + ")에 5분마다 판단" : "갱신 " + when(j._pubAt)) + "</span><span>가상 자금 · 실제 주문 아님</span></div></div>";
    h += '<div class="az-card"><div class="az-sec">보유 종목</div>' + (pos.length ? pos.map(function (p) {
      return '<button type="button" class="az-row" data-azs="' + esc(p.s) + '"><span class="n">' + esc(p.nm) + "<small>" + esc(p.s.replace(/\.(T|SS)$/, "")) + " · " + p.q.toLocaleString("ko-KR") + "주 · 평단 " + px(g, p.px) + '</small></span><span class="r">' + px(g, p.c) + '</span><span class="r ' + cls(p.pct) + '">' + pct(p.pct) + "</span></button>";
    }).join("") : '<div class="az-empty">지금은 보유 종목이 없습니다.</div>') + "</div>";
    var chips = [];
    if (typeof L.idxDay === "number") chips.push((g === "jp" ? "닛케이" : "상해종합") + " 오늘 " + pct(L.idxDay));
    if (L.idxM15 != null) chips.push("지수 15분 " + pct(L.idxM15));
    if (L.frozen) chips.push("지수 멈춤 — 휴장·정지로 보고 쉼");
    if (L.hold) chips.push("새 채점 대기 — 보유 유지 · 매수 쉼");   // [V33.1047]
    if (L.brake) chips.push("오늘 −2% 넘게 잃어 새 매수 중단");
    if (j.open && L.inWin === false) chips.push("매수 시간 밖(장 시작 30분·점심 전후·마감 45분 전)");
    if (L.skip) chips.push("호가 때문에 거름: " + nameOf(L.skip.s) + " (매수잔량 " + Math.round((L.skip.imb || 0) * 100) + "%)");
    h += '<div class="az-card"><div class="az-sec">지금 AI 가 보는 것</div><div class="az-chips">' + (chips.length ? chips.map(function (c) { return "<span>" + esc(c) + "</span>"; }).join("") : "<span>대기 중</span>") + "</div>" +
      ((L.cand && L.cand.length) ? '<div style="margin-top:10px">' + L.cand.map(function (c) { return '<button type="button" class="az-row" data-azs="' + esc(c.s) + '"><span class="n">' + esc(nameOf(c.s)) + '<small>후보 · 점수 ' + c.sc + '</small></span><span class="r">15분 ' + pct(c.m15) + '</span><span class="r ' + cls(c.d) + '">' + pct(c.d) + "</span></button>"; }).join("") + "</div>" : "") + "</div>";
    h += uqCard(g);
    var hist = j.hist || [];
    var to = trOpen();
    h += '<div class="az-card"><button type="button" class="az-sec az-tg" data-aztg="1" aria-expanded="' + to + '">최근 매매' + (hist.length ? " · " + Math.min(15, hist.length) + "건" : "") + '<span aria-hidden="true">' + (to ? "접기 ▲" : "펼치기 ▼") + "</span></button>" + (!to ? "" : hist.length ? hist.slice(0, 15).map(function (t) {
      return '<div class="az-tr"><span class="sd ' + t.side + '">' + (t.side === "B" ? "매수" : t.side === "=" ? "분할" : "매도") + '</span><span>' + esc(nameOf(t.s, t.nm)) + " · " + Number(t.q).toLocaleString("ko-KR") + "주 · " + px(g, t.px) + '</span><span class="' + (t.pnl != null ? cls(t.pnl) : "") + '">' + (t.pnl != null ? pct(t.pnl) : when(t.t)) + '</span><span class="w">' + esc(t.why || "") + (t.pnl != null ? " · " + when(t.t) : "") + "</span></div>";
    }).join("") : '<div class="az-empty">아직 매매 기록이 없습니다.</div>') + "</div>";
    var R = j.rule || {};
    h += '<div class="az-card"><details><summary>이 AI 가 사고파는 규칙</summary>' + (CP ?
      "종합 판단 AI 가 매일 장 마감 뒤 순위를 매기고, 약 일주일마다 상위 12종목으로 바꿉니다. 순위가 크게 밀린 종목은 팔고 빈자리를 채우며, 남은 종목도 목표 비중으로 맞춥니다. 100주 단위로 사고, 산 날엔 팔 수 없습니다(T+1). " +
      "매수 직전 5단계 호가가 얇으면 거릅니다. 평단보다 15% 떨어지면 팝니다. 가상 자금이며 실제 주문이 아닙니다." :
      "지수 흐름이 나쁘지 않을 때(오늘 " + (R.idxDayMin != null ? R.idxDayMin : -0.8) + "% 이상 · 15분 " + (R.idxM15Min != null ? R.idxM15Min : -0.3) + "% 이상), 시가총액 상위 절반 중 오늘 +" + (R.dayMin || 1) + "~+5% · 15분 +" + (R.m15Min || 0.3) + "~+" + (R.m15Max || 2.5) + "% 오르고 5분 흐름도 오르는 종목을 점수순으로 한 번에 1종목, 100주 단위로 삽니다. " +
      "최대 " + (R.maxPos || 5) + "종목 · 종목당 총자산의 " + Math.round((R.posFrac || 0.18) * 100) + "%. " + (g === "cn" ? "매수 직전 5단계 호가를 보고 매수 잔량이 40% 미만이거나 호가 간격이 0.25% 넘으면 거르고, 최우선 매도호가로 삽니다. 산 날엔 팔 수 없습니다(T+1). " : "") +
      "손절 −3% · 익절 +6% · +3% 뒤 고점 대비 −2% · 7일 보유면 팝니다. 하루 −2% 넘게 잃으면 그날은 새로 사지 않습니다. 미국·한국 AI 와는 따로 움직이는 가상 계좌입니다. 통합 모델(UNIFIED-Q)이 표본 밖 관문을 넘은 시장(지금은 중국)에서는 그 모델 하위 절반 종목을 사지 않습니다.") + "</details></div></div>";
    box.innerHTML = h;
    if (!box.__w) { box.__w = 1; box.addEventListener("click", function (e) { var tg = e.target.closest("[data-aztg]"); if (tg) { try { localStorage.setItem("azTrOpen", trOpen() ? "0" : "1"); } catch (x) { window.__azTr = !trOpen(); } if (cur) draw(cur); return; } var b = e.target.closest("[data-azs]"); if (b && window.openStockDetail) window.openStockDetail(b.getAttribute("data-azs"), "etc"); }); }
  }
  /* [V33.962] ★UNIFIED-Q 통합 모델★(미·한·일·중 주식 + 채권·원자재 · GitHub Actions 학습) — 관문 ①②를 넘은 시장만 매수에 쓰고 나머지는 기록(섀도우).
     원천: data.lux-inv.com/pub/f/uq.js(CDN 10분 · 워커 요청 0) · 10분에 한 번만 받는다 */
  var UQ = null, UQAT = 0, UQN = { us: "🇺🇸 미국", kr: "🇰🇷 한국", jp: "🇯🇵 일본", cn: "🇨🇳 중국", alt: "채권·원자재" };
  function uqPull() {
    if (Date.now() - UQAT < 600000) return; UQAT = Date.now();
    fetch("https://data.lux-inv.com/pub/f/uq.js", { mode: "cors", credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.markets) { UQ = j; if (cur) draw(cur); } })["catch"](function () {});
  }
  function uqCard(g) {
    if (!UQ || !UQ.markets) return "";
    var me = UQ.markets[g], rows = ["us", "kr", "jp", "cn", "alt"].filter(function (k) { return UQ.markets[k]; }).map(function (k) {
      var m = UQ.markets[k], G = m.gates || { h5: m.gate || {} }, HN = { h5: "5일", h20: "20일", h60: "60일" }, sp = Object.keys(HN).filter(function (h) { return G[h] && G[h].speak; });
      sp.sort(function (a, b) { return (+(G[b].lb) || 0) - (+(G[a].lb) || 0); });   // [V33.972] 통과 머리 중 하한 최고 = 실전에 쓰는 머리
      var best = G[sp[0] || "h5"] || {}, gt = best;
      return '<div class="az-uqr' + (k === g ? " me" : "") + '"><span>' + UQN[k] + '</span><span>' + (gt.hit != null ? (gt.hit * 100).toFixed(1) + "%" : "—") + '</span><span>' + (gt.lb != null ? (gt.lb * 100).toFixed(1) + "%" : "—") + '</span><span>' + (gt.yrs ? gt.yrsPos + "/" + gt.yrs : "—") + '</span><span class="' + (sp.length ? "on" : "") + '">' + (sp.length ? "실전 · " + HN[sp[0]] + " 사용" : "기록만") + "</span></div>";
    }).join("");
    var top = me && me.top && me.top.length ? '<div class="az-chips" style="margin-top:8px">' + me.top.slice(0, 6).map(function (t) { return "<span>" + esc(nameOf(t[0])) + (t[1] != null ? " · 상위 " + Math.max(1, Math.round((1 - t[1]) * 100)) + "%" : "") + "</span>"; }).join("") + "</div>" : "";
    return '<div class="az-card"><div class="az-sec">통합 모델 · UNIFIED-Q</div>' +
      '<div class="az-sub" style="font-size:12px;margin-bottom:8px"><span>미국·한국·일본·중국 주식과 채권·원자재를 한 번에 배운 순위 모델 · 국면(금리·달러·유가·금·변동성)까지 봅니다</span></div>' +
      '<div class="az-uqr hd"><span>시장</span><span>승률</span><span>하한</span><span>연도</span><span>상태(머리)</span></div>' + rows +
      (me ? '<div class="az-sub" style="margin-top:8px;font-size:12px"><span>' + (me.gates ? Object.keys(me.gates).some(function (h) { return me.gates[h].speak; }) : (me.gate && me.gate.speak)) ? "이 시장은 관문을 넘은 머리(단기·장기)의 순위로 하위 절반 종목을 사지 않고 상위 10% 를 먼저 봅니다" : (DATA[g] && DATA[g].last && DATA[g].last.comp) ? "이 모델은 여기서 매수를 직접 정하지 않고, 종합 판단 AI의 재료로 들어갑니다" : "이 시장은 아직 기록만 합니다(표본 밖 관문 미달) — 매수는 종전 규칙" + ' · 기준일 ' + esc(me.day || "") + "</span></div>" + top : "") + "</div>";
  }
  function pull(g) {
    uqPull();
    if (D.hidden) return;
    fetch("https://data.lux-inv.com/pub/f/ai_" + g + ".js", { mode: "cors", credentials: "omit", cache: "no-cache" }).then(function (r) { if (r.status === 404) { AT[g] = -1; return null; } return r.ok ? r.json() : null; }).then(function (j) { if (j && j.g === g) { DATA[g] = j; AT[g] = Date.now(); } if (cur === g) draw(g); })["catch"](function () { if (cur === g) draw(g); });
  }
  function sync() {
    var pg = el("page-positions"), v = pg && pg.classList.contains("active") ? pg.getAttribute("data-pz") : null, g = v === "jp" || v === "cn" ? v : null;
    if (g === cur) return;
    if (cur && window.luxEtc) window.luxEtc.want(false, "asiaai");
    cur = g; clearInterval(timer); timer = 0;
    if (!g) return;
    if (window.luxEtc) window.luxEtc.want(true, "asiaai", g);
    draw(g); pull(g); timer = setInterval(function () { pull(g); }, 60000);
  }
  function boot() {
    var pg = el("page-positions"); if (!pg || !window.MutationObserver) return;
    new MutationObserver(sync).observe(pg, { attributes: true, attributeFilter: ["class", "data-pz"] }); sync();
    window.addEventListener("lux:etc", function () { if (cur && DATA[cur]) draw(cur); });
    D.addEventListener("visibilitychange", function () { if (!D.hidden && cur) pull(cur); });
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
})();
