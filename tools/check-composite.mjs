// [V33.976] 종합 판단 AI(스택 3층) 실전 계약 — 사용자 12/14 "한국 중국 미국 실전 전환".
//   ① 채점기·동결 모델·레시피가 저장소에 있고 GitHub Actions 가 UQ 뒤에 채점·업로드한다(워커 CPU 0)
//   ② 워커: R2 uq/composite.json 10분 기억 · 6일 지난 결과는 쓰지 않는다 · policy switch 만 실전
//   ③ 미·한 executeBuy: 실전이면 COMP 차선 말고는 신규 매수 거부 · COMP 는 곱셈 사슬(시험차선·ATR갭·최소비중·UQ 하위절반·한국 회전)을 건너뛰되 예산·호가·리스크엔진·알라딘 상한은 지난다
//   ④ comp 포지션은 메인 루프 청산(STRATEGIES)에 들지 않고 차선이 재난 손절·교체로만 판다 · 중국은 주간 교체 · 일본은 그림자
import { readFileSync, existsSync, statSync } from "node:fs";
let fails = 0;
const chk = (ok, good, bad) => { console.log((ok ? "  ok   " : "  FAIL ") + (ok ? good : bad)); if (!ok) fails++; };
const R = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const S = R("src/index.js"), W = R(".github/workflows/unified-q.yml");
for (const f of ["score_composite.py", "common.py", "omq_core.py", "comp_upload.py", "composite_recipe.json", "models/meta_v1_s7.txt.gz", "models/omq_us.txt.gz", "models/omq_cn_cols.json"])
  chk(existsSync(new URL("../trainer/composite/" + f, import.meta.url)), "trainer/composite/" + f, "★trainer/composite/" + f + " 없음★");
const rec = JSON.parse(R("trainer/composite/composite_recipe.json"));
chk(rec.policy && rec.policy.us === "switch" && rec.policy.kr === "switch" && rec.policy.cn === "switch" && rec.policy.jp === "switch" && rec.policy.alt === "keep_current",
  "레시피 policy 미·한·중·일 switch(일본은 2027-01-02 사용자 지시) · 대체 keep", "★레시피 policy 가 사용자 결정과 다르다★");
chk(!("name_cap" in rec) && !rec.exposure.dd_brake && rec.exposure.bear_mult === 0.6 && rec.exposure.norm_vol.kr === 0.165, "종목 상한·고정 브레이크 없음(사용자 1/1) · 시황 기준값", "★위험층 값이 바뀌었다★");
chk(!/scratchpad|\/tmp\//.test(R("trainer/composite/score_composite.py") + R("trainer/composite/common.py")), "채점기 경로가 저장소 기준", "★채점기에 컨테이너 임시 경로가 남았다★");
chk(/score_composite\.py --no-fetch/.test(W) && /comp_upload\.py/.test(W) && W.indexOf("score_composite") > W.indexOf("uq_upload.py"), "GHA: UQ 업로드 뒤 종합 판단 채점·업로드", "★GHA 종합 판단 단계가 없다★");
chk(/_M\.get\("uq\/composite\.json"\)/.test(S) && /__compMem\.at < 600000/.test(S), "워커: R2 uq/composite.json 10분 기억", "★종합 판단 읽기가 없다★");
chk(/maxAgeMs: 6 \* 86400000/.test(S), "6일 지난 채점은 실전에 안 쓴다", "★신선도 한도가 없다★");
chk(/const ENTRY_ROUTES = new Set\(\[[^\]]*"COMP"/.test(S) && /if \(signal && signal\.isComp\) return "COMP";/.test(S), "진입 꼬리표 COMP", "★COMP 꼬리표가 없다★");
chk(/if \(compBlocks\(await compLoad\(null\), market\)\) \{ await logEvery\(DB, "INFO", "compblock:/.test(S), "미·한 실전이면 다른 신규 매수 거부", "★다른 매수 차단이 없다★");
chk(/perfGateCheck === "function" && !_isComp/.test(S) && /strategy !== "scalp" && !_isComp\) \{   \/\/ \[V33\.976\]/.test(S), "COMP 는 시험차선·ATR갭 사슬을 건너뛴다", "★COMP 가 곱셈 사슬에 다시 걸린다★");
const eb = S.slice(S.indexOf("async function executeBuy("), S.indexOf("async function executeSell("));
chk(/riskPreTradeCheck\(DB/.test(eb) && !/aladdinPreTradeCheck/.test(S) && /obBuyCheck\(/.test(eb) && !/_isComp[^\n]*riskPreTradeCheck/.test(eb), "COMP 도 리스크엔진·호가를 지난다 · 종목 상한 거부 없음", "★COMP 가 위험 상한을 건너뛴다★");
chk(/const STRATEGIES = \["trend", "scalp", "snap"\];/.test(S), "comp 포지션은 메인 루프 청산 밖(STRATEGIES 에 없음)", "★STRATEGIES 가 바뀌었다 — comp 청산 이중 적용 확인★");
chk(/cash = await runCompositeLane\(DB, market, mcfg, portfolioValue, cash/.test(S), "사이클이 COMP 차선을 부른다", "★COMP 차선 호출이 없다★");
chk(/getState\(DB, "comp_state", null, true\)/.test(S) && /if \(JSON\.stringify\(ST\) !== S0\) await setState\(DB, "comp_state", ST\)/.test(S), "상태 1행 · 바뀔 때만 쓴다", "★comp_state 쓰기 규칙★");
chk(/asiaStep\(g, S, q, now, [^\n]*UQ, CP\)/.test(S) && /const CPL = !!\(cp && cp\.policy === "switch"/.test(S), "중국·일본 asiaStep 종합 판단 실전(policy switch 일 때만)", "★아시아 연결이 없다★");
// 기능: compFor / compKeep
const grab = (name) => { const i = S.indexOf("function " + name + "("); let d = 0, j = S.indexOf("{", i); for (let k = j; k < S.length; k++) { if (S[k] === "{") d++; else if (S[k] === "}") { d--; if (!d) return S.slice(i, k + 1); } } };
const env = new Function(S.match(/const COMP = \{[^\n]*\};/)[0] + "\n" + grab("compFor") + "\n" + grab("compLive") + "\n" + grab("compKeep") + "\nreturn {compFor, compLive, compKeep};")();
const now = Date.parse("2026-12-14T15:00:00Z");
const sc = {}; for (let i = 0; i < 100; i++) sc["S" + i] = (i + 1) / 100;
const M = { markets: { us: { day: "2026-12-11", policy: "switch", buy: Array.from({ length: 10 }, (_, i) => ({ s: "S" + (99 - i), w: 0.06 })), scores: sc }, jp: { day: "2026-12-11", policy: "shadow", buy: [{ s: "A", w: .1 }], scores: {} }, kr: { day: "2026-12-01", policy: "switch", buy: [{ s: "B", w: .1 }], scores: {} } } };
chk(env.compLive(M, "us", now) && !env.compLive(M, "jp", now) && !env.compLive(M, "kr", now), "실전 판정: us switch ✓ · jp shadow ✗ · kr 13일 묵음 ✗", "★compLive 판정 오류★");
chk(env.compKeep(M.markets.us, "S90") && env.compKeep(M.markets.us, "S80") && !env.compKeep(M.markets.us, "S70") && !env.compKeep(M.markets.us, "ZZZ"), "유지 띠 q ≥ 1−2K/N(K10·N100 → 0.8) · 점수 없으면 판다", "★compKeep 띠 오류★");
{ const SRC = R("src/index.js"); const fw = SRC.slice(SRC.indexOf("for (const posKey of Object.keys(c.positions))"), SRC.indexOf("for (const posKey of Object.keys(c.positions))") + 1500);
  chk(/held\.strategy === "comp"\) continue;/.test(fw), "fastWatch 는 comp 포지션을 건너뛴다(추세 청산·래칫 금지)", "★fastWatch 가 종합 판단 포지션에 추세 청산·래칫을 건다★");
  const ln = SRC.slice(SRC.indexOf("async function runCompositeLane("), SRC.indexOf("async function runCompositeLane(") + 6000);
  chk(/stop = p\.avg \* \(1 - COMP\.stopPct \/ 100\);/.test(ln) && /breakEvenLocked: false, tp1Done: false/.test(ln), "재난 손절 = 평단 −15% 고정 · 올라간 손절선 되돌림", "★종합 판단 손절선이 meta.stopPrice(다른 경로가 올릴 수 있음)를 쓴다★"); }
{ const SRC = R("src/index.js"); chk(/\.slice\(0, K - keep\.length\)/.test(grab("compPlan")) && /compPlan\(/.test(grab("asiaStep")) && (grab("runCompositeLane").match(/compPlan\(/g) || []).length === 2, "교체 매수 = 빈 자리(K − 유지 보유)만 — 백테스트와 같은 종목 수", "★교체 때 유지 보유와 별개로 상위 K 를 다 사 종목 수·노출이 K 를 넘는다★"); }
{ const SC = R("trainer/composite/score_composite.py"), SO = R("trainer/unified_q/score_only.py");
  chk(/def closed_only\(sub, g\)/.test(SC) && /sub = closed_only\(df\[df\.grp == g\], g\)/.test(SC) && /sub = closed_only\(df\["grp"\] == g\]|sub = closed_only\(df\[df\["grp"\] == g\], g\)/.test(SO), "채점일 = 마감한 날만(장 중 미완성 봉 제외 · GHA 지연 대비)", "★장 중 미완성 봉을 채점일로 쓸 수 있다★"); }
{ const SRC = R("src/index.js"), TU = R("trainer/unified_q/train_unified.py");
  chk(/if \(_canExec && sleeve\.hoursMarket\) \{\s*try \{ if \(\(await isMarketTradingDay\(DB, sleeve\.hoursMarket, env\)\) === false\) _canExec = false;/.test(SRC), "본장 슬리브(국채·원자재 ETF)는 휴장일에 주문하지 않는다", "★국채 슬리브가 휴장일에도 주문한다★");
  chk(/지수에 없는 날 달력 보충/.test(TU), "지수 봉이 빠진 날도 종목 과반이면 달력에 넣는다", "★지수 끝날 누락 시 그 날 전 종목이 빠진다★"); }
{ const SRC = R("src/index.js"), W = R(".github/workflows/unified-q.yml");   // [V33.994] 채점일 되감기 금지 · 밀린 시장만 채점
  const f = new Function(grab("uqKeepPrev") + "\nreturn uqKeepPrev;")(), n = Date.parse("2026-12-24T16:00:00Z");
  chk(f({ day: "2026-12-24" }, "2026-12-23", n) && !f({ day: "2026-12-23" }, "2026-12-24", n) && !f({ day: "2026-12-24" }, "2026-12-24", n) && !f({ day: "2027-01-05" }, "2026-12-24", n) && !f(null, "2026-12-24", n), "더 옛 채점은 새 채점을 못 덮는다(같은 날·미래 날짜는 덮는다)", "★채점일이 되감긴다★");
  chk((SRC.match(/uqKeepPrev\(pm, m\.day, now\)/g) || []).length === 2, "종합·통합 두 저장 경로 모두 적용", "★저장 경로 하나가 빠졌다★");
  chk(/cron: "23 \*\/3 \* \* \*"/.test(W) && /needs\.due\.outputs\.due == '1'/.test(W), "3시간마다 확인하고 밀린 시장이 있을 때만 채점", "★채점 예약 관문이 빠졌다★"); }
{ const SRC = R("src/index.js"), U = JSON.parse(R("trainer/unified_q/universe.json")), FD = R("trainer/unified_q/fetch_data.py"), SC = R("trainer/composite/score_composite.py");   // [V33.1032] 전 종목 채점
  const list = (n) => { const i = SRC.indexOf("const " + n + " "); let t = SRC.slice(i, i + 40000).replace(/\/\/.*/g, "").replace(/\/\*[\s\S]*?\*\//g, ""); t = t.slice(0, t.indexOf("]")); return [...new Set([...t.matchAll(/"([A-Z0-9.\-]+)"/g)].map((m) => m[1]))]; };
  for (const [g, n] of [["us", "DEFAULT_US"], ["kr", "DEFAULT_KR"], ["jp", "JP_TOPIX500"], ["cn", "CN_SSE500"]]) {
    const A = list(n).map((x) => /^(jp|cn)$/.test(g) ? x + (g === "jp" ? ".T" : ".SS") : x), B = U[g].concat(U["etf_" + g] || []), a = new Set(A), b = new Set(B), d = A.filter((x) => !b.has(x)).concat(B.filter((x) => !a.has(x)));
    chk(A.length > 400 && !d.length && b.size === B.length, "채점 명단 = 사이트 명단(" + g + " " + B.length + ")", "★" + g + " 채점 명단이 사이트와 다르다(" + d.length + "): " + d.slice(0, 6) + "★"); }
  chk(!/\[:N\[/.test(FD) && /MIN_BARS", "21"/.test(FD) && /YEARS", "6"/.test(FD), "채점 상한 없음 · 21봉부터 · 6년(10년과 같은 피처)", "★채점 상한이 되살아났거나 기간이 6년 미만★");
  chk(/def no_buy\(bars\)/.test(FD) && !/BUY_BARS/.test(FD) && /> LOT_CASH\[g\]: out\.add/.test(FD) && /if s not in NB\]\[:k\]/.test(SC), "ETF(인버스 포함)·100주를 못 사는 종목만 매수 목록 제외 · 상장일 조건 없음(사용자 1/1)", "★매수 제외 조건이 바뀌었다★"); }
{ const SRC = R("src/index.js"), F = new Function("_num", grab("compWeights") + grab("compPlan") + grab("compMult") + grab("compAdjQty") + "\nreturn { compWeights, compPlan, compMult, compAdjQty };")((v, d) => (typeof v === "number" && isFinite(v) ? v : d));   // [V33.999] 교체일 비중 맞춤 · [V33.1057] 유동 비중
  const near = (a, b) => Math.abs(a - b) < 1e-5, sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), B = (n) => Array.from({ length: n }, (_, i) => ({ s: "S" + i }));
  // 연구(wt57) 참고 구현의 시험 값과 같아야 한다
  const sc = { S0: .999, S1: .997, S2: .995, S3: .99, S4: .985 }, w1 = F.compWeights({ buy: B(5), scores: sc, exposure: 1, vol: { S0: .02, S1: .03, S2: .015, S3: .04, S4: .025 } }, Object.keys(sc)), w2 = F.compWeights({ buy: B(5), scores: sc, exposure: 1, vol: { S0: .02, S1: .0005, S2: .02, S3: .02, S4: .06 } }, Object.keys(sc)), w3 = F.compWeights({ buy: B(5), scores: sc, exposure: 1, vol: { S0: .05, S1: .04, S3: .03, S4: .06 } }, Object.keys(sc));
  chk(near(w1.S0, .285644) && near(w1.S4, .129703) && near(w2.S1, .318182) && near(w3.S2, .195238) && near(sum(w1), 1) && near(sum(F.compWeights({ buy: B(5), scores: sc, exposure: .8 }, ["S0", "S1", "S2"])), .48), "종목별 유동 비중 = 연구 구현과 같음 · 상한 없음 · 자료 없으면 고르게 · 빈 자리는 현금", "★유동 비중 계산★");
  chk(F.compMult(-.3, 0) === 1 && near(F.compMult(-.1, .480625), .804) && near(F.compMult(-.2, .672875), .568) && F.compMult(0, 1) === .65 && near(F.compMult(-.5, 1), .3) && F.compMult(-.2, undefined) === 1, "낙폭 × 시황 배수: 시장이 편하면 물려 있어도 1 · 바닥 0.3 · 자료 없으면 1", "★시황 배수 계산★");
  const m = { buy: [{ s: "D" }, { s: "A" }, { s: "N" }], exposure: 0.6, scores: { A: 0.9, B: 0.8, C: 0.7, D: 0.95, N: 0.85 } }, L = F.compPlan(m, ["A", "B", "C", "D"], true), P2 = F.compPlan(m, ["A", "C"], true);
  chk(L.adj.map((x) => x.s).join("") === "DABC" && L.adj[3].w === 0 && !L.pend.length && near(L.adj.reduce((a, x) => a + x.w, 0), .6) && P2.pend.map((x) => x.s).join() === "D" && near(P2.adj.concat(P2.pend).reduce((a, x) => a + x.w, 0), .6) && !F.compPlan(m, ["A"], false).pend.length, "교체 계획: 빈 자리만 새로 · 정원 초과는 순위 낮은 쪽부터 0 · 비중 합 = 노출", "★교체 계획★");
  chk(F.compAdjQty(100, 10, 100000, 0.05, 1) === 400 && F.compAdjQty(900, 10, 100000, 0.05, 1) === -400 && F.compAdjQty(450, 10, 100000, 0.05, 1) === 0 && F.compAdjQty(900, 10, 100000, 0, 1) === -900 && F.compAdjQty(950, 10, 100000, 0.0533, 100) === -400 && F.compAdjQty(100, 0, 100000, 0.05, 1) === 0, "수량 차이: 늘림·줄임·15% 안쪽 그대로·정리·100주 단위·시세 없음", "★비중 수량 계산★");
  chk(/await _adj\(false\);[\s\S]{0,200}Array\.isArray\(S\.pend\)/.test(SRC) && /await _adj\(true\);/.test(SRC) && /adj\(false\);\s*S\.last\.comp = true/.test(SRC), "줄이기 → 새 매수 → 늘리기 순서(미·한·중)", "★비중 맞춤 순서★"); }
{ const SRC = R("src/index.js"), SC = R("trainer/composite/score_composite.py"), F = new Function("_num", ["compWeights", "compPlan", "compKeep", "pbEnd", "pbProt", "pbPend", "pbText", "pbClean"].map(grab).join("\n") + "\nreturn { compPlan, compKeep, pbEnd, pbProt, pbPend, pbText, pbClean };")((v, d) => (typeof v === "number" && isFinite(v) ? v : d));   // [V33.1067] AI 순위 + 매매법 결합
  const sc = {}; for (let i = 0; i < 40; i++) sc["S" + i] = 1 - i / 40; const pb = F.pbClean({ on: true, edge: 3, days: 252, tilt: 1.25, names: { P6: ["급락 되돌림", "x", 20] }, pick: { S5: { pb: ["P6"], hold: 20, ago: 1, rank: 6, q: .9 }, S3: { pb: ["P6"], hold: 20, ago: 0, rank: 4, q: .9 } } });
  const m = { day: "2027-01-04", exposure: 1, scores: sc, buy: ["S0", "S1", "S2", "S3"].map((s) => ({ s, q: 1 })) }, on = { ...m, pb }, off = { ...m, pb: { ...pb, on: false } }, J = JSON.stringify, sum = (L) => L.adj.concat(L.pend).reduce((a, x) => a + x.w, 0), ids = (L) => L.pend.map((x) => x.s).join();
  const H = ["S0", "S30"], S = { prot: { S30: { u: "2027-01-20", pb: ["P6"] } } };
  chk(J(F.compPlan(off, H, true, S.prot)) === J(F.compPlan(m, H, true)) && ids(F.compPlan(m, ["S0"], true)) === "S1,S2,S3" && J(F.pbProt(off, { prot: { S0: { u: "2099-01-01" } } }, H, "2027-01-05")) === "{}", "결합 끔 = 지금 방식과 완전히 같다", "★결합이 꺼졌는데 매매가 바뀐다★");
  const L = F.compPlan(on, ["S0"], true, {}), w = Object.fromEntries(L.adj.concat(L.pend).map((x) => [x.s, x.w])), W0 = Object.fromEntries(((x) => x.adj.concat(x.pend))(F.compPlan({ ...m, buy: ["S3", "S5", "S1", "S9"].map((s) => ({ s })) }, ["S0"], true)).map((x) => [x.s, x.w]));
  chk(ids(L) === "S3,S5,S1" && Math.abs(sum(L) - 1) < 1e-9 && Math.abs(w.S3 / w.S0 - 1.25 * W0.S3 / W0.S0) < 1e-9 && L.pend[0].pb[0] === "P6" && !L.pend[2].pb, "신호 종목을 빈 자리에 먼저 · 비중 ×1.25 뒤 합은 그대로", "★결합 매수 순서·비중★");
  const T = F.compPlan(on, ["S0", "S1", "S2", "S4", "S30"], true, S.prot); chk(T.adj[0].s === "S30" && T.adj[0].w > 0 && T.adj.find((x) => x.s === "S4").w === 0, "정원이 넘쳐도 보유일 안 끝난 신호 종목은 남긴다", "★보유일 보호★");
  const Q = { prot: {} }; F.pbProt(on, Q, ["S5", "S0"], "2027-01-05"); F.pbPend(on, Q, [{ s: "S3" }], "2027-01-05"); const a = J(Q.prot); F.pbProt(on, Q, ["S5", "S3"], "2027-01-06"); const b = Q.prot.S3 && !Q.prot.S3.n; F.pbProt(on, Q, ["S5", "S3"], "2027-02-10");
  chk(F.pbEnd("2027-01-08", 1) === "2027-01-11" && /"S5":\{"u":"2027-01-29"/.test(a) && /"S3":\{"u":"2027-02-02"/.test(a) && !/"S0"/.test(a) && b && !Object.keys(Q.prot).length, "보호 기간: 신호 뒤 보유일(평일) · 산 날부터 · 지나면 사라진다", "★보호 기간 계산★ " + a);
  const ln = grab("runCompositeLane"), as = grab("asiaStep"); chk(/!compKeep\(m, p\.symbol\) && !_safe\(p\.symbol\)/.test(ln) && /px <= stop \? "재난 손절"/.test(ln) && /!compKeep\(cp, s\) && !\(_prot\[s\]/.test(as) && /pb_hybrid\.replay\(/.test(SC) && /len\(st\["diff"\]\) >= 126 and sum\(st\["diff"\]\) > 0/.test(R("trainer/composite/pb_hybrid.py")), "−15% 손절이 보호보다 먼저 · 지난 1년 지금 방식을 이긴 시장만 켠다", "★결합 연결·스위치★"); }
{ const K = JSON.parse(R("public/pb-catalog.json")).s, PS = JSON.parse(R("trainer/composite/composite_recipe.json")).pb_stats, id = K.map((x) => x[0]), nm = new Set(K.map((x) => x[1]));   // [V33.1069] 매매법 도감 100종
  const bad = ["us", "kr", "jp", "cn"].flatMap((g) => id.filter((i) => !PS[g][i + "|-1"]).concat(Object.keys(PS[g]).map((k) => k.split("|")[0]).filter((i) => !id.includes(i))).map((i) => g + ":" + i));
  chk(id.length === 100 && new Set(id).size === 100 && nm.size === 100 && !bad.length && K.every((x) => x.length === 6 && x.slice(0, 5).every((v) => typeof v === "string" && v)), "도감 100종 · 이름 겹침 없음 · 네 시장 성적이 모두 있다", "★도감과 성적이 어긋난다(화면에서 줄이 조용히 사라진다)★ " + bad.slice(0, 5));
  chk(K.filter((x) => x[5] & 1).map((x) => x[1]).sort().join() === ["AI 순위 교체", "급락 되돌림", "마른 조정", "오름세 눌림", "저가권 마감"].sort().join() && (R("src/index.js").match(/" · 매매법 AI 순위 교체"/g) || []).length === 2, "매수에 쓰는 매매법 5종 표시 = 실제 · 기본 매수도 매매법 이름으로 적는다", "★매수에 쓰는 매매법 표시가 실제와 다르다★"); }
{ const SRC = R("src/index.js"), F = new Function(SRC.match(/const POLICY = [^\n]*/)[0] + "\n" + grab("polMode") + "\n" + grab("polMark") + "\nreturn { POLICY, polMode, polMark };")();   // [V33.1003] AI 주식 : 지수 ETF 연속 비중
  const w = [-0.6, -0.3, 0, 0.1, 0.4].map((h) => F.polMode("us", { h }).ai);
  chk(w.every((x, i) => !i || x > w[i - 1]) && Math.abs(w[2] - 0.75) < 1e-9 && Math.abs(F.polMode("us", {}).ai - 0.7653) < 1e-3 && Math.abs(F.polMode("kr", {}).ai - 0.7936) < 1e-3 && F.polMode("us", { h: NaN }).ai > 0.7 && Math.abs(F.polMode("kr", { h: 0.2 }).ai + F.polMode("kr", { h: 0.2 }).etf - 1) < 1e-9, "비중이 AI−ETF 성적에 따라 끊김 없이 움직인다(중심 75%)", "★연속 비중 계산★");
  const Q = { h: 0 }; F.polMark(Q, "us", "2026-12-28", { A: [10, 100], B: [5, 200] }, 500); const again = F.polMark(Q, "us", "2026-12-28", { A: [1, 1] }, 1); F.polMark(Q, "us", "2026-12-29", { A: [99, 110], C: [1, 7] }, 505);
  chk(!again && Q.n === 1 && Math.abs(Q.h - Math.log(1.1 / 1.01)) < 1e-5 && !F.polMark(Q, "us", "2026-12-30", {}, 500), "하루 한 번 · 어제 수량으로 잰 AI 묶음 수익 − ETF", "★비중 기록 계산★");
  const ln = grab("runCompositeLane"); chk(!F.POLICY.core.jp && !F.POLICY.core.cn && /S\.coreW \* brakeMult/.test(ln) && ln.indexOf("await _adj(true);") < ln.indexOf("await _coreAdj(true);") && /S\.fd !== localDateStr\(market\)/.test(ln) && /held\.strategy === "core"\) continue;/.test(SRC) && (SRC.match(/isCore: true/g) || []).length === 1, "매일 다시 보고 · 시황 배수 · AI 주문 뒤 ETF · 다른 청산 제외 · 이 차선만 산다", "★지수 ETF 차선 배선★"); }
{ const SRC = R("src/index.js"), W = R(".github/workflows/unified-q.yml"), RC = JSON.parse(R("trainer/judge/recipe.json")), UI = R("public/ai-perf.js"), A = SRC.indexOf('path === "/api/uq-judge" && request.method === "GET"'), B = SRC.indexOf('path === "/api/uq-judge" && request.method === "POST"');   // [V33.1005] 운/실력 매일 판정
  chk(RC.cut >= 0.87 && RC.prior <= 0.25 && RC.min_days >= 20, "판정 문턱 0.87 · 사전확률 25% 이하 · 20일 미만은 기록 부족", "★운/실력 판정 문턱을 풀었다(거짓 양성 5% 시험을 다시 해야 한다)★");
  chk(A > 0 && B > A && /state"\) === "1"\) \{\s*const au = _trainAuthed\(\); if \(!au\.ok\)/.test(SRC.slice(A, A + 400)) && /_trainAuthed\(\); if \(!au\.ok\)/.test(SRC.slice(B, B + 200)), "판정 상태 읽기·쓰기는 학습 키로만", "★판정 상태가 공개돼 있다★");
  chk(/name: 운\/실력 판정\n\s*continue-on-error: true/.test(W) && W.indexOf("judge_run.py") > W.indexOf("comp_upload.py") && !/uq_judge|uq-judge/.test(grab("runCompositeLane") + grab("compLoad") + grab("asiaStep")), "채점 뒤 하루 한 번 · 실패해도 매매와 무관 · 매매에 쓰지 않는다", "★판정이 채점·매매를 막을 수 있다★");
  chk(/uq_judge\.js/.test(UI) && /o\.n < 20/.test(UI), "성능 탭이 판정을 보여 주고 짧은 기록은 '모름' 으로", "★성능 탭 판정 표시★"); }
{ const f = new Function(grab("uqShadowAdd") + "\nreturn uqShadowAdd;")(), H = {}, L = ["A", "B"], SC = R("trainer/composite/score_composite.py");   // [V33.1002] 비교 기록(실전 vs 장기 뺀 순위)
  chk(f(H, { us: { day: "2026-12-28", k: 15, c1: L, v1: L } }) && !f(H, { us: { day: "2026-12-24", k: 15, c1: ["Z"], v1: L } }) && Object.keys(H.us).length === 1 && !f(H, { kr: { day: "2026-12-28", c1: [], v1: L } }), "비교 기록은 날마다 쌓고 지난 날은 못 고친다", "★비교 기록★");
  const LR = JSON.parse(R("trainer/composite/c1/long_recipe.json")), C1 = JSON.parse(R("trainer/composite/c1/c1_recipe.json"));   // [V33.1065] V1 + 장기(사용자 2027-01-02)
  chk(["us", "kr", "jp", "cn"].every((g) => LR.cal[g].q.length === 21 && LR.cal[g].p.length === 21 && LR.cal[g].e5.length === 21) && Object.values(C1.heads).every((x) => existsSync(new URL("../trainer/composite/c1/" + x, import.meta.url))) && C1.combine.w_v1 === 1 && C1.combine.w_long === 1, "장기 머리 5개 · 보정표 네 시장 · V1 과 1:1", "★장기 판단 파일★");
  chk(/lon = False/.test(SC) && SC.indexOf('"v1": [s for s in q.sort_values') < SC.indexOf('q = pd.Series(c1).reindex(q.index)') && /뉴스 지수 없음/.test(SC) && SC.indexOf('C = recL["cal"][g]; lon = True') < SC.indexOf("pwin = np.interp"), "장기 실패·뉴스 빈칸이면 그 시장은 V1 순위·V1 보정표 · 비교용 V1 순위는 먼저 기록", "★장기 실패 때 되돌림이 없다★");
  chk(!/score_v2|rec2/.test(SC) && !existsSync(new URL("../trainer/composite/score_v2.py", import.meta.url)) && !/uqShadow|shadow_c1/.test(grab("runCompositeLane") + grab("compLoad") + grab("asiaStep")), "2세대 AI 삭제 · 비교 기록은 매매 차선이 읽지 않는다", "★지운 2세대가 남았다★"); }
console.log(fails === 0 ? "\n✓ 종합 판단 AI 실전 계약 통과" : "\n✗ " + fails + "건 실패");
{ /* [V33.1047] 채점을 못 읽으면 직전 결과를 쓰고, 그래도 없으면 다른 엔진의 신규 매수를 풀지 않는다 */
  const mk = new Function("_bigR2", "let __compMem = { at: 0, v: null };\n" + S.match(/const COMP = \{[^\n]*\};/)[0] + "\nasync " + grab("compLoad") + grab("compBlocks") + "\nreturn { compLoad, compBlocks, old: () => { __compMem.at = 0; } };")(() => null);
  const good = { MODELS: { get: async () => ({ text: async () => JSON.stringify(M) }) } }, bad = { MODELS: { get: async () => { throw new Error("R2"); } } };
  await mk.compLoad(good); mk.old(); const v = await mk.compLoad(bad);
  chk(v && v.markets.us.policy === "switch", "읽기 실패 땐 직전 채점을 그대로 쓴다", "★읽기 한 번 실패로 채점이 사라진다★");
  chk(mk.compBlocks(null, "us") && mk.compBlocks(M, "us") && mk.compBlocks({ markets: { kr: { policy: "switch", day: "2026-01-01" } } }, "kr") && !mk.compBlocks({ markets: { us: { policy: "shadow" } } }, "us"), "채점 없음·묵음이어도 옛 엔진 신규 매수는 막는다(switch 아닌 시장만 연다)", "★채점이 비면 옛 엔진 매수가 풀린다★"); }
{ const { execFileSync } = await import("node:child_process");   // 휴장일은 '밀린 채점' 이 아니다
  const o = execFileSync("python3", ["-B", "-c", `import sys,datetime as d
sys.path.insert(0,"tools/gha")
import uq_due as u
z=d.timezone.utc;ms=lambda *a:int(d.datetime(*a,tzinfo=z).timestamp()*1000)
j={"scoredAt":ms(2026,12,30,23,50),"markets":{g:{"day":"2026-12-30"} for g in u.CLOSE}}
print(len(u.due(j,d.datetime(2026,12,31,6,50,tzinfo=z))),[x[:2] for x in u.due(j,d.datetime(2026,12,31,9,23,tzinfo=z))],str(u.last_close("cn",d.datetime(2027,2,14,12,tzinfo=z)).date()),str(u.last_close("kr",d.datetime(2027,2,5,9,tzinfo=z)).date()))`], { cwd: new URL(`..`, import.meta.url), encoding: "utf8" }).trim();
  chk(o === "0 ['cn'] 2027-02-04 2027-02-05", "휴장일 채점 헛돌림 없음(12/31 한·일 휴장 · 중국만 · 춘절 전 마지막 거래일)", "★휴장일 판정 " + o + "★"); }
process.exit(fails ? 1 : 0);
