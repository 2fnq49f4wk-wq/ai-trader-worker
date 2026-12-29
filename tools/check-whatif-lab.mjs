// [V33.948] What-if 연구실 계약 — 계산은 화면 · 서버는 일봉 사본(swr 6시간)만 · MY 탭 · 개인별 저장 · 회귀가 맞는 β 를 찾는다
import { readFileSync } from "node:fs";
import vm from "node:vm";
let f = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) f++; };
const S = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const J = readFileSync(new URL("../public/whatif-lab.js", import.meta.url), "utf8");
const M = readFileSync(new URL("../public/mine.js", import.meta.url), "utf8");
const H = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
ok(/if \(path === "\/api\/wi-hist"\)/.test(S) && /swrJson\("wih:" \+ sym, 6 \* 3600000, 48 \* 3600000/.test(S), "서버: /api/wi-hist = swrJson 6시간(같은 종목은 사람 수와 무관)");
ok(!/\/api\/whatif/.test(J) && /\/api\/wi-hist/.test(J) && /HTTL = 6 \* 3600000/.test(J), "화면: 옛 서버 계산(/api/whatif) 안 씀 · 받은 사본 기기 6시간");
ok(/whatif: "What-if"/.test(M) && /window\.luxWI\.mount\(\$\("wiLab"\)\)/.test(M) && /wiSave: function/.test(M), "MY 탭 'What-if' · 개인 저장(프로필 1행)");
ok(/o\.wi = luxWiClean\(b\.wi\)/.test(S) && /function luxWiClean/.test(S), "서버: 시나리오 모양 검사");
ok(/if\(id === 'whatif'\)\{ id = 'mine';/.test(H) && /<script src="\/whatif-lab\.js\?v=[\d.]+" defer><\/script>/.test(H), "옛 WHAT-IF 메뉴 → MY What-if");
ok(/@media \(max-width:760px\)\{\.wil \.gc\{-webkit-backdrop-filter:none/.test(J) && /minmax\(min\(100%,/.test(J), "폰: 흐림 끔 · 칸은 100% 안으로(잘림 없음)");
{ // [V33.1029] 영어: 변수·숫자가 끼어드는 문장은 L(한,영) · 계산 버튼은 거래 줄 30px 규칙에 안 눌림
  const C = readFileSync(new URL("../public/lux-glass2.css", import.meta.url), "utf8");
  ok(/L\("1주", "1 week"\)/.test(J) && (J.match(/^    \w+: \{ s: "[^"]+", n: L\(/gm) || []).length === 12, "영어: 기간·변수 12개 이름에 영어 짝");
  ok(/\.wil \.row \.go\.go\.go\{min-height:46px!important/.test(C), "계산 버튼 높이 46px 유지");
}
// 계산 검증: y 수익 = 2 × x 수익 + 잡음 → β ≈ 2 · 바구니 = 같은 종목 둘이면 같은 β
const sb = { window: {}, document: { getElementById: () => null, documentElement: { getAttribute: () => "light" } }, localStorage: { getItem: () => null, setItem() {} }, fetch: () => Promise.reject(new Error("no")), console };
sb.window = sb; vm.createContext(sb);
vm.runInContext(J.replace('W.luxWI = {', 'W.__wiT = { shockModel: shockModel, basketSeries: basketSeries, buyHold: buyHold }; W.luxWI = {'), sb);
const T = sb.__wiT; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const x = { m: {} }, y = { m: {} }; let px = 100, py = 50;
for (let d = 0; d < 520; d++) { const rx = rnd() * 0.02; px *= 1 + rx; py *= 1 + 2 * rx + rnd() * 0.004; x.m[20000 + d] = px; y.m[20000 + d] = py; }
// 변수 키를 % 변수(spx)로
const R = T.shockModel(y, [x], [["spx", 5]], 5);
ok(R && Math.abs(R.all.b[0] - 2) < 0.15 && R.all.r2 > 0.9, "회귀 β≈2 찾음(" + (R && R.all.b[0].toFixed(3)) + " · R² " + (R && R.all.r2.toFixed(2)) + ")");
ok(R && R.final > 7 && R.final < 13 && R.lo90 < R.final && R.hi90 > R.final, "S&P +5% → 약 +10% · 범위가 예상을 감싼다(" + (R && R.final.toFixed(2)) + ")");
const z = { m: {} }; let pz = 80; for (let d = 0; d < 520; d++) { pz *= 1 + rnd() * 0.03; z.m[20000 + d] = pz; }
const RW = T.shockModel(z, [x], [["spx", 5]], 21);
ok(RW && RW.weak && Math.abs(RW.final - RW.all.a) < Math.abs(RW.all.b[0] * 5) + 0.01 && R && !R.weak, "[V33.949] 관계없는 변수 = 약함 표시 · β 축소(설명력 " + (RW && (RW.all.r2 * 100).toFixed(1)) + "%)");
const B = T.basketSeries([{ s: "A", w: 1, h: y }, { s: "B", w: 1, h: y }]); const R2 = B && T.shockModel(B, [x], [["spx", 5]], 5);
ok(R2 && Math.abs(R2.all.b[0] - R.all.b[0]) < 0.05, "바구니(같은 종목 둘) = 같은 β");
const BH = T.buyHold([{ s: "A", w: 1, h: y }], x, 12, 1000000, false), BD = T.buyHold([{ s: "A", w: 1, h: y }], x, 12, 1000000, true);
ok(BH && isFinite(BH.buy.ret) && BH.buy.mdd <= 0 && Math.abs(BH.buy.paid - 1000000) < 1 && BD && Math.abs(BD.buy.paid - 1000000) < 1, "그때 샀다면: 한 번에·매달 모두 넣은 돈 그대로 · 낙폭 ≤ 0");
console.log(f ? "\nWhat-if 연구실 계약 위반 " + f + "건" : "✓ What-if 연구실 계약 통과"); process.exit(f ? 1 : 0);
