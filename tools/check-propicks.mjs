/* [월간 포트폴리오 · 섀도] ProPicks 식 월간 바구니 — 정적 계약 검사.
 *
 *   사용자 승인(12/2): 2~3개월 ★섀도(기록만)★ · 별도 가상 현금 · 실전 장부(주문·현금·trades·positions)는 절대 건드리지 않는다.
 *   계산은 GitHub Actions 만(비용 0 · Modal 안 씀) · 워커는 저장·하루 한 번 평가만(새 크론 없음 · D1 쓰기 시장당 ≤1/일).
 *   여기서 보는 것:
 *     ① POST/GET /api/propicks 라우트 · POST 는 학습기와 같은 인증(_trainAuthed) · GET 은 swrJson 사본
 *     ② 섀도 함수들이 실전 매수·매도·장부 함수를 부르지 않는다(executeBuy/executeSell/trades/positions)
 *     ③ 하루 평가가 기존 1분 크론 안에서 돈다(새 크론 없음) · 하루 한 번 기억 · setState 1번
 *     ④ 워크플로 존재 · 무료 조건(공개 저장소) · 시간 상한 · Modal 안 씀 · 학습기 파일 존재
 *     ⑤ 화면 카드 · 정직한 주석(가상 백테스트 · 생존편향 · 수익 보장 아님)
 *     ⑥ 돌연변이 — 섀도 함수에 executeBuy 를 넣으면 ② 가 잡는지
 *     ⑦ 결합 모델(바구니 × 시장 노출 e · 나머지 현금) — 같은 행 · 같은 쓰기 · 앞날 자료 없음 · 정직한 화면
 */
import { readFileSync, existsSync } from "node:fs";

let fail = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "✗ FAIL ") + m); if (!c) fail++; };
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const src = rd("src/index.js");

function fnBody(s, sig) {
  const i = s.indexOf(sig);
  if (i < 0) return "";
  let k = s.indexOf("{", i), d = 0;
  for (let j = k; j < s.length; j++) {
    const c = s[j];
    if (c === "{") d++;
    else if (c === "}") { d--; if (d === 0) return s.slice(i, j + 1); }
  }
  return "";
}
const SHADOW_FNS = ["function ppClean(", "function ppRebalance(", "function ppValue(", "async function propicksDaily(", "async function propicksView("];
const FORBID = /\b(executeBuy|executeSell|execBuy|execSell|placeOrder|savePosition|upsertPosition|deletePosition|getPositions|computeCashFromTrades|applyCashflowToTWR)\s*\(|INSERT INTO (trades|positions)|UPDATE (trades|positions)|DELETE FROM (trades|positions)|"(twr|deposits|outflows|cash_ckpt):/;
function shadowClean(s) {
  const bad = [];
  for (const f of SHADOW_FNS) { const b = fnBody(s, f); if (!b) bad.push(f + " 없음"); else if (FORBID.test(b)) bad.push(f + " → " + b.match(FORBID)[0]); }
  const r = routeBody(s, 'if (path === "/api/propicks" && request.method === "POST")');
  if (!r) bad.push("POST 라우트 없음"); else if (FORBID.test(r)) bad.push("POST 라우트 → " + r.match(FORBID)[0]);
  return bad;
}
function routeBody(s, head) { const i = s.indexOf(head); return i < 0 ? "" : fnBody(s.slice(i), head); }

console.log("① 라우트");
const post = routeBody(src, 'if (path === "/api/propicks" && request.method === "POST")');
ok(!!post, "POST /api/propicks 라우트가 있다");
ok(/_trainAuthed\(\)/.test(post) && /au\.ok/.test(post), "POST 는 학습기 업로드와 같은 인증(_trainAuthed · TRAIN_KEY)");
ok(/setState\(env\.DB, _ppKey\(rec\.mkt\)/.test(post), "POST 는 propicks:<mkt> 한 행에 쓴다");
ok(/old\.asof === rec\.asof && body\.force !== true/.test(post), "같은 달(asof)은 다시 쓰지 않는다(force 만)");
ok(/rec\.sh = \(old && old\.sh\)/.test(post), "섀도 기록(sh)은 옛 행에서 이어 받는다(새 바구니가 성과를 지우지 않는다)");
ok(/getState\(env\.DB, _ppKey\(rec\.mkt\), null, true\)/.test(post), "옛 행은 엄격히 읽는다(못 읽으면 덮지 않는다)");
const get = routeBody(src, 'if (path === "/api/propicks") {');
ok(!!get && /swrJson\("propicks"/.test(get), "GET /api/propicks 는 swrJson 사본(사람 수와 무관)");
ok(/"propicks:" \+ mk/.test(src) && /const PROPICKS = \{/.test(src), "state 키 propicks:us · propicks:kr");
ok(/etf: Array\.from\(new Set\(Array\.from\(ETF_SYMBOLS\)/.test(src), "omni-bars-index 가 ETF 목록을 준다(바구니에서 ETF 제외)");

console.log("② 섀도는 실전 장부를 건드리지 않는다");
const bad = shadowClean(src);
ok(bad.length === 0, "섀도 함수·POST 라우트에 실전 매수/매도·장부·현금 함수가 없다" + (bad.length ? " — " + bad.join(" | ") : ""));

console.log("③ 하루 평가 — 기존 크론 · 하루 한 번 · 쓰기 1번");
const sched = fnBody(src, "async scheduled(event, env, ctx)");
ok(/propicksDaily\(env\)/.test(sched), "기존 1분 크론(scheduled) 안에서 부른다");
const wr = rd("wrangler.toml");
ok((wr.match(/crons\s*=\s*\[([^\]]*)\]/) || [, ""])[1].split(",").length === 1, "크론은 여전히 하나(새 크론 없음)");
const daily = fnBody(src, "async function propicksDaily(");
ok(/g\[mk\] === today/.test(daily) && /globalThis\.__ppDone/.test(daily), "하루 한 번 기억(시장별)");
ok((daily.match(/setState\(/g) || []).length === 1, "propicksDaily 의 D1 쓰기는 한 군데");
ok(/marketSessionNow\(mk, new Date\(\)\) === "REGULAR"\) continue/.test(daily) && /16 \* 60 \+ 30/.test(daily) && /do \{ d\.setUTCDate\(d\.getUTCDate\(\) - 1\); _gd\+\+; \} while \(\(d\.getUTCDay\(\) === 0 \|\| d\.getUTCDay\(\) === 6 \|\| getHolidaySet\(mk/.test(daily), "[V33.924] 정규장 끝난 뒤 16:30 이후 그날 몫 · 그 전·주말엔 직전 평일 몫 따라잡기(23시간 장 대비)");
ok(/String\(rec\.pend\.day \|\| ""\) < today/.test(daily), "진입은 업로드한 현지 날짜 ★다음★ 거래일 종가(선정 뒤 가격만)");

console.log("④ 워크플로 · 학습기(무료)");
const wfp = ".github/workflows/propicks-gha.yml";
ok(existsSync(new URL("../" + wfp, import.meta.url)), wfp + " 가 있다");
const wf = existsSync(new URL("../" + wfp, import.meta.url)) ? rd(wfp) : "";
ok(/schedule:/.test(wf) && /workflow_dispatch:/.test(wf), "예약 + 수동 실행");
ok(/cron: "40 22 2,3 \* \*"/.test(wf), "매달 2일(재시도 3일) 22:40Z");
ok(/!github\.event\.repository\.private/.test(wf), "공개 저장소일 때만(무료 러너)");
ok(/timeout-minutes:\s*(\d+)/.test(wf) && Number(wf.match(/timeout-minutes:\s*(\d+)/)[1]) <= 120, "시간 상한 ≤120분");
ok(!/modal (run|deploy)|MODAL_TOKEN|pip install[^\n]*\bmodal\b/i.test(wf), "Modal 을 부르지 않는다(modal run·deploy·토큰 없음)");
ok(/secrets\.TRAIN_KEY/.test(wf) && /propicks_gha\.py/.test(wf), "omni-q 와 같은 비밀(TRAIN_KEY)로 propicks_gha.py 실행");
const py = existsSync(new URL("../trainer/modal/propicks_gha.py", import.meta.url)) ? rd("trainer/modal/propicks_gha.py") : "";
ok(!!py, "trainer/modal/propicks_gha.py 가 있다");
ok(/\/api\/omni-bars-index/.test(py) && /_get_bars\(/.test(py), "가격은 기존 학습기 경로(/api/omni-bars-index · omni-bars)로 받는다");
ok(/"\/api\/propicks"/.test(py) && /x-train-key/.test(py), "POST /api/propicks · x-train-key");
ok(/N_PICK = \{"us": 20, "kr": 15\}/.test(py) && /CAP = 0\.08/.test(py) && /2 \* N/.test(py), "미 20 · 한 15 · 최대 8% · 2N 안이면 유지");
ok(/"surv": True/.test(py) && /def backtest\(/.test(py), "백테스트 + 생존편향 깃발");
ok(!/import modal|modal\./.test(py), "학습기는 Modal 을 쓰지 않는다");

console.log("⑤ 화면");
const html = rd("public/index.html");
ok(/<section id="ppObs"/.test(html), "두뇌 01 작동 화면에 #ppObs 자리");
const ws = rd("public/workspace-ui.js");
ok(/\/propicks-card\.js/.test(ws) && /IntersectionObserver/.test(ws), "가까워질 때만 /propicks-card.js 를 불러온다");
const card = existsSync(new URL("../public/propicks-card.js", import.meta.url)) ? rd("public/propicks-card.js") : "";
ok(/\/api\/propicks/.test(card) && /ProPicksCard/.test(card), "카드가 /api/propicks 를 읽는다");
ok(/생존편향/.test(card) && /가상 백테스트/.test(card) && /수익을 보장하지 않습니다/.test(card), "정직한 주석(가상 백테스트 · 생존편향 · 수익 보장 아님)");
ok(/모멘텀/.test(card) && /52주 고점/.test(card) && /낮은 변동성/.test(card), "고른 이유를 한글로(모멘텀 · 52주 고점 · 낮은 변동성)");
ok(/html\[data-theme="light"\] #ppObs/.test(card) && /html\.lg-on #ppObs/.test(card), "라이트 · 다크 · 유리 모드 스타일");
ok(!/method:\s*['"]POST/.test(card), "카드는 읽기만(POST 없음)");

console.log("⑥ 돌연변이 — 검사가 헛돌지 않는지");
{
  const mut = src.replace("const r = ppRebalance(sh, rec.picks, px, mk);", "const r = ppRebalance(sh, rec.picks, px, mk); await executeBuy(env.DB, 'us', 'AAPL', 1);");
  ok(mut !== src && shadowClean(mut).length > 0, "섀도 하루 평가에 executeBuy 를 넣으면 ② 가 잡는다");
  const mut2 = src.replace("rec.sh = (old && old.sh) || null;", "rec.sh = (old && old.sh) || null; await DB.prepare(\"INSERT INTO trades (x) VALUES (1)\");");
  ok(mut2 !== src && shadowClean(mut2).length > 0, "POST 라우트에 trades 쓰기를 넣으면 ② 가 잡는다");
}


console.log("⑦ 결합 모델(바구니 × 시장 노출 · 섀도)");
{
  const clean = fnBody(src, "function ppClean(");
  ok(/b\.cmb/.test(clean) && /e >= 0 && e <= 1/.test(clean), "ppClean 이 결합 노출 e 를 0~1 로만 받는다");
  ok(/rec\.sh2 = \(old && old\.sh2\)/.test(post), "POST 는 결합 섀도(sh2)도 옛 행에서 이어 받는다");
  ok(/x\.w \* e/.test(daily) && /ppRebalance\(sh2,/.test(daily), "결합 섀도 = 같은 종목 · 비중 × e · 나머지 현금");
  ok(/rec\.sh2 = sh2/.test(daily) && (daily.match(/setState\(/g) || []).length === 1, "결합 섀도도 같은 행 · 같은 쓰기 1번(D1 쓰기 늘지 않음)");
  const view = fnBody(src, "async function propicksView(");
  ok(/cmb: cmb/.test(view) && /view\(r\.sh2/.test(view), "/api/propicks 가 결합 노출·백테스트·섀도를 준다");
  ok(/EXPO = \{"vl": 63, "k": 1\.0, "floor": 0\.3, "sma": 200\}/.test(py), "학습기 노출 규칙(63일 변동성 · 200일선 · 바닥 30%) 고정 — 시장별로 맞추지 않는다");
  ok(/def expo_series\(/.test(py) && /ex\.get\(mshift\(d, -1\)\)/.test(py), "백테스트 노출은 전달 말 값(앞날 자료 없음)");
  ok(/COST\[mk\] \* abs\(e - /.test(py), "노출을 바꾼 만큼 비용을 뺀다");
  ok(/pay\["cmb"\]/.test(py) && /e_now = ex\.get\(form_m\)/.test(py), "지난 달 말 노출을 업로드한다");
  ok(/결합 모델/.test(card) && /mergeCurve/.test(card) && /var\(--p-good\)/.test(card), "화면: 결합 섀도 칸 · 곡선 · 설명");
  ok(/T\.sh < T\.shPP/.test(card) && /비교용으로만/.test(card), "화면: 결합이 백테스트상 못하면 그렇게 말한다(미국)");
  ok(/덜 먹습니다/.test(card), "화면: 대가(상승장 덜 먹음)를 적는다");
  const mut3 = src.replace("const r2 = ppRebalance(sh2,", "await executeBuy(env.DB, 'kr', '005930.KS', 1); const r2 = ppRebalance(sh2,");
  ok(mut3 !== src && shadowClean(mut3).length > 0, "결합 섀도 쪽에 executeBuy 를 넣어도 ② 가 잡는다");
}

console.log(fail ? `\n✗ ${fail}건 실패` : "\n월간 포트폴리오(섀도) 계약 통과");
process.exit(fail ? 1 : 0);
