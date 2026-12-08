// [V33.946] AI 주식 비중 쪼그라듦 방지 — ① 사슬 끝 최소 비중 ② 자투리 반 자리 ③ 패닉 때 방어형 면제
import { readFileSync } from "node:fs";
let f = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) f++; };
const S = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
ok(/const POS_MIN_W = 0\.035;\nconst POS_SLOT_SMALL_W = 0\.015;/.test(S), "최소 비중 3.5% · 자투리 1.5%");
const eb = S.indexOf("① 종목당 최소 비중(POS_MIN_W)"), ob = S.indexOf("const _ob = await obBuyCheck("), rk = S.indexOf("const _pre = await riskPreTradeCheck(");
const bk = S.indexOf('_szNote(signal, "베이즈켈리"');
ok(eb > bk && eb < ob && ob < rk, "바닥은 크기 배수 사슬(베이즈켈리) 뒤 · 위험 엔진·예산 앞");
ok(/signal\.bayes\.k < 0\.3/.test(S.slice(eb, ob)) && /strategy !== "hedge" && strategy !== "scalp"/.test(S.slice(eb, ob)), "진 차선·단타·헤지·시험·인버스 차선은 바닥 제외");
ok(/stratShare\.trendSlots \+= \(_nv\[key\] \/ _capS < POS_SLOT_SMALL_W\) \? 0\.5 : 1/.test(S) && /ctx\.openCounts\.trendSlots/.test(S), "MAXPOS: 자투리는 반 자리");
ok(/if \(_resil && sizeScale < 0\.85\) \{ sizeScale = 0\.85;/.test(S) && /if \(_rs2\) \{ _mcs = 0\.9;/.test(S), "패닉·거시 축소: 방어형 면제");
const a = S.indexOf("function luxPanicResilient"), b = S.indexOf("const SIZE_STOP_FLOOR_PCT");
const DEF = new Set(); const getSectorGroup = () => "TECH";
const fn = new Function("DEFENSIVE_SYMS", "getSectorGroup", S.slice(a, b) + "; return luxPanicResilient;")(new Set(["KO"]), getSectorGroup);
const calm = Array.from({ length: 30 }, (_, i) => 100 * (1 + 0.003 * Math.sin(i))), wild = Array.from({ length: 30 }, (_, i) => 100 * (1 + 0.05 * (i % 2)));
ok(fn("KO", [], "us", {}) && /저변동/.test(fn("ZZZ", calm, "us", {})) && fn("ZZZ", wild, "us", {}) === null, "방어형 판정: 방어 목록 · 저변동 예 · 고변동 아니오");
console.log(f ? "\n비중 바닥 계약 위반 " + f + "건" : "✓ 비중 바닥 계약 통과"); process.exit(f ? 1 : 0);
