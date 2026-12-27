/* [V33.991] 같은 범위에서 함수 이름을 변수가 덮어쓰는지 검사.
 * 사고: function _dtf(서식기) 를 뒤쪽 var _dtf = $('detailTf') 가 덮어 거래 기록의 시장 현지 날짜 계산이 매번 실패하고
 * 브라우저 시간으로 넘어갔다 — 미국 매도가 달력에서 하루 뒤 칸에 찍혔다(V33.450 부터). 문법 검사는 이것을 못 잡는다.
 * 인라인 스크립트의 들여쓰기 2칸 = 최상위 IIFE 범위. 의도한 재정의는 'X = ' 대입으로 쓴다(var 로 다시 선언하지 않는다). */
import { readFileSync } from "node:fs";
const html = readFileSync(process.argv[2] || "public/index.html", "utf8");
const bad = [];
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const fn = new Map(), base = html.slice(0, m.index).split("\n").length;
  const L = m[1].split("\n");
  L.forEach((l, i) => { const f = /^  (?:async )?function\s+([\w$]+)\s*\(/.exec(l); if (f) { if (fn.has(f[1])) bad.push(f[1] + " 함수 두 번 (" + fn.get(f[1]) + "·" + (base + i) + "행)"); fn.set(f[1], base + i); } });
  L.forEach((l, i) => { const v = /^  (?:var|let|const)\s+([\w$]+)\s*=/.exec(l); if (v && fn.has(v[1])) bad.push(v[1] + " — 함수 " + fn.get(v[1]) + "행을 변수 " + (base + i) + "행이 덮어쓴다"); });
}
if (bad.length) { console.error("✗ 이름 충돌:\n  " + bad.join("\n  ")); process.exit(1); }
console.log("✓ 최상위 함수·변수 이름 충돌 없음");
