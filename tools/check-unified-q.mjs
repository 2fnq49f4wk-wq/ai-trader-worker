// [V33.962] UNIFIED-Q 통합 모델 — GHA 학습(워커 CPU 0) · 저장만 하는 엔드포인트 · 관문 통과 시장만 매수에 사용 · 화면 표시
import fs from "fs";
const S = fs.readFileSync("src/index.js", "utf8"), A = fs.readFileSync("public/asia-ai.js", "utf8");
const W = fs.readFileSync(".github/workflows/unified-q.yml", "utf8"), G = fs.readFileSync(".gitignore", "utf8");
const T = fs.readFileSync("trainer/unified_q/train_unified.py", "utf8"), UP = fs.readFileSync("trainer/unified_q/uq_upload.py", "utf8");
let fail = 0; const chk = (c, ok, bad) => { console.log((c ? "  ok   " : "  FAIL ") + (c ? ok : bad)); if (!c) fail++; };
const ep = S.slice(S.indexOf('if (path === "/api/unified-q" && request.method === "POST")'), S.indexOf('if (path === "/api/omni-bars-index")'));
chk(ep.length > 200 && /_trainAuthed\(\)/.test(ep), "업로드는 학습키로만", "/api/unified-q 인증 없음");
chk(!/DB\.prepare|setState\(/.test(ep) && /M\.put\("uq\/all\.json"/.test(ep) && /"pub\/f\/uq\.js"/.test(ep), "저장만(R2 uq/all.json + PUB uq.js) · D1 쓰기 0", "엔드포인트가 D1 을 쓰거나 저장 키가 없다");
const uf = S.slice(S.indexOf("function uqFor("), S.indexOf("function uqFor(") + 1500);
chk(/G\[x\[0\]\] && G\[x\[0\]\]\.speak/.test(uf) && /6 \* 86400000/.test(uf), "관문 ①② 통과(발언) 머리 · 6일 안 점수만 매수에 사용", "uqFor 가 관문/신선도를 안 본다");
chk(/if \(ur != null && ur < 0\.5\) continue;/.test(S) && /\(b\.top \? 1 : 0\) - \(a\.top \? 1 : 0\)/.test(S), "중국: 하위 절반 제외 · 상위 10% 우선", "asiaStep 통합 모델 거르기 없음");
chk(/asiaStep\(g, S, q, now, g === "cn" \? function \(s\) \{ return fetchOrderBook\(s, 2500\); \} : null, UQ(, CP)?\)/.test(S), "아시아 엔진이 통합 점수를 넘긴다", "asiaStep 에 UQ 전달 없음");
chk(/Date\.now\(\) - __uqMem\.at < 600000/.test(S), "점수는 10분에 한 번만 R2 에서 읽는다", "uqLoad 캐시 없음");
chk(/!github\.event\.repository\.private/.test(W) && /python3 score_only\.py --no-fetch/.test(W) && /uq_upload\.py/.test(W) && !/train_unified\.py --eval/.test(W), "GHA: 공개일 때만 · 동결 모델 채점만(학습은 학습 컨테이너) · 업로드", "unified-q 워크플로 결함");
chk(/trainer\/unified_q\/raw\//.test(G) && /trainer\/unified_q\/\*\.pkl/.test(G), "원시 데이터·체크포인트는 커밋 안 함", ".gitignore 누락");
chk(/def gate_stats/.test(T) && /lb > 0\.5 and pos >= 0\.75/.test(T), "관문 = 승률 95% 하한 > 50% · 연도 75% 양수", "관문 정의가 바뀌었다");
chk(/x-train-key/.test(UP) && /\/api\/unified-q/.test(UP), "업로더 → /api/unified-q", "업로더 결함");
chk(/function uqCard\(g\)/.test(A) && /pub\/f\/uq\.js/.test(A) && /"실전 · "/.test(A), "화면: 아시아 탭에 통합 모델 관문 표·상위 종목", "아시아 탭 통합 모델 카드 없음");
chk(/path === "\/api\/unified-q" && request\.method === "GET"\) \{\s*return await swrJson\("uq:sum"/.test(S), "읽기 = swrJson 캐시(사람 수와 무관)", "/api/unified-q GET 캐시 없음");
const BS = fs.readFileSync("public/brain-studio.js", "utf8"), UV = fs.readFileSync("studio/src/views/Unified.tsx", "utf8");
chk(/\/api\/unified-q/.test(BS) && /UNIFIED-Q/.test(BS) && /export function Unified/.test(UV), "두뇌관측(brain-studio 번들)에 UNIFIED-Q 탭 · 같은 출처 /api/unified-q(swrJson)", "brain-studio 번들에 UNIFIED-Q 가 없다(재빌드 필요)");
chk(/def model_struct\(/.test(T) && /"struct": struct/.test(T) && /"pub\/f\/uq_struct\.js"/.test(S) && /path === "\/api\/unified-q-struct"\) \{[\s\S]{0,120}swrJson\("uq:struct"/.test(S) && /omniqNet\(ad, "us", st, \{/.test(UV),
  "구체: 학습기가 실제 구조를 내고 · 워커가 저장 · swrJson 으로 · OMNI-Q 와 같은 그림(omniqNet)", "UNIFIED-Q 구체 배선이 끊겼다");
chk(/const UQ_ALT_MAP = \{ "GC=F": "GLD"/.test(S) && /_uqAlt = uqFor\(await uqLoad\(env\), "alt", Date\.now\(\)\)/.test(S) && /if \(_ur != null && \+_ur < 0\.5\) continue;/.test(S), "대체 슬리브: 관문 통과 시 하위 절반 제외(원자재 선물 = 같은 원자재 ETF 점수)", "대체 슬리브 통합 모델 거르기 없음");
const NB = S.slice(S.indexOf('if (path === "/api/uq-news") {'), S.indexOf('if (path === "/api/unified-q-struct") {'));
chk(NB.length > 200 && /_trainAuthed\(\)/.test(NB) && /M\.put\("uqnews\/" \+ day/.test(NB) && !/DB\.prepare|setState\(/.test(NB), "뉴스 이력: 학습키 · R2 하루 1행 · D1 0", "/api/uq-news 결함");
chk(/news_collect\.py/.test(W) && /continue-on-error: true/.test(W), "GHA 가 날마다 헤드라인을 쌓는다(실패해도 학습 업로드 진행)", "뉴스 수집 단계 없음");
chk(/def asset_feats_pb\(/.test(T) && /import strategy_catalog as CAT/.test(T) && /V1_ONLY/.test(T) && /kind="mergesort"/.test(T), "v2: 매매법 신호 피처 · 한국 v1 피처 고정 · 안정 정렬", "v2 학습기 변경이 빠졌다");
const PO = fs.readFileSync("public/playbook-observatory.js", "utf8");
chk(/fetch\('\/api\/unified-q-struct'\)/.test(PO) && /function uqScene\(NO, x\)/.test(PO) && /NO\.omniCore\(x\.d, x\.st\)/.test(PO) && /fetch\('\/api\/omni-structure'\)/.test(PO), "AI 작동원리 구체 = UNIFIED-Q(같은 omniCore 그림 · 못 받으면 옛 OMNI 구조)", "작동원리 구체가 통합 모델을 안 그린다");
{ const AP = fs.readFileSync("public/ai-perf.js", "utf8");   // [V33.1053] 관문 표는 03 AI 성능 '시장별 자세히' 로 옮김
  chk(/LMK = \['us', 'kr', 'cn', 'jp', 'alt'\]/.test(AP) && /function labGate\(k\)/.test(AP) && /labBT\(lm\) \+ labGate\(lm\)/.test(AP) && /fetch\('\/api\/unified-q'\)/.test(AP), "AI 성능: 다섯 시장 모두 기간별 예측 시험(관문)·과거 시험·매매법 성적", "AI 성능에 시장별 관문 표가 없다"); }
const RC = JSON.parse(fs.readFileSync("trainer/unified_q/uq3_recipe.json", "utf8"));
const mfiles = Object.values(RC.members || {}).flat();
chk(mfiles.length >= 3 && mfiles.every((f) => fs.existsSync("trainer/unified_q/" + f)) && RC.heads && RC.heads.us && RC.heads.us.h60, "v3 동결 모델 파일이 처방과 맞다(머리 h5·h20·h60)", "동결 모델 파일 누락/처방 불일치");
chk(/const pick = \[\["h5", m\.scores\], \["h20", m\.heads && m\.heads\.r20\], \["h60", m\.heads && m\.heads\.r60\]\]/.test(S), "uqFor: 관문 넘은 머리 중 가장 여유 있는(lb 최대) 것의 순위", "머리별 선택 없음");
chk(/\.sort\(function \(a, b\) \{ return \(\+\(G\[b\[0\]\]\.lb\) \|\| 0\) - \(\+\(G\[a\[0\]\]\.lb\) \|\| 0\); \}\)\[0\]/.test(S), "경계선 머리보다 여유 있는 머리를 실전에", "머리 선택이 lb 순이 아니다");
chk(/BUY 거부 \[UNIFIED-Q " \+ _u\.head \+ " 하위 절반\]/.test(S) && /strategy !== "hedge"( && !_isComp)? && !\(signal && signal\.isInvLane\)\) \{\s*try \{ const _u = uqFor\(await uqLoad\(null\), market, Date\.now\(\)\)/.test(S), "미·한 실전: executeBuy 마지막 관문에서 통과 머리 하위 절반 거부(헤지·인버스 제외)", "미·한 UNIFIED-Q 매수 관문 없음");
chk(/b\.kind === "sent"/.test(S) && /"uqsent\/" \+ day/.test(S) && /sent_upload\.py/.test(W), "뉴스 감성(NLP): GHA 채점 → R2 uqsent · 화면 요약", "감성 저장 경로 없음");
if (fail) { console.log("\n✗ " + fail + "건 실패"); process.exit(1); } console.log("\n✓ UNIFIED-Q 계약 통과");
