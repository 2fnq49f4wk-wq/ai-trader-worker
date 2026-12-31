// [V33.943] 아시아 AI(일본·중국 각각 따로) 계약 — 규칙을 실제로 돌려 본다.
//   ① 조건 맞는 종목을 100주 단위로 1종목만 산다 ② 중국 T+1(산 날 못 판다) ③ 손절 −3% ④ 지수가 멈춰 있으면(휴장) 안 산다
//   ⑤ 비용: cron 5분마다 · 장 밖이면 I/O 0 · D1 읽기·쓰기 없음(야후 인증 캐시 제외) · 상태 R2 1개 + 화면용 R2 1개
import { readFileSync } from "node:fs";
let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) fails++; };
const S = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const a = S.indexOf("const ASIA_AI = {"), b = S.indexOf("async function asiaAiRun(env)"), e = S.indexOf("const LIVE_KR_MS = 5000;");
ok(a > 0 && b > a && e > b, "아시아 AI 코드 자리");
const run = S.slice(b, e);
ok(!/DB\.prepare|getState\(|setState\(/.test(S.slice(a, e)), "아시아 AI: D1 읽기·쓰기 없음");
ok(/__mn % 5 === 2\) ctx\.waitUntil\(asiaAiRun\(env\)/.test(S), "cron 5분마다 1번");
ok(/if \(!open && !closeMark\) continue;/.test(run) && run.indexOf("if (!open && !closeMark) continue;") < run.indexOf("M.get("), "장 밖이면 R2 도 안 읽는다");
ok(/M\.put\("asia_ai\/" \+ g \+ "\.json"/.test(run) && /PUB\.put\("pub\/f\/ai_" \+ g \+ "\.js"/.test(run) && /s-maxage=60/.test(run), "상태 R2 1개 · 화면용 R2 1개(CDN 60초)");
ok(/executeBuy\(/.test(S.slice(a, e)) === false, "미국·한국 매매 경로(executeBuy)를 쓰지 않는다");
const LIVE_JP_KEY = "pub/f/live_jp.js", LIVE_CN_KEY = "pub/f/live_cn.js", CN_INDEX = "000001.SS";
const orderBookSignal = (ob) => ({ imb: ob.totBid / (ob.totBid + ob.totAsk), spread: +((ob.ask[0][0] - ob.bid[0][0]) / ((ob.ask[0][0] + ob.bid[0][0]) / 2) * 100).toFixed(3) });
const mod = new Function("LIVE_JP_KEY", "LIVE_CN_KEY", "CN_INDEX", "orderBookSignal", S.slice(a, b) + "; return { ASIA_AI, asiaStep, asiaEquity };")(LIVE_JP_KEY, LIVE_CN_KEY, CN_INDEX, orderBookSignal);
// 중국 화요일 10:30 CST = 02:30 UTC
const T0 = Date.UTC(2026, 11, 8, 2, 30), M = 60000;
const mk = (px, idx) => { const q = { [CN_INDEX]: [idx, 0.3, 3300, null, 0, 0, ""] }; for (let i = 0; i < 20; i++) q[(600000 + i) + ".SS"] = [px[i] || 10, 0.2, 10, 1e10 + i * 1e9, 0, 1, "S" + i]; return q; };
const St = { start: 1000000, cash: 1000000, pos: {}, hist: [], t0: 0 };
const base = Array(20).fill(10);
for (let k = 0; k < 4; k++) await mod.asiaStep("cn", St, mk(base, 3300 + k), T0 - (20 - k * 5) * M, null);
// 종목 19(시총 최대): 15분 +1% · 당일 +2%
const up = base.slice(); up[19] = 10.1; const q2 = mk(up, 3305); q2["600019.SS"][1] = 2.0;
St.snap[St.snap.length - 1].p["600019.SS"] = 10.05;   // 5분 전 10.05
const ob = async () => ({ ask: [[10.11, 500]], bid: [[10.10, 900]], totAsk: 500, totBid: 900 });
const acts = await mod.asiaStep("cn", St, q2, T0, ob);
ok(acts.length === 1 && acts[0].side === "B" && acts[0].s === "600019.SS" && acts[0].q % 100 === 0 && acts[0].px === 10.11, "조건 맞는 1종목 · 100주 단위 · 최우선 매도호가로 매수 " + JSON.stringify(acts));
const q3 = mk(up, 3305); q3["600019.SS"][0] = 9.5;
const a3 = await mod.asiaStep("cn", St, q3, T0 + 5 * M, ob);
ok(!a3.some((x) => x.side === "S"), "중국 T+1: 산 날엔 −6% 여도 못 판다");
const a4 = await mod.asiaStep("cn", St, q3, T0 + 24 * 60 * M, ob);
ok(a4.some((x) => x.side === "S" && /손절/.test(x.why)), "다음 날 손절 −3%");
const F = { start: 1000000, cash: 1000000, pos: {}, hist: [], t0: 0 };
for (let k = 0; k < 6; k++) await mod.asiaStep("cn", F, mk(up, 3300), T0 - (25 - k * 5) * M, null);
const qf = mk(up, 3300); qf["600019.SS"][1] = 2.0;
const af = await mod.asiaStep("cn", F, qf, T0, ob);
ok(!af.length && F.last && F.last.frozen, "지수가 멈춰 있으면(휴장·정지) 안 산다");
const W = { start: 1000000, cash: 1000000, pos: {}, hist: [], t0: 0 };
const bad = async () => ({ ask: [[10.2, 900]], bid: [[10.0, 100]], totAsk: 900, totBid: 100 });
for (let k = 0; k < 4; k++) await mod.asiaStep("cn", W, mk(base, 3300 + k), T0 - (20 - k * 5) * M, null);
W.snap[W.snap.length - 1].p["600019.SS"] = 10.05;
const aw = await mod.asiaStep("cn", W, q2, T0, bad);
ok(!aw.length, "중국: 매도 잔량이 두꺼우면(매수 잔량 < 40%) 거른다");
ok(mod.ASIA_AI.jp.start === 10000000 && mod.ASIA_AI.cn.start === 1000000, "시작금 일본 ¥1,000만 · 중국 CN¥100만");
/* [V33.1047] 채점을 못 읽거나 6일을 넘기면(춘절·국경절·읽기 실패) 중국 계좌는 들고 기다린다 — 옛 규칙(보유 7일·−3%·+6%)으로 팔거나 사지 않는다 */
async function holdCase(src) {
  const h = src.match(/const ASIA_HOLIDAYS = \{[\s\S]*?\n\};/);
  const m = new Function("LIVE_JP_KEY", "LIVE_CN_KEY", "CN_INDEX", "orderBookSignal", "_num", (h ? h[0] : "") + src.slice(src.indexOf("const ASIA_AI = {"), src.indexOf("async function asiaAiRun(env)")) + "; return { asiaStep };")(LIVE_JP_KEY, LIVE_CN_KEY, CN_INDEX, orderBookSignal, (v, d) => (typeof v === "number" && isFinite(v) ? v : d));
  const P = (px) => ({ q: 1000, px, t: T0 - 10 * 86400000, day: "2026-11-28", pk: px, nm: "", comp: 1 });
  const Z = { start: 1000000, cash: 500000, pos: { "600001.SS": P(10), "600002.SS": P(10.5), "600003.SS": P(9), "600004.SS": P(13) }, hist: [], t0: 0, comp: { policy: "switch" }, compReb: T0 - 86400000 };
  for (let n = 0; n < 4; n++) await m.asiaStep("cn", Z, mk(base, 3300 + n), T0 - (20 - n * 5) * M, null, null, { policy: "switch", buy: [{ s: "600001.SS", w: .25, q: 1 }], scores: Object.fromEntries(["1", "2", "3", "4"].map((x) => ["60000" + x + ".SS", 1])) });
  const had = Object.keys(Z.pos), r = await m.asiaStep("cn", Z, q2, T0, ob, null, null);
  return { had, r };
}
{ const h = await holdCase(S); ok(h.had.length === 3 && !h.r.length, "채점이 비면 종합 판단 보유를 그대로 든다(매도·매수 0 · 재난 손절만) " + JSON.stringify(h.r.map((x) => x.side + x.s + " " + x.why))); }
if (process.env.OLD_SRC) { const h = await holdCase(readFileSync(process.env.OLD_SRC, "utf8")); console.log("옛 판:", h.had.length, "보유 →", JSON.stringify(h.r.map((x) => x.side + x.s + " " + x.why))); }
const H = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
ok(/data-pz="jp"/.test(H) && /data-pz="cn"/.test(H) && /id="pzAsia"/.test(H) && /<script src="\/asia-ai\.js\?v=[\d.]+" defer><\/script>/.test(H), "LUX-POSITION 일본·중국 탭 · 화면(asia-ai.js)");
const J = readFileSync(new URL("../public/asia-ai.js", import.meta.url), "utf8");
ok(/data\.lux-inv\.com\/pub\/f\/ai_/.test(J) && !/\/api\//.test(J), "화면은 R2 사본만 읽는다(워커 요청 0)");
console.log(fails ? "\n아시아 AI 계약 위반 " + fails + "건 — 배포 차단" : "✓ 아시아 AI 계약 통과");
process.exit(fails ? 1 : 0);
