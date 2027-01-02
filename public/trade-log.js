/* [V33.1031] 거래 기록 새 화면(사용자 12-29 "거래 기록 보는거 시스템 바꿔라") — 같은 표 두 개(RECENT·ALL, 둘 다 접힘·영어·암호 같은 이유)를 '거래 내역' 하나로.
   · 날짜별로 묶고, 산 이유·판 이유를 쉬운 말로 보여 준다(원문 기록은 누르면 나온다) · 시장·매매·기간·종목 검색을 함께 건다 · 달력의 날짜를 누르면 그날 거래.
   · 자료는 index.html 이 이미 받아 둔 전체 거래(__allTradesCache · 공개 사본 5분)만 쓴다 — 서버 요청·계산 0, 화면이 보일 때만 그린다. */
(function () {
  "use strict";
  var D = document, EN = false; try { EN = localStorage.getItem("lux-lang") === "en"; } catch (e) {}
  function L(k, e) { return EN ? e : k; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var H = null, S = { tab: "list", cat: "all", side: "all", days: 30, q: "", day: null, n: 40 }, rows = [], src = null, open = {}, sig = "", first = true, drawn = false;
  var CATS = [["all", L("전체", "All")], ["us", L("미국주식", "US stocks")], ["kr", L("한국주식", "KR stocks")], ["bonds", L("채권", "Bonds")], ["commodity", L("원자재", "Commodities")]];
  var SIDES = [["all", L("매수·매도", "Buys & sells")], ["buy", L("매수", "Buys")], ["win", L("이익 매도", "Profit sells")], ["loss", L("손실 매도", "Loss sells")]];
  var DAYS = [[7, L("7일", "7 days")], [30, L("1달", "1 month")], [90, L("3달", "3 months")], [0, L("전체 기간", "All time")]];
  var CM = { "GC=F": ["금", "Gold"], "SI=F": ["은", "Silver"], "PL=F": ["백금", "Platinum"], "HG=F": ["구리", "Copper"], "CL=F": ["원유(WTI)", "Crude oil (WTI)"], "BZ=F": ["원유(브렌트)", "Crude oil (Brent)"], "NG=F": ["천연가스", "Natural gas"], "ALI=F": ["알루미늄", "Aluminum"], "ZW=F": ["밀", "Wheat"], "ZC=F": ["옥수수", "Corn"], "ZS=F": ["대두", "Soybeans"], "KC=F": ["커피", "Coffee"], IAU: ["금 ETF", "Gold ETF"], BCI: ["원자재 묶음 ETF", "Broad commodity ETF"], SGOV: ["초단기 미국 국채", "Ultra-short Treasuries"], KVUE: ["켄뷰(상장폐지)", "Kenvue (delisted)"] };
  var SES = { pre: ["프리마켓", "Pre-market"], regular: ["정규장", "Regular hours"], post: ["애프터마켓", "After hours"], closed: ["장외", "Closed"] };
  function catOf(m) { m = String(m || "").toLowerCase(); return m === "cm" ? "commodity" : m.indexOf("bd") === 0 ? "bonds" : m === "kr" ? "kr" : "us"; }
  function curOf(m) { m = String(m || "").toLowerCase(); return m === "kr" || m === "bdkr" ? "₩" : "$"; }
  function num(v, d, m) { return Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: m || 0 }); }
  function price(v, c) { return c + (c === "₩" ? num(v, 0) : num(v, Math.abs(v) < 10 ? 3 : 2, 2)); }
  function money(v, c) { return (v > 0 ? "+" : v < 0 ? "−" : "") + c + num(Math.abs(v), c === "₩" || Math.abs(v) >= 1000 ? 0 : 2, c === "₩" || Math.abs(v) >= 1000 ? 0 : 2); }
  function pct(v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%"; }
  /* 이유 — 엔진 기록(영문 약어)을 쉬운 말로. 위에서부터 먼저 맞는 것. 모르는 것은 지어내지 않고 '기타 규칙'(원문은 펼쳐서 본다) */
  var SELL = [
    [/교체\(순위 밖/, "매매법: AI 순위 교체 (순위가 내려감)", "Strategy: AI rank rotation (rank fell)"], [/비중 맞춤\(줄임\)/, "비중이 커져 일부 줄임", "Trimmed to target weight"], [/비중 맞춤 → (\d+)%/, "목표 비중 $1%에 맞춰 정리", "Sold down to target weight $1%"], [/정원 초과/, "보유 종목 수를 맞추려고 정리", "Too many holdings, trimmed"],
    [/AI_ROTATE/, "더 나은 종목으로 교체", "Rotated into a better pick"], [/AI_EXIT/, "AI가 약세로 판단", "AI turned negative"], [/OMNIQ-DROP/, "AI 순위가 내려감", "AI rank dropped"], [/VISION_EXIT/, "차트 AI 의 매도 신호", "Chart AI sell signal"],
    [/ROLL /, "선물 만기 전 다음 달 물건으로 교체", "Futures contract rolled"], [/MANUAL/, "직접 청산", "Closed manually"], [/EOD-GAP/, "장 마감 전 위험 줄이기", "Cut risk before the close"], [/\(BE\)/, "본전 보호선에 닿음", "Break-even stop hit"],
    [/SCALP-TIME/, "단타 시간이 끝남", "Short-term trade timed out"], [/TIME-STOP (\d+)d/, "$1일 동안 기대만큼 안 움직여 정리", "No progress after $1 days"], [/TREND-EXIT/, "오르던 흐름이 꺾임", "Uptrend broke"], [/MR>MA/, "평균 가격을 회복해 이익 실현", "Back above its average"],
    [/delever/i, "위험이 커져 규모 줄임", "Cut leverage"], [/regime/i, "시장 분위기가 바뀜", "Market regime changed"], [/\bTP\d?\b|\btp\b/, "목표 수익에 닿음", "Profit target hit"], [/STUB/, "너무 작게 남은 자투리 정리", "Cleaned up a tiny leftover"], [/TRAIL/, "오른 뒤 되밀려 이익 지키기", "Trailing stop protected gains"], [/SR-MR/, "반등이 끝나 정리", "Rebound finished"], [/SR-DROP|SR-EXIT/, "매매법의 매도 신호", "Strategy sell signal"], [/TIME|\] time/, "정해 둔 보유 기간이 끝남", "Holding period ended"], [/STOP|\bstop\b|손절/, "손절선에 닿음", "Stop-loss hit"], [/비중|POLICY/, "목표 비중 맞추기", "Rebalanced to target"]];
  var BUY = [
    [/COMPOSITE 순위 상위 .*· 매매법 (?!AI )([^(]+?) · \d+거래일/, "매매법: $1", "Strategy: $1"], [/COMPOSITE 순위 상위 (\d+)%/, "매매법: AI 순위 교체 (상위 $1%)", "Strategy: AI rank rotation (top $1%)"], [/비중 맞춤\(늘림\)/, "목표 비중까지 추가 매수", "Added up to target weight"], [/INDEX_CORE/, "남는 비중을 지수 ETF로 채움", "Filled the rest with an index ETF"], [/POLICY 목표 비중 (\d+)%/, "목표 비중 $1% 맞추기", "Target weight $1%"],
    [/PB_RG:/, "지금 시장 상황에 맞는 전략의 신호", "Signal from a strategy for this market"], [/PB_[A-Z]/, "매매법 AI가 고른 매수 신호", "Strategy AI buy signal"], [/OMNI_Q .*?머리 상위 ([\d.]+)%/, "AI 순위 상위 $1%", "AI rank, top $1%"], [/OMNI_Q/, "AI 순위 상위", "High AI rank"], [/INV_LANE|PANIC_INV/, "하락장 대비 인버스 매수", "Inverse ETF for a falling market"], [/PANIC_BOUNCE/, "급락 뒤 반등을 노림", "Bounce after a sharp drop"], [/AI_SCALP/, "AI 단타 신호", "AI short-term signal"],
    [/AI_PRIMARY/, "AI 매수 신호", "AI buy signal"], [/SW_GOLDEN/, "5일 평균이 20일 평균보다 높아짐", "5-day average above 20-day"], [/SW_BB_LOW/, "평소 범위 아래로 떨어져 반등을 노림", "Fell below its usual range"], [/PULLBACK/, "오르다 잠시 눌린 자리", "Pullback in an uptrend"], [/VOL_SPK/, "거래량이 갑자기 늘어남", "Volume spike"],
    [/SC_VWAP/, "당일 평균 가격을 넘어섬", "Above the day's average price"], [/SC_/, "단타 신호", "Short-term signal"], [/SN_|SNAP/, "짧게 너무 떨어져 반등을 노림", "Short-term oversold"], [/RS_LEADER/, "시장보다 강한 종목", "Stronger than the market"], [/ROLL /, "선물 다음 달 물건으로 교체", "Futures contract rolled"], [/BREAK/, "최근 고점을 넘어섬", "Broke above a recent high"], [/TR_/, "오르는 흐름을 따라 삼", "Followed the uptrend"]];
  var PBEN = { "오름세 눌림": "Uptrend Pullback", "마른 조정": "Dry Pullback", "급락 되돌림": "Sharp Drop Rebound", "저가권 마감": "Low Close Reversal" };
  function why(t) {
    var r = String(t.reason || "").replace(/#entry=.*$/, ""), T = t.side === "BUY" ? BUY : SELL;
    for (var i = 0; i < T.length; i++) { var m = r.match(T[i][0]); if (m) return (EN ? T[i][2] : T[i][1]).replace("$1", EN ? String(m[1] || "").replace(/오름세 눌림|마른 조정|급락 되돌림|저가권 마감/g, function (k) { return PBEN[k]; }).replace(/·/g, " · ") : m[1] || ""); }
    return L("기타 규칙", "Other rule");
  }
  /* 보유 기간 = 같은 시장·종목 수량이 0 에서 생긴 때부터(기록이 시작되기 전에 산 것은 모름) */
  function prep(tr) {
    var a = tr.slice().sort(function (x, y) { return x.ts - y.ts || x.id - y.id; }), P = {};
    rows = a.map(function (t) {
      var k = t.market + "|" + t.symbol, p = P[k] || (P[k] = { q: 0, at: 0 }), held = null;
      if (t.side === "BUY") { if (p.q <= 1e-9) p.at = t.ts; p.q += +t.qty || 0; } else { if (p.at && p.q > 1e-9) held = t.ts - p.at; p.q -= +t.qty || 0; if (p.q <= 1e-9) { p.q = 0; p.at = 0; } }
      var y = H.ymd(t.ts, t.market);
      return { t: t, cat: catOf(t.market), cur: curOf(t.market), day: y.y * 10000 + (y.m + 1) * 100 + y.d, name: CM[t.symbol] ? L(CM[t.symbol][0], CM[t.symbol][1]) : H.name(t) || "", held: held, why: why(t) };
    }).reverse();
  }
  function pick(noCat) {
    var q = S.q.trim().toLowerCase(), from = S.days && !S.day ? Date.now() - S.days * 864e5 : 0;
    var hit = {}; if (q && window.luxFind) { window.luxFindReady(); window.luxFind(q, 60).forEach(function (f) { hit[f.r.y] = 1; }); }   // [V33.1053] 초성·오타·한영 자판도
    return rows.filter(function (r) {
      var t = r.t;
      if (!noCat && S.cat !== "all" && r.cat !== S.cat) return false;
      if (S.day ? r.day !== S.day : t.ts < from) return false;
      if (S.side === "buy" ? t.side !== "BUY" : S.side === "win" ? !(t.side === "SELL" && t.pnl > 0) : S.side === "loss" ? !(t.side === "SELL" && t.pnl < 0) : false) return false;
      return !q || hit[t.symbol] === 1 || (t.symbol + " " + r.name).toLowerCase().indexOf(q) >= 0;
    });
  }
  function sums(list) {   // 실현손익은 통화가 달라 합치지 않는다
    var o = {}; list.forEach(function (r) { if (r.t.side === "SELL" && r.t.pnl != null) o[r.cur] = (o[r.cur] || 0) + r.t.pnl; });
    return ["$", "₩"].filter(function (c) { return o[c] != null; }).map(function (c) { return '<b class="' + (o[c] >= 0 ? "pos" : "neg") + '">' + money(o[c], c) + "</b>"; }).join(" ");
  }
  function dayName(d) {
    var y = Math.floor(d / 10000), m = Math.floor(d / 100) % 100, dd = d % 100, w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
    return EN ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][w] + ", " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1] + " " + dd : m + "월 " + dd + "일 (" + "일월화수목금토"[w] + ")";
  }
  function held(ms) { var h = ms / 36e5; return h < 1 ? L(Math.max(1, Math.round(ms / 6e4)) + "분", Math.max(1, Math.round(ms / 6e4)) + " min") : h < 24 ? L(Math.round(h) + "시간", Math.round(h) + " h") : L(Math.round(h / 24) + "일", Math.round(h / 24) + " d"); }
  function item(r) {
    var t = r.t, buy = t.side === "BUY", has = !buy && t.pnl != null, c = has ? (t.pnl >= 0 ? "pos" : "neg") : "", o = !!open[t.id], amt = (+t.qty || 0) * (+t.price || 0);
    var cost = has && t.pnl_pct != null && t.pnl_pct > -100 ? t.price / (1 + t.pnl_pct / 100) : null, ses = SES[t.session] ? L(SES[t.session][0], SES[t.session][1]) : "";
    var h = '<div class="tl-it' + (o ? " on" : "") + '"><button type="button" class="tl-r" data-id="' + t.id + '" aria-expanded="' + o + '"><span class="tl-sd ' + (buy ? "b" : "s") + '">' + (buy ? L("매수", "Buy") : L("매도", "Sell")) + '</span><span class="tl-nm"><b>' + esc(r.name || t.symbol) + "</b><small>" + esc(r.why) + '</small></span><span class="tl-am">' +
      (has ? '<b class="' + c + '">' + (t.pnl_pct != null ? pct(t.pnl_pct) : money(t.pnl, r.cur)) + '</b><small class="' + c + '">' + money(t.pnl, r.cur) + "</small>" : "<b>" + price(t.price, r.cur) + "</b><small>" + num(t.qty, 4) + L(r.cat === "commodity" ? "계약" : "주", r.cat === "commodity" ? " contracts" : " sh") + "</small>") + "</span></button>";
    if (o) h += '<dl class="tl-dt">' + [[L("체결 시각", "Filled at"), esc(H.time(t.ts, t.market)) + (ses ? " · " + esc(ses) : "")], [L("종목 코드", "Ticker"), esc(t.symbol)], [L("수량", "Quantity"), num(t.qty, 4)], [buy ? L("산 가격", "Buy price") : L("판 가격", "Sell price"), price(t.price, r.cur)],
      cost ? [L("평균 산 가격", "Average cost"), price(cost, r.cur)] : null, r.cat === "commodity" ? null : [buy ? L("산 금액", "Cost") : L("판 금액", "Proceeds"), price(amt, r.cur)], r.held != null ? [L("보유 기간", "Held for"), held(r.held)] : null].filter(Boolean).map(function (x) { return "<div><dt>" + x[0] + "</dt><dd>" + x[1] + "</dd></div>"; }).join("") +
      '<div class="w"><dt>' + L("엔진 원문 기록", "Raw engine note") + '</dt><dd data-noi18n>' + esc(t.reason || "—") + "</dd></div>" + (r.cat === "us" || r.cat === "kr" ? '<div class="w"><button type="button" class="tl-go" data-sym="' + esc(t.symbol) + '" data-mk="' + esc(t.market) + '">' + L("종목 상세 보기", "Open stock page") + "</button></div>" : "") + "</dl>";
    return h + "</div>";
  }
  function chips(list, cur, key, cnt) { return list.map(function (x) { return '<button type="button" data-k="' + key + '" data-v="' + x[0] + '" class="' + (String(cur) === String(x[0]) ? "on" : "") + '" aria-pressed="' + (String(cur) === String(x[0])) + '">' + x[1] + (cnt ? "<i>" + (cnt[x[0]] || 0) + "</i>" : "") + "</button>"; }).join(""); }
  function body(cap) {   // cap = 처음 열 때 화면에 보이는 만큼만
    var el = D.getElementById("tlBody"); if (!el) return;
    var all = pick(true), cnt = { all: all.length }; all.forEach(function (r) { cnt[r.cat] = (cnt[r.cat] || 0) + 1; });
    var list = S.cat === "all" ? all : all.filter(function (r) { return r.cat === S.cat; }), sells = list.filter(function (r) { return r.t.side === "SELL" && r.t.pnl != null; }), win = sells.filter(function (r) { return r.t.pnl > 0; }).length;
    var pc = sells.filter(function (r) { return r.t.pnl_pct != null; }), av = pc.length ? pc.reduce(function (s, r) { return s + r.t.pnl_pct; }, 0) / pc.length : null;
    D.getElementById("tlCat").innerHTML = chips(CATS, S.cat, "cat", cnt); D.getElementById("tlSide").innerHTML = chips(SIDES, S.side, "side");
    D.getElementById("tlDays").innerHTML = S.day ? '<button type="button" class="on" data-k="day" data-v="">' + dayName(S.day) + " ✕</button>" : chips(DAYS, S.days, "days");
    var h = '<div class="tl-sum"><div><span>' + L("거래", "Trades") + "</span><b>" + num(list.length, 0) + L("건", "") + "</b><small>" + L("매도 ", "Sells ") + num(sells.length, 0) + L("건", "") + "</small></div><div><span>" + L("이익 낸 매도", "Winning sells") + "</span><b>" + (sells.length ? (win / sells.length * 100).toFixed(0) + "%" : "—") + "</b><small>" + win + " / " + sells.length + "</small></div><div><span>" + L("매도 평균 수익률", "Average return") + '</span><b class="' + (av == null ? "" : av >= 0 ? "pos" : "neg") + '">' + (av == null ? "—" : pct(av)) + "</b><small>" + L("매도 한 건당", "per sell") + "</small></div><div><span>" + L("실현손익", "Realized P&L") + '</span><span class="tl-mo">' + (sums(list) || "—") + "</span></div></div>";
    var shown = list.slice(0, cap || S.n), tot = {}; list.forEach(function (r) { (tot[r.day] || (tot[r.day] = [])).push(r); });
    var d = 0; shown.forEach(function (r) {
      if (r.day !== d) { if (d) h += "</section>"; d = r.day; var g = tot[d], b = g.filter(function (x) { return x.t.side === "BUY"; }).length; h += '<section class="tl-day"><h3><span>' + dayName(d) + "</span><small>" + [b ? L("매수 ", "Buys ") + b : "", g.length - b ? L("매도 ", "Sells ") + (g.length - b) : ""].filter(Boolean).join(" · ") + "</small><em>" + sums(g) + "</em></h3>"; }
      h += item(r);
    });
    if (d) h += "</section>"; else h += '<div class="tl-em">' + (src && src.length ? L("조건에 맞는 거래가 없습니다. 기간을 늘리거나 검색어를 지워 보세요.", "No trades match. Try a longer period or clear the search.") : L("거래 내역을 불러오는 중입니다.", "Loading trades.")) + "</div>";
    if (list.length > S.n) h += '<button type="button" class="tl-more" data-k="more">' + L("더 보기", "Show more") + " (" + num(list.length - S.n, 0) + ")</button>";
    el.innerHTML = h; drawn = !cap;
  }
  function tab(v) {
    S.tab = v; var pg = D.getElementById("page-trades"); if (!pg) return; pg.setAttribute("data-tl", v);
    pg.querySelectorAll(".tl-tabs button").forEach(function (b) { var on = b.getAttribute("data-v") === v; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  }
  function shell() {
    var el = D.getElementById("tradeLog"); if (!el) return false; if (el.__on) return true; el.__on = 1;
    el.innerHTML = '<div class="tl-f"><div class="tl-top"><input id="tlQ" type="search" autocomplete="off" enterkeyhint="search" placeholder="' + L("종목 이름이나 코드 검색", "Search name or ticker") + '" aria-label="' + L("거래 검색", "Search trades") + '"><button type="button" class="tl-csv" data-k="csv">' + L("CSV 받기", "Get CSV") + '</button></div><div class="tl-c" id="tlCat"></div><div class="tl-two"><div class="tl-c" id="tlSide"></div><div class="tl-c" id="tlDays"></div></div></div><div id="tlBody"></div>';
    if (window.luxSearch) window.luxSearch.attach(D.getElementById("tlQ"), function (r, el) { el.value = r.y; S.q = r.y; S.n = 40; body(); }, { quiet: 1 });
    var qt = 0; D.getElementById("tlQ").addEventListener("input", function () { var v = this.value; clearTimeout(qt); qt = setTimeout(function () { S.q = v; S.n = 40; body(); }, 150); });
    D.getElementById("page-trades").addEventListener("click", function (e) {
      var b = e.target.closest("button,[data-day]"); if (!b) return;
      if (b.closest(".tl-tabs")) { tab(b.getAttribute("data-v")); if (H.tab) H.tab(); return; }
      var dy = b.getAttribute("data-day"); if (dy) { S.day = +dy; S.n = 40; S.side = "all"; S.cat = "all"; S.q = ""; D.getElementById("tlQ").value = ""; tab("list"); body(); D.getElementById("page-trades").scrollTop = 0; return; }
      if (!b.closest("#tradeLog")) return;
      var id = b.getAttribute("data-id"); if (id) { open[id] = !open[id]; var r = rows.filter(function (x) { return String(x.t.id) === id; })[0], box = D.createElement("div"); box.innerHTML = item(r); b.parentNode.replaceWith(box.firstChild); var nb = D.querySelector('#tlBody [data-id="' + id + '"]'); if (nb) nb.focus({ preventScroll: true }); return; }
      var sy = b.getAttribute("data-sym"); if (sy) { H.stock(sy, b.getAttribute("data-mk")); return; }
      var k = b.getAttribute("data-k"), v = b.getAttribute("data-v"); if (!k) return;
      if (k === "csv") { H.csv(pick().map(function (x) { return x.t; })); return; }
      if (k === "more") S.n += 80; else { S.n = 40; if (k === "day") S.day = null; else S[k] = k === "days" ? +v : v; }
      body();
    });
    return true;
  }
  window.luxTrades = { render: function (tr, helpers) {
    H = helpers; if (!shell()) return; tab(S.tab);
    var s = tr && tr.length ? tr.length + ":" + tr[0].id : "0"; if (s === sig) return; sig = s; src = tr || []; prep(src);
    /* [V33.1045] 처음 열 때는 앞 6건만 그려 바로 보여 주고 나머지는 화면이 나온 뒤 한가할 때(폰에서 40건 배치 계산이 약 0.06초) */
    if (!first || !window.requestAnimationFrame) { first = false; body(); return; } first = false; body(6);
    (window.requestIdleCallback || function (f) { setTimeout(f, 120); })(function () { if (!drawn) body(); }, { timeout: 400 });   // 사파리는 requestIdleCallback 이 없다
  }, why: why };
})();
