// [V33.956] 차트 익절·손절 박스 + 끌어서 조절 계약
import { readFileSync } from "node:fs";
let f = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) f++; };
const H = readFileSync(new URL("../public/index.html", import.meta.url), "utf8"), M = readFileSync(new URL("../public/mine.js", import.meta.url), "utf8");
ok(/boxFrom: entry, boxC: "rgba\(240,68,82,\.13\)", drag: keyTp/.test(M) && /boxFrom: entry, boxC: "rgba\(49,130,246,\.13\)", drag: keySl/.test(M), "mine.lines: 익절(빨강)·손절(파랑) 박스 + 끌기 키");
ok(/window\.__luxSheetPv = \(S\.tpOn && \(buy \|\| risk\)\)/.test(M) && /window\.__luxSheetSet = function \(kind, v\)/.test(M), "주문창 미리보기 · 차트 끌기 → 주문창 값");
ok(/function dragSet\(key, p\)/.test(M) && /익절가는 " \+ \(k\[0\] === "h" \? "현재가" : "예약가"\) \+ "보다 높아야/.test(M), "놓으면 검사 후 저장(익절 > 기준 · 손절 < 기준)");
ok(/class="pc-drag" data-dk="/.test(H) && /e\.target\.closest\('\.pc-drag'\)/.test(H) && /\}, true\);/.test(H), "차트: 끌기 손잡이 · 캡처 단계에서 팬보다 먼저");
ok(/_fr && _fr\.pmax > _fr\.pmin/.test(H) && /data-pmin="' \+ pmin/.test(H), "끄는 동안 가격 축 고정 · 화면→가격 변환 값 실음");
ok(/id="shCh" aria-label="포지션 차트/.test(M) && /S\._popped \? "" : " pop"/.test(M) && /@keyframes shPop/.test(M), "[V33.958] 매수·매도 누르면 주문창 맨 위에 포지션 차트가 튀어나온다");
ok(/손익비 " \+ rr\.toFixed\(2\)/.test(M) && /data-shd="' \+ k \+ '"/.test(M) && /S\.type = "lim"; S\.px = np;/.test(M), "[V33.958] 목표·손절·진입(매도가) 끌기 · 손익비 · 진입 끌면 예약");
ok(/#mineSheet \.shch\{position:relative;flex:none;min-height:228px/.test(M) && /touch-action:none/.test(M), "[V33.958] 차트 칸이 찌그러지지 않음 · 터치 끌기에서 스크롤 안 함");
ok(/var _hh = Math\.max\(18, 36 \* W/.test(H) && /addEventListener\('touchstart', function\(e\)\{ if \(e\.target && e\.target\.closest && e\.target\.closest\('\.pc-drag'\)\) e\.preventDefault\(\); \}, \{ passive: false \}\)/.test(H), "[V33.957] 상세 차트 손잡이 36px · 아이폰 세로 끌기 스크롤 막음");
console.log(f ? "\nTP/SL 차트 계약 위반 " + f + "건" : "✓ TP/SL 차트 계약 통과"); process.exit(f ? 1 : 0);
