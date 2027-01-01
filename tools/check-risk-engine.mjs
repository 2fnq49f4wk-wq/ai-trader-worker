// [V33.921] 리스크 엔진(알라딘식) — 사용자 12/5 "블랙록 알라딘 같은 기능 통합". 계산이 맞는지 합성 자료로 확인 · 주문 전 확인 · 배선.
import { readFileSync } from "node:fs";
const S = readFileSync("src/index.js", "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) bad++; };
const cut = (a, b) => S.slice(S.indexOf(a), S.indexOf(b, S.indexOf(a)));
const src = cut("const RISK_SEC_SRC = {", "const RISK = {") + cut("const RISK = {", "async function riskEngineRun(env)");
const _num = (v, d) => (typeof v === "number" && isFinite(v)) ? v : d;
const F = new Function("getSectorGroup", "_num", src + "; return { RISK, RISK_SEC, riskSector, _riskStats };")(function (s) { return /^T/.test(s) ? "TECH" : "OTHER"; }, _num);
// 합성: 지수 일 수익 N(0,1%) · 포트 = 1.5 × 지수 → 베타 1.5 · 연 변동성 ≈ 1.5% × √252 ≈ 23.8%
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const idx = [], port = []; for (let i = 0; i < 250; i++) { const r = gauss() * 0.01; idx.push(r); port.push(1.5 * r); }
const st = F._riskStats(port, idx);
ok(st && Math.abs(st.beta - 1.5) < 0.01, "베타 = 1.5 (" + (st && st.beta) + ")");
ok(st && st.volAnn > 18 && st.volAnn < 30, "연 변동성 ≈ 24% (" + (st && st.volAnn) + ")");
ok(st && st.var95 > 1.5 && st.var95 < 3.5 && st.cvar95 >= st.var95, "VaR95 ≈ 2.5% · CVaR ≥ VaR (" + (st && st.var95) + " / " + (st && st.cvar95) + ")");
ok(st && st.worst1d < 0 && st.worst5d <= st.worst1d + 1e-9 || st.worst5d < 0, "과거 최악 1일·5일 재현 음수");
ok(F._riskStats(port.slice(0, 10), idx.slice(0, 10)) === null, "표본 30일 미만이면 계산 안 함");
// [V33.1057] 종목·업종 비중 상한 없음(사용자 1/1) — 재서 보여 주기만
ok(!/aladdinPreTradeCheck|maxSector|RISK\.maxName/.test(S) && /maxNotionalFrac: 0\.35/.test(S), "비중 상한 거부 없음 · 주문 한 건 35% 오류 방지만");
// [V33.1027] 위험 한도 전용 업종표 — 학습 대상(=종합 판단이 살 수 있는) 미·한 종목이 OTHER 한 묶음으로 떨어지면 매수가 통째로 막힌다
{
  const U = JSON.parse(readFileSync("trainer/unified_q/universe.json", "utf8")), G = new Set(["TECH", "FINANCE", "HEALTH", "CONSUMER", "INDUSTRIAL", "RESOURCES"]);
  const G0 = new Function(cut("const SECTOR_GROUP_MAP = {", "function getSectorGroup(") + "; return SECTOR_GROUP_MAP;")();
  const miss = ["us", "kr"].flatMap((m) => U[m]).map((x) => typeof x === "string" ? x : x[0]).filter((x) => !G.has(F.RISK_SEC[x] || G0[x]));
  ok(miss.length === 0, "학습 대상 미·한 종목 모두 업종 있음(빠짐 " + miss.length + (miss.length ? ": " + miss.slice(0, 8).join(",") + " — RISK_SEC_SRC 에 넣는다" : "") + ")");
  ok(F.riskSector("SPY") === "INDEX" && F.riskSector("069500.KS") === "INDEX", "지수 ETF = INDEX(한 업종 아님)");
}
// 배선
ok(/% 30 === 17\) ctx\.waitUntil\(riskEngineRun\(env\)/.test(S), "크론 30분마다 계산(1행)");
ok(/path === "\/api\/risk"/.test(S), "/api/risk");
ok(/RiskCard/.test(readFileSync("public/risk-card.js", "utf8")), "화면 카드(risk-card.js)");
// [V33.923] 위험 기여 · 분산 · 사건-보유 · 전체 원화 · 감시
const R = S.slice(S.indexOf("async function riskEngineRun(env)"), S.indexOf("async function propicksDaily(env)"));
ok(/p\.w \* cov\(p\.r, port\) \/ vp \* 100/.test(R), "위험 기여 = w·cov(r_i,r_p)/var(r_p)");
ok(/effN \/ \(1 \+ \(effN - 1\) \* Math\.max\(0, avgCorr\)\)/.test(R), "상관 반영 실질 분산 개수");
ok(/earnings_calendar_v2/.test(R) && /kind: "실적 발표"/.test(R), "사건↔보유: 7일 안 실적 발표");
ok(/out\.total = \{ eqKrw/.test(R) && /USDKRW/.test(R), "전체(미국+한국) 원화 한 틀");
ok(/J\.risk = \{ ok: ag <= 70 \* 60000/.test(S) && /await riskEngineRun\(env\); J\.risk\.healed = 1/.test(S), "데이터 감시: 리스크 행 70분 넘게 묵으면 다시 계산");
const C = readFileSync("public/risk-card.js", "utf8");
ok(/위험 기여/.test(C) && /실질 분산 개수/.test(C) && /7일 안 사건/.test(C) && /전체 자산/.test(C), "화면: 위험 기여·분산·사건·전체");
// [V33.924] 통합 점검 버그 고침
const R2 = S.slice(S.indexOf("async function riskEngineRun(env)"), S.indexOf("async function propicksDaily(env)"));
ok(/pct: \+\(S\.beta \* -5\)\.toFixed\(2\)/.test(R2) && !/S\.beta \* -5 \* \(inv \/ eq\)/.test(R2), "충격 시나리오 이중 축소 없음");
ok(/!!\(m && m\.invLane\)/.test(R2), "국면 인버스 차선도 헤지");
ok(/p\.proxy = true/.test(R2) && /missing: pos\.filter/.test(R2), "일봉 없는 보유 = 지수 대신 · missing 표시");
ok(/2026 하반기 급락 재현/.test(R2) && /te = \+\(Math\.sqrt/.test(R2), "과거 구간 시나리오 · 추적오차");
// [V33.1035] VIX 가 한 번도 저장되지 않던 것 — 지수 받기 함수가 주는 칸(price)으로 저장하는지 실제로 돌려 본다
{ const i = S.indexOf('fetchIndexDaily("^VIX")'), j = S.indexOf("function(d){", i), k = S.indexOf("})\n", j);
  const cb = new Function("setState", "DB", "return " + S.slice(j, k + 1)); let got = null; cb((_, key, v) => { got = [key, v]; }, null)({ price: 15.9, prevClose: 15.4, history: [15.4, 15.9], marketTime: 1 });
  ok(got && got[0] === "vix" && got[1].value === 15.9 && got[1].ts > 0, "VIX 저장(지수 받기 함수의 실제 모양)");
  ok(/vix\.value > 0 && Date\.now\(\) - _num\(vix\.ts, 0\) < 5 \* 86400000/.test(S), "닷새 넘은 VIX 는 안 쓴다"); }
// [V33.1037] 총자산의 현금 = 거래 원장으로 센 값. state "cash" 는 초기화 때 적힌 처음 자금이라 비중이 절반으로 보이고 한도가 2배 느슨했다
{ const R = S.slice(S.indexOf("async function riskEngineRun(env)"), S.indexOf("async function riskEngineRun(env)") + 14000);
  ok(/cash\.us = await computeCashFromTrades\(DB, "us", cfg\); cash\.kr = await computeCashFromTrades\(DB, "kr", cfg\)/.test(R), "총자산 = 원장 현금 + 보유");
  ok(!/getState\([^,]+, "cash"/.test(R), "초기 자금(state cash)을 현금으로 쓰지 않는다"); }
if (bad) { console.log("\n리스크 엔진 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 리스크 엔진(알라딘식) 계약 통과");
