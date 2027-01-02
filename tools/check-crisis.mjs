// [V33.1063] 위기 게이지 계약 — ① 자기 점수를 되먹지 않는다 ② 방어 배율은 한 번만 ③ 닫힌 장의 등락으로 뉴스를 확증하지 않는다
import fs from "node:fs";
const S = fs.readFileSync("src/index.js", "utf8"); let bad = 0;
const ok = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const fn = (n) => { const a = S.indexOf(n); let d = 0, i = S.indexOf(") {", a) + 2; const st = a; for (; i < S.length; i++) { if (S[i] === "{") d++; else if (S[i] === "}" && !--d) break; } return S.slice(st, i + 1); };
const run = async (mc, shut, q, heads) => {
  const st = { mkt_context: mc };
  const f = new Function("E", "with(E){ return (" + fn("async function _luxCrisisGauge(DB, opts)") + ") }")(new Proxy({
    getState: async (_, k, d) => st[k] !== undefined ? st[k] : d, setState: async (_, k, v) => { st[k] = v; }, log: async () => {}, fetchBudgetLeft: () => 50,
    fetchBatchQuotes: async () => q, _num: (v, d) => (typeof v === "number" && isFinite(v)) ? v : d, _clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    _luxWorldNews: async () => ({ headlines: heads, marketSenti: -0.6 }), _WNEWS_MAXAGE_H: 30, _GEO_STRONG: ["strike"], _GEO_MED: ["tension"], _GEO_HOTSPOT: ["iran"],
    _parseRss: () => [], fetch: async () => ({ ok: true, text: async () => "" }), _usRegularWithin: () => !shut }, { has: (t, k) => k in t }));
  return f({}, { force: true });
};
const Q = { "^VIX": { price: 17.7, dayPct: 3 }, "GC=F": { dayPct: 1.6 }, "CL=F": { dayPct: 5.6 }, "^GSPC": { dayPct: -0.9 } };
const H = Array.from({ length: 24 }, (_, i) => ({ title: "US strike on Iran site number " + "abcdefghijklmnopqrstuvwxyz"[i], pubTs: 1, ageH: 1 }));
const a = await run({ regime: "neutral", riskScore: 0 }, false, Q, H), b = await run({ regime: "risk_off", riskScore: 0, crisisLevel: "위기" }, false, Q, H);
ok(a && b && a.score === b.score, "게이지가 바꾼 국면(risk_off)을 다시 더하지 않는다: " + (a && a.score) + " = " + (b && b.score));
const c = await run({ regime: "risk_off", riskScore: -0.6 }, false, Q, H); ok(c.score === a.score + 15, "시장 점수가 정말 나쁘면 +15 는 그대로: " + c.score);
const d = await run({ regime: "neutral", riskScore: 0 }, true, Q, H); ok(d.score < a.score && d.stressFrac < 0.25 && d.level !== "위기", "장이 닫힌 날엔 지난 등락으로 확증하지 않는다: " + a.score + " → " + d.score);
const e = await run({ regime: "neutral", riskScore: 0 }, false, { "^VIX": { price: 32, dayPct: 25 }, "^GSPC": { dayPct: -3.2 } }, H); ok(e.level === "위기", "진짜 급락 + 분쟁은 여전히 위기: " + e.score);
/* 장 판정은 진짜 함수로 — 가짜 함수 시험은 숫자를 넘긴 오류를 못 봤다(1-2 실측: 토요일 69점) */
{ const g = (n) => { let i = S.indexOf("function " + n + "("), j = S.indexOf("{", S.indexOf(")", i)), d = 0; for (; j < S.length; j++) { if (S[j] === "{") d++; else if (S[j] === "}" && !--d) break; } return S.slice(i, j + 1); };
  const c = (n) => { const i = S.search(new RegExp("(const|let|var) " + n + " =")); let j = S.indexOf("=", i), d = 0; for (; j < S.length; j++) { if ("{[(".includes(S[j])) d++; else if ("}])".includes(S[j])) d--; else if (S[j] === ";" && !d) break; } return S.slice(i, j + 1); };
  let code = "", got = {}, r = null;
  const add = (n) => { if (got[n]) throw new Error("못 찾음 " + n); got[n] = 1; code += (S.includes("function " + n + "(") ? g(n) : c(n)) + "\n"; };
  add("_usRegularWithin"); add("getHolidaySet");   // 휴장 표는 try 안에서 불려 빠져도 오류가 안 보인다
  const T = [["2027-01-02T02:42:28Z", false, "토(휴일 다음)"], ["2027-01-03T12:00:00Z", false, "일"], ["2027-01-04T12:00:00Z", false, "월 개장 전"], ["2027-01-04T16:00:00Z", true, "월 장중"], ["2027-01-05T02:00:00Z", true, "월 밤(한국 아침)"], ["2027-01-05T14:00:00Z", true, "화 개장 직전"]];
  for (let k = 0; k < 40 && !r; k++) { try { const f = new Function(code + "getHolidaySet('us', 2027); return _usRegularWithin;")(); r = T.map((x) => f(18, Date.parse(x[0]))); } catch (e) { const m = /(\w+) is not defined/.exec(e.message); if (!m) throw e; add(m[1]); } }
  ok(r && T.every((x, i) => r[i] === x[1]), "미국 정규장 18시간 판정(실제 함수): " + T.map((x, i) => x[2] + "=" + (r && r[i])).join(" · ")); }
const src = fn("function computeInternalInstruction(context, cfg, extra)");
ok(/!\(mc && mc\.crisisLevel\)\) scale \*= cg\.defenseScale/.test(src), "방어 배율을 두 번 곱하지 않는다");
if (bad) { console.log("위기 게이지 계약 위반 " + bad + "건"); process.exit(1); } console.log("✓ 위기 게이지 계약 통과");
