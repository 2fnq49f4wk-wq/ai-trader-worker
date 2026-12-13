// [V33.969] 화면 크기 대응 — 아주 좁은 폰(≤340px · 폴드 바깥) 탭 한 줄 · 큰 화면(≥2200px) 본문 폭 채우기
import fs from "fs";
const C = fs.readFileSync("public/lux-glass2.css", "utf8");
let fail = 0; const chk = (c, ok, bad) => { console.log((c ? "  ok   " : "  FAIL ") + (c ? ok : bad)); if (!c) fail++; };
chk(/@media \(max-width:340px\)\{[\s\S]{0,400}#page-positions \.pz-tabs button\{flex:0 0 auto!important;white-space:nowrap/.test(C), "≤340px: 포지션 시장 탭 한 줄(글자 꺾임 없음)", "좁은 폰 탭 규칙 없음");
chk(/@media \(min-width:2200px\)\{ html body main\.content>\.page\{width:100%;max-width:min\(2240px/.test(C), "≥2200px: 본문이 칸을 채운다(내용 폭으로 줄지 않게 width:100%)", "큰 화면 폭 규칙 없음");
if (fail) { console.log("\n✗ " + fail + "건 실패"); process.exit(1); } console.log("\n✓ 화면 크기 대응 검사 통과");
