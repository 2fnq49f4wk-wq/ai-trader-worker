// [V33.962] UNIFIED-Q 통합 모델 — GHA 학습(워커 CPU 0) · 저장만 하는 엔드포인트 · 관문 통과 시장만 매수에 사용 · 화면 표시
import fs from "fs";
const S = fs.readFileSync("src/index.js", "utf8"), A = fs.readFileSync("public/asia-ai.js", "utf8");
const W = fs.readFileSync(".github/workflows/unified-q.yml", "utf8"), G = fs.readFileSync(".gitignore", "utf8");
const T = fs.readFileSync("trainer/unified_q/train_unified.py", "utf8"), UP = fs.readFileSync("trainer/unified_q/uq_upload.py", "utf8");
let fail = 0; const chk = (c, ok, bad) => { console.log((c ? "  ok   " : "  FAIL ") + (c ? ok : bad)); if (!c) fail++; };
const ep = S.slice(S.indexOf('if (path === "/api/unified-q" && request.method === "POST")'), S.indexOf('if (path === "/api/omni-bars-index")'));
chk(ep.length > 200 && /_trainAuthed\(\)/.test(ep), "업로드는 학습키로만", "/api/unified-q 인증 없음");
chk(!/DB\.prepare|setState\(/.test(ep) && /M\.put\("uq\/all\.json"/.test(ep) && /"pub\/f\/uq\.js"/.test(ep), "저장만(R2 uq/all.json + PUB uq.js) · D1 쓰기 0", "엔드포인트가 D1 을 쓰거나 저장 키가 없다");
const uf = S.slice(S.indexOf("function uqFor("), S.indexOf("function uqFor(") + 500);
chk(/!m\.gate\.speak/.test(uf) && /6 \* 86400000/.test(uf), "관문 ①② 통과(발언) · 6일 안 점수만 매수에 사용", "uqFor 가 관문/신선도를 안 본다");
chk(/if \(ur != null && ur < 0\.5\) continue;/.test(S) && /\(b\.top \? 1 : 0\) - \(a\.top \? 1 : 0\)/.test(S), "중국: 하위 절반 제외 · 상위 10% 우선", "asiaStep 통합 모델 거르기 없음");
chk(/asiaStep\(g, S, q, now, g === "cn" \? function \(s\) \{ return fetchOrderBook\(s, 2500\); \} : null, UQ\)/.test(S), "아시아 엔진이 통합 점수를 넘긴다", "asiaStep 에 UQ 전달 없음");
chk(/Date\.now\(\) - __uqMem\.at < 600000/.test(S), "점수는 10분에 한 번만 R2 에서 읽는다", "uqLoad 캐시 없음");
chk(/!github\.event\.repository\.private/.test(W) && /train_unified\.py --eval --no-fetch/.test(W) && /uq_upload\.py/.test(W) && /UQ_RESUME: "0"/.test(W), "GHA: 공개일 때만 · 금요일 전진평가 · 업로드", "unified-q 워크플로 결함");
chk(/trainer\/unified_q\/raw\//.test(G) && /trainer\/unified_q\/\*\.pkl/.test(G), "원시 데이터·체크포인트는 커밋 안 함", ".gitignore 누락");
chk(/def gate_stats/.test(T) && /lb > 0\.5 and pos >= 0\.75/.test(T), "관문 = 승률 95% 하한 > 50% · 연도 75% 양수", "관문 정의가 바뀌었다");
chk(/x-train-key/.test(UP) && /\/api\/unified-q/.test(UP), "업로더 → /api/unified-q", "업로더 결함");
chk(/function uqCard\(g\)/.test(A) && /pub\/f\/uq\.js/.test(A) && /매수에 사용/.test(A), "화면: 아시아 탭에 통합 모델 관문 표·상위 종목", "아시아 탭 통합 모델 카드 없음");
chk(/path === "\/api\/unified-q" && request\.method === "GET"\) \{\s*return await swrJson\("uq:sum"/.test(S), "읽기 = swrJson 캐시(사람 수와 무관)", "/api/unified-q GET 캐시 없음");
const BS = fs.readFileSync("public/brain-studio.js", "utf8"), UV = fs.readFileSync("studio/src/views/Unified.tsx", "utf8");
chk(/\/api\/unified-q/.test(BS) && /UNIFIED-Q/.test(BS) && /export function Unified/.test(UV), "두뇌관측(brain-studio 번들)에 UNIFIED-Q 탭 · 같은 출처 /api/unified-q(swrJson)", "brain-studio 번들에 UNIFIED-Q 가 없다(재빌드 필요)");
chk(/def model_struct\(/.test(T) && /"struct": struct/.test(T) && /"pub\/f\/uq_struct\.js"/.test(S) && /path === "\/api\/unified-q-struct"\) \{[\s\S]{0,120}swrJson\("uq:struct"/.test(S) && /omniqNet\(ad, "us", st, \{/.test(UV),
  "구체: 학습기가 실제 구조를 내고 · 워커가 저장 · swrJson 으로 · OMNI-Q 와 같은 그림(omniqNet)", "UNIFIED-Q 구체 배선이 끊겼다");
if (fail) { console.log("\n✗ " + fail + "건 실패"); process.exit(1); } console.log("\n✓ UNIFIED-Q 계약 통과");
