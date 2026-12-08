// [V33.916] 성적 관문 열기(사용자 12/4 "관문 막아 논 거 전부 풀어서 실전매매 계속") — 열어도 위험 통제는 남아 있어야 한다.
import { readFileSync } from "node:fs";
const s = readFileSync("src/index.js", "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) bad++; };
const d = s.indexOf("const GATES_OPEN = "), f = s.indexOf("globalThis.__LUX_GATES_OPEN = GATES_OPEN;");
ok(d > 0 && f > d && f - d < 300, "스위치(GATES_OPEN)와 깃발 설정이 붙어 있다");
const firstUse = s.indexOf("(globalThis.__LUX_GATES_OPEN === true)");
ok(firstUse > f, "깃발은 쓰이기 전에 설정된다(모듈 맨 앞)");
ok(!/\bGATES_OPEN\b/.test(s.slice(f + 60)), "나머지 코드는 깃발로만 읽는다(검사 도구가 닫힌 규칙을 계속 검사)");
// 위험 통제 그대로
ok(/const RISKENG = \{\s*enabled: true/.test(s), "RISKENG(주문·노출 상한) 켜짐");
ok(/blockNew/.test(s) && /DD_L2/.test(s), "급락 관문 차단(DD_L2·일일 손실) 코드 존재");
ok(/const KR_RISK = \{/.test(s) && /turnoverCapX: 3/.test(s) && /riskBudgetPct: 0\.5/.test(s), "한국 회전 상한 3배 · ATR 갭 0.5% 유지");
ok(/if \(market === "jp" \|\| market === "cn" \|\| \/\\\.\(T\|SS\)\$\/\.test\(String\(symbol/.test(s), "기타(일본·중국) 주식 매수 거부 유지");
ok(/const ENTRY_ROUTES_ONLY = true;/.test(s), "퇴역 경로는 닫힌 채(ENTRY_ROUTES_ONLY)");
ok(/sizeScale < 0\.25\) \{ _szNote\(signal, "바닥0\.25"/.test(s), "크기 배수 바닥 0.25(자투리 방지) — 메모로 남김");
ok(/raw: L\[k\]\.post\.kellyMult/.test(s), "베이즈 원래 배수는 기록(raw)");
ok(/gatesOpen: \(globalThis\.__LUX_GATES_OPEN === true\)/.test(s), "화면에 '성적 관문 열림' 표시(/api/ai-mode)");
if (bad) { console.log("\n관문 열기 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 관문 열기(위험 통제 유지) 계약 통과");
