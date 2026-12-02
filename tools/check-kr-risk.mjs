/* [V33.907] ★한국 손실 줄이기 3종이 실제 경로에 걸려 있는가★(사용자 12/2 승인 · KR_RISK 주석)
 *
 *   원장 6/3~12/1 한국(자본 1억): 손절 −1,236만(−6% 넘는 갭 손절 −799만) · 비용 −299만(회전 28배) ·
 *   미국 자투리($130~140)가 매매법 AI 시험 보유 6칸을 막음.
 *   ① 한국 회전 상한 ② ATR 갭 크기 상한 ③ 자투리(칸에서 빼기 · 정리 · 신규 금지) ④ 한국 장 시작 손절 대기.
 *   상수만 있고 배선이 빠지면 "고쳤다" 는 말만 남는다 — 이 게이트는 그 배선을 본다.
 */
import { readFileSync } from "node:fs";

let fail = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "✗ FAIL ") + m); if (!c) fail++; };
const src = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const obs = readFileSync(new URL("../public/playbook-observatory.js", import.meta.url), "utf8");

// ── 상수 ──────────────────────────────────────────────────────────────────
const kr = src.match(/const KR_RISK = \{([\s\S]*?)\};/);
ok(!!kr, "KR_RISK 상수가 있다");
if (kr) {
  const b = kr[1];
  const num = (k) => { const m = b.match(new RegExp(k + ":\\s*([0-9.]+)")); return m ? Number(m[1]) : NaN; };
  ok(num("turnoverCapX") === 3, "회전 상한 기본 3배");
  ok(num("turnoverDays") === 30, "회전 창 30일");
  ok(num("riskBudgetPct") > 0 && num("riskBudgetPct") <= 1, "갭 손실 예산 0~1% (" + num("riskBudgetPct") + "%)");
  ok(num("gapAtrMult") >= 1.5, "갭 가정 ≥ 1.5×ATR");
  ok(num("stubCapFrac") > 0 && num("stubCapFrac") <= 0.01, "자투리 문턱 ≤ 자본 1%");
  ok(num("openGraceMin") > 0 && num("openGraceMin") <= 10, "장 시작 손절 대기 1~10분");
  ok(/turnoverTtlMs:\s*15 \* 60000/.test(b), "회전 합계는 15분마다만 원장에서 다시 센다(사이클마다 D1 훑지 않음)");
}
ok(/krTurnoverCapX: 3,/.test(src), "cfg 키 krTurnoverCapX(기본 3) — DEFAULT_CFG");
ok(/_num\(cfg && cfg\.krTurnoverCapX, KR_RISK\.turnoverCapX\)/.test(src), "회전 상한은 cfg.krTurnoverCapX 를 읽는다");

// ── ① 회전 상한: executeBuy 앞쪽 · 한국만 · 헤지 제외 ───────────────────────
const eb0 = src.indexOf("async function executeBuy(DB, market, symbol, strategy, qty, price, signal, dailyAtr, cfg, cash, opts) {");
const eb1 = src.indexOf("\nasync function executeSell(", eb0);
const EB = src.slice(eb0, eb1 > eb0 ? eb1 : eb0 + 40000);
ok(eb0 > 0, "executeBuy 를 찾았다");
{
  const i = EB.indexOf("krTurnoverGet(DB, cfg, false)");
  ok(i > 0, "① executeBuy 가 krTurnoverGet 을 부른다");
  ok(i > 0 && i < EB.indexOf("perfGateCheck"), "① 회전 상한이 실적 관문보다 먼저(막힐 매수에 일을 안 한다)");
  const pre = EB.slice(Math.max(0, i - 300), i);
  ok(/market === "kr" && strategy !== "hedge"/.test(pre), "① 한국만 · 헤지/인버스 차선 제외");
  ok(/if \(_kt && _kt\.blocked\)[\s\S]{0,300}return cash;/.test(EB), "① 막히면 매수하지 않는다(return cash)");
  ok(/if \(market === "kr" && __krTurn\) __krTurn\.used \+= gross;/.test(EB), "① 체결된 매수를 바로 더한다(15분 사이 넘침 방지)");
  const g = src.slice(src.indexOf("async function krTurnoverGet"), src.indexOf("async function krTurnoverGet") + 2000);
  ok(/SELECT SUM\(qty \* price\) AS s FROM trades WHERE ts > \? AND market = 'kr' AND side = 'BUY'/.test(g), "① 원장 합계는 ts 색인을 타는 SUM 1회");
  ok(/catch \(e\) \{ if \(__krTurn\) return __krTurn; return null; \}/.test(g), "① 원장 읽기 실패 = 막지 않는다");
}

// ── ② ATR 갭 크기 상한 · ③ 자투리 신규 금지: 마지막 수량에 ─────────────────
{
  const i = EB.indexOf("KR_RISK.gapAtrMult * dailyAtr");
  ok(i > 0, "② 손실/주 = max(진입−손절, 2×ATR)");
  ok(i > EB.indexOf("_omqStop = _new;") && i < EB.indexOf("const gross = price * qty;"), "② 모든 배수·OMNI-Q 넓은 손절 뒤, 체결 금액 계산 앞");
  ok(/_cap \* KR_RISK\.riskBudgetPct \/ 100 \/ _lps/.test(EB), "② 상한 = 자본 × 예산% ÷ 손실/주");
  ok(/if \(_qAtr < qty\)/.test(EB), "② 줄이기만 한다(기존 상한 유지)");
  ok(/dailyAtr > 0 && strategy !== "scalp"/.test(EB.slice(i - 900, i)), "② 단타(당일 청산)는 제외");
  ok(/qty \* price < _sm\)[\s\S]{0,300}return cash;/.test(EB), "③ 자투리 크기 신규 매수 거부");
}

// ── ③ 자투리: 칸 세기 · 정리 ───────────────────────────────────────────────
{
  ok(/__stubMin = stubMinNotional\(market, await mktRiskCapital\(DB, mcfg, market\)\);/.test(src), "③ 사이클마다 시장 자본으로 문턱 계산");
  ok(/if \(_num\(_p\.qty, 0\) \* _px >= __stubMin\) _n\+\+;[\s\S]{0,40}__srOpen = _n;/.test(src), "③ 매매법 AI 시험 보유 칸은 문턱 이상만 센다");
  const i = src.indexOf("\"STUB 자투리 정리 \"");
  ok(i > 0, "③ STUB 사유로 정리한다");
  const pre = src.slice(i - 400, i);
  ok(/!extSessMkt/.test(pre) && /stratName !== "hedge"/.test(pre), "③ 정규장에서만 · 헤지 제외");
  ok(i < src.indexOf("[SENTI-OVERRIDE] 치명악재 '\" + _ovr.kw"), "③ 보유 평가 루프 안(악재 청산 앞)");
}

// ── ④ 한국 장 시작 손절 대기 ───────────────────────────────────────────────
{
  const f = src.slice(src.indexOf("function krOpenStopDefer"), src.indexOf("function krOpenStopDefer") + 1200);
  ok(/market !== "kr"/.test(f), "④ 한국만");
  ok(/TIME-STOP\|SCALP-TIME/.test(f), "④ 시간 손절은 미루지 않는다");
  ok(/pnlPct <= -KR_RISK\.openHardPct\) return null/.test(f), "④ 재난 손실은 바로 판다");
  ok(/extSess === "pre"/.test(f) && /w\.regular\[0\] \+ KR_RISK\.openGraceMin/.test(f), "④ NXT 프리 · 정규장 첫 N분");
  ok(/const _kd = krOpenStopDefer\(market, sellDecision\.reason/.test(src), "④ 메인 매도 실행 앞에서 확인한다");
}

// ── 화면 · API ─────────────────────────────────────────────────────────────
{
  ok(/scalp: _scalp, krRisk: _krRisk,/.test(src), "/api/ai-mode 가 krRisk 를 낸다");
  ok(/krTurnover: _kt \? \{ used:/.test(src), "/api/ai-mode krTurnover {used, cap, blocked}");
  const am = src.slice(src.indexOf("let _krRisk = null;"), src.indexOf("let _krRisk = null;") + 1500);
  ok(!/FROM trades/.test(am), "/api/ai-mode 는 원장을 훑지 않는다(사이클이 남긴 1행만)");
  ok(/fetch\('\/api\/ai-mode'\)/.test(obs) && /function riskLine\(mk\)/.test(obs), "AI 자기 교정 칸이 위험 관문 줄을 그린다");
  ok(/위험 관문/.test(obs) && /30일 회전/.test(obs) && /자투리 문턱/.test(obs), "한글 이름표(위험 관문 · 30일 회전 · 자투리 문턱)");
}

if (fail) { console.error("\n한국 위험 3종 게이트 실패 " + fail + "건"); process.exit(1); }
console.log("\n한국 위험 3종(회전 상한 · ATR 갭 크기 · 자투리 · 장 시작 손절) 배선 확인");
