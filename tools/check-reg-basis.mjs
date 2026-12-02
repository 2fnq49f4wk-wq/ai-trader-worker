// [V33.909] 등락 기준 일치 계약 — 사용자 12/2 "초보자 순위가 전문가 맵이랑 다르다".
// 서버는 장전·장후에 price·dayPct 를 시간외 값으로 덮어 보낸다(applyDisplayOverMarket · 정규장은 regPrice·regPct 에 보존).
// 맵 1D·TOP MOVERS·지수는 정규장 기준이다. 순위·집계(상승/하락 수·시장 분위기)는 반드시 같은 정규장 기준을 쓴다.
import { readFileSync } from "node:fs";
let bad = 0;
const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) bad++; };
const ez = readFileSync("public/easy-dash.js", "utf8");
const helper = ez.match(/function DP\(o\) \{[^\n]*\}/);
ok(!!helper && /regPct/.test(helper[0]), "초보 화면 DP() = regPct 우선");
ok(/function PX\(o\) \{[^\n]*regPrice/.test(ez), "초보 화면 PX() = regPrice 우선(가격과 등락 같은 기준)");
const raw = ez.replace(helper ? helper[0] : "", "").match(/\b[A-Za-z_$][\w$]*\.dayPct\b/g) || [];
ok(raw.length === 0, "초보 화면에 dayPct 직접 읽기 없음 — 모두 DP() (" + raw.length + "곳)");
ok(/평소 " \+ r\.toFixed\(1\) \+ "배"/.test(ez), "거래량 탭에 '평소 N배'(맵 거래량 20日比 와 같은 값)");
const ol = readFileSync("public/outlook.js", "utf8");
ok(/var _rp = typeof x\.regPct === "number"/.test(ol) && /var _rp1 = typeof x\.regPct === "number"/.test(ol), "시장 전망 상승/하락 집계 = 정규장");
const ih = readFileSync("public/index.html", "utf8");
ok(/var _rp = \(q && typeof q\.regPct === 'number'\)[\s\S]{0,400}if \(_rp > 0\) adv\+\+/.test(ih), "대시보드 상승/하락 종목 수 = 정규장");
ok(/'1d':\s*\{[^\n]*regPct/.test(ih), "맵 1D(정규장) = regPct");
const src = readFileSync("src/index.js", "utf8");
ok(/q\.regPrice = q\.price; q\.regPct = q\.dayPct;/.test(src), "서버가 시간외로 덮기 전에 정규장 값을 regPrice·regPct 로 보존");
// 돌연변이: 초보 화면에 dayPct 직접 읽기를 넣으면 잡는가
const mut = ez.replace("function DP(o)", "var zz = x.dayPct; function DP(o)");
ok(((mut.replace(helper ? helper[0] : "", "").match(/\b[A-Za-z_$][\w$]*\.dayPct\b/g) || []).length) > 0, "돌연변이(dayPct 직접 읽기)를 잡는다");
if (bad) { console.log("\n등락 기준 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 등락 기준(정규장) 계약 통과");
