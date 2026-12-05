// [V33.921] 리스크 엔진(알라딘식) — 사용자 12/5 "블랙록 알라딘 같은 기능 통합". 계산이 맞는지 합성 자료로 확인 · 주문 전 확인 · 배선.
import { readFileSync } from "node:fs";
const S = readFileSync("src/index.js", "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) bad++; };
const cut = (a, b) => S.slice(S.indexOf(a), S.indexOf(b, S.indexOf(a)));
const src = cut("const RISK = {", "async function riskEngineRun(env)") + cut("function aladdinPreTradeCheck(", "async function propicksDaily(env)");
const F = new Function("getSectorGroup", src + "; return { RISK, _riskStats, aladdinPreTradeCheck };")(function (s) { return /^T/.test(s) ? "TECH" : "OTHER"; });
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
// 주문 전 확인
const rv = { mk: { us: { eq: 100000, top: [{ s: "TAAA", w: 10, sec: "TECH" }], sectors: [{ k: "TECH", w: 30 }] } } };
ok(/종목 집중/.test(F.aladdinPreTradeCheck(rv, "us", "TAAA", 6000, {}, false) || ""), "한 종목 16% → 막음(> 15%)");
ok(F.aladdinPreTradeCheck(rv, "us", "TAAA", 4000, {}, false) === null, "한 종목 14% → 통과");
ok(/섹터 집중/.test(F.aladdinPreTradeCheck(rv, "us", "TBBB", 6000, {}, false) || ""), "섹터 36% → 막음(> 35%)");
ok(F.aladdinPreTradeCheck(rv, "us", "TBBB", 6000, {}, true) === null, "헤지는 확인 안 함");
ok(F.aladdinPreTradeCheck(null, "us", "X", 1e9, {}, false) === null, "리스크 행 없으면 막지 않음(판단 근거 없음)");
// 배선
ok(/aladdinPreTradeCheck\(globalThis\.__rvC\.v, market, symbol, qty \* price, cfg, false\)/.test(S), "executeBuy 에서 주문 전 확인");
ok(/% 30 === 17\) ctx\.waitUntil\(riskEngineRun\(env\)/.test(S), "크론 30분마다 계산(1행)");
ok(/path === "\/api\/risk"/.test(S), "/api/risk");
ok(/RiskCard/.test(readFileSync("public/risk-card.js", "utf8")), "화면 카드(risk-card.js)");
// [V33.923] 위험 기여 · 분산 · 사건-보유 · 전체 원화 · 감시
const R = S.slice(S.indexOf("async function riskEngineRun(env)"), S.indexOf("function aladdinPreTradeCheck("));
ok(/p\.w \* cov\(p\.r, port\) \/ vp \* 100/.test(R), "위험 기여 = w·cov(r_i,r_p)/var(r_p)");
ok(/effN \/ \(1 \+ \(effN - 1\) \* Math\.max\(0, avgCorr\)\)/.test(R), "상관 반영 실질 분산 개수");
ok(/earnings_calendar_v2/.test(R) && /kind: "실적 발표"/.test(R), "사건↔보유: 7일 안 실적 발표");
ok(/out\.total = \{ eqKrw/.test(R) && /USDKRW/.test(R), "전체(미국+한국) 원화 한 틀");
ok(/J\.risk = \{ ok: ag <= 70 \* 60000/.test(S) && /await riskEngineRun\(env\); J\.risk\.healed = 1/.test(S), "데이터 감시: 리스크 행 70분 넘게 묵으면 다시 계산");
const C = readFileSync("public/risk-card.js", "utf8");
ok(/위험 기여/.test(C) && /실질 분산 개수/.test(C) && /7일 안 사건/.test(C) && /전체 자산/.test(C), "화면: 위험 기여·분산·사건·전체");
if (bad) { console.log("\n리스크 엔진 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 리스크 엔진(알라딘식) 계약 통과");
