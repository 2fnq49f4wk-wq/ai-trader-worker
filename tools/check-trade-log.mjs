// [V33.1031] 거래 기록 화면 — 서버 비용 0(이미 받은 거래만), 이유가 쉬운 말, 매수·매도 짝(보유 기간)·필터가 맞는지 실제 코드로 돌려 본다.
import { readFileSync } from "node:fs";
let bad = 0; const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) bad++; };
const J = readFileSync("public/trade-log.js", "utf8"), H = readFileSync("public/index.html", "utf8");
ok(!/fetch\(|XMLHttpRequest|\/api\/|setInterval|WebSocket/.test(J), "화면 파일은 서버를 부르지 않고 반복 작업도 없다");
ok(/id="tradeLog"/.test(H) && /trade-log\.js\?v=/.test(H) && /renderTradeLog\(\); renderTradeCalendar\(\)/.test(H), "거래 기록 화면에 연결돼 있다");
ok(!/id="(tradesBox|allTradesBox)"/.test(H), "같은 표 두 개로 돌아가지 않았다");
ok(/isPage\('trades'\)\) return;\s*\n\s*window\.luxTrades\.render/.test(H), "거래 기록 화면이 열려 있을 때만 그린다");
ok(/function tradesForCsv[\s\S]{0,200}__allTradesCache/.test(H), "CSV 받기도 이미 받은 자료를 먼저 쓴다");
ok(/function renderTradeCalendar\(\)\{\s*if \(!tlTabOn\('cal'\)\) return;/.test(H) && /function renderPnlCurve\(\) \{\s*if \(!tlTabOn\('pnl'\)\) return;/.test(H) && /if \(H\.tab\) H\.tab\(\)/.test(J), "달력·손익 그래프는 그 탭이 보일 때만 그리고, 탭을 누르면 바로 그린다");
{ const G = readFileSync("public/lux-glass2.css", "utf8"), Q = readFileSync("public/lux-liquid.js", "utf8"); ok(/#page-detail \.page-header\{background:rgb\(/.test(G) && !/querySelector\("#page-detail \.page-header"\)/.test(Q), "종목 상세 제목줄은 불투명(스크롤한 목록 글자가 겹치지 않는다)"); }
const els = {}; const mk = () => ({ innerHTML: "", value: "", classList: { toggle() {} }, setAttribute() {}, getAttribute() { return ""; }, addEventListener(k, f) { this["on" + k] = f; }, querySelectorAll() { return []; } });
globalThis.window = {}; globalThis.localStorage = { getItem: () => null };
globalThis.document = { getElementById: id => els[id] || (els[id] = mk()), querySelector: () => null, createElement: mk };
new Function(J)(); const T = window.luxTrades, now = Date.now(), D = 864e5;
const why = (side, reason) => T.why({ side, reason });
ok(why("BUY", "[COMP][COMP] COMPOSITE 순위 상위 5% · 승률 50%") === "매매법: AI 순위 교체 (상위 5%)", "종합 AI 매수 이유 = 매매법 이름(예전 기록도)");   // [V33.1069] 사용자 지시: AI 가 순위로 고른 것도 매매법으로 부른다
ok(why("BUY", "[COMP] COMPOSITE 순위 상위 4% · 승률 50% · 매매법 급락 되돌림 · 20거래일 (2027-01-04)") === "매매법: 급락 되돌림" && why("BUY", "[COMP] COMPOSITE 순위 상위 4% · 승률 50% · 매매법 AI 순위 교체 (2027-01-04)") === "매매법: AI 순위 교체 (상위 4%)", "신호로 산 것은 그 매매법 이름 · 아니면 AI 순위 교체");
ok(why("SELL", "[TREND] TIME-STOP 7d -1% #entry=OMNI_Q") === "7일 동안 기대만큼 안 움직여 정리", "시간 정리 이유");
ok(why("SELL", "[TREND] TRAIL 1.4% (peak +7%) #entry=SC_STOP") === "오른 뒤 되밀려 이익 지키기", "이유는 #entry 꼬리표에 속지 않는다");
ok(why("BUY", "NEW_RULE_X") === "기타 규칙", "모르는 이유는 지어내지 않는다");
const tr = [{ id: 4, ts: now - D, market: "us", symbol: "AAA", side: "SELL", qty: 10, price: 90, pnl: -100, pnl_pct: -10, reason: "STOP" }, { id: 3, ts: now - 2 * D, market: "kr", symbol: "B.KS", side: "SELL", qty: 1, price: 1100, pnl: 100, pnl_pct: 10, reason: "TP1" }, { id: 2, ts: now - 3 * D, market: "us", symbol: "AAA", side: "BUY", qty: 10, price: 100, reason: "<b>x" }, { id: 1, ts: now - 60 * D, market: "kr", symbol: "B.KS", side: "BUY", qty: 1, price: 1000, reason: "" }];
T.render(tr, { name: () => "", ymd: ts => { const d = new Date(ts); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; }, time: () => "", stock() {}, csv() {} });
const B = els.tlBody.innerHTML;
ok((B.match(/class="tl-it/g) || []).length === 3 && />3건</.test(B), "기본 1달 = 3건(60일 전 매수는 빠짐)");
ok(/>50%</.test(B) && /−\$100/.test(B) && /\+₩100/.test(B), "이익 낸 매도 50% · 달러와 원 손익을 합치지 않는다");
console.log(bad ? "❌ " + bad + "건" : "거래 기록 검사 통과"); process.exit(bad ? 1 : 0);
