/* [V33.695] ★국면 전략(regime sleeve) 계약★ — 사용자 10/28 "국면 장기·중기·단기 대응 · 모든 국면 거래당 +5% · 유니버셜하게".
   학습기 regime_sleeve.py 가 국면마다 전략 묶음을 분기 워크포워드로 고르고(직전 3년에 끝난 거래만 · 판정 구간은 고르기에 안 씀),
   워커는 실전 자격(sleeve.live = 지금 국면 두 구간 모두 ≥ +5% · 표본 ≥ 20)이 있을 때만 산다. 이 배선이 끊기거나 자격이 느슨해지면 막는다. */
import { readFileSync } from "node:fs";
const R = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SL = R("trainer/modal/regime_sleeve.py"), PB = R("trainer/modal/playbook_sim.py"), S = R("src/index.js"), UI = R("studio/src/views/PlaybookDeck.tsx");
let fails = 0;
const chk = (c, ok, bad) => { if (c) console.log("  ok   " + ok); else { console.log("  FAIL " + bad); fails++; } };
chk(/m = \(rg_ == rg\) & \(ti >= q - WIN\) & \(x < q\)/.test(SL), "고르기 = 직전 WIN 거래일에 ★끝난★ 거래만(x < q · 미래 정보 없음)", "★고르기가 아직 안 끝난 거래를 본다(미래 정보)★");
chk(/np\.vstack\(\[np\.zeros\(\(1, N\), bool\), S\[:-1\]\]\)/.test(SL), "하루 늦은 진입(학습기 목록 → 워커 다음 거래일)", "★진입이 신호 당일이다(실전보다 하루 빠름)★");
chk(/all\(\(w\.get\(rg_now\) or \{\}\)\.get\("n", 0\) >= NMIN and \(\(w\.get\(rg_now\) or \{\}\)\.get\("mean"\) or -99\) >= 5\.0 for w in \(wfV, wfH\)\)/.test(SL),
    "실전 자격 = 지금 국면 [60,80%)·[80,100%) 둘 다 거래당 ≥ +5% · 표본 ≥ NMIN", "★실전 자격 문턱이 바뀌었다(사용자 승인 없이 낮추지 말 것)★");
chk(/NMIN, TH = 750, 63, 20, 3\.0/.test(SL), "WIN 750 · 분기 63 · 표본 20 · 근거 문턱 +3%(사전 등록)", "★워크포워드 설정이 바뀌었다★");
chk(/"sleeve": sleeve/.test(PB) && /import regime_sleeve as RSL/.test(PB), "학습기 업로드에 sleeve", "★학습기가 국면 전략을 안 올린다★");
chk(/rec\.sleeve = \(body\.sleeve/.test(S) && /sleeve: \(mk === "kr" && r\.sleeve && krMarketStateNow\(\) !== "REGULAR"\) \? pbSleeveWithExt\(r\.sleeve, st0\["kr_ext_reg"\], r\.day\) : \(r\.sleeve \|\| null\)/.test(S), "워커 저장 · /api/playbook 노출", "★워커가 sleeve 를 버린다★");
/* [V33.706] 사용자 10/29 명시 승인 — 시험 투입(검증 ≥ +5% · 판정 > 0 · 각 n ≥ 20) 추가. 문턱이 더 느슨해지면 막는다. */
chk(/!\(SL\.live \|\| trial \|\| ctx\.shadow\)\) return null/.test(S) && /if \(slp && \(st\.sleeve\.live \|\| slp\.trial \|\| ctx\.shadow\)\) return slp/.test(S), "워커는 실전 자격(live) 또는 시험 투입일 때만 실제로 고른다 · 아니면 관측", "★자격 없이 국면 전략으로 산다★");
chk(/const PB_SLEEVE_TRIAL = (\(globalThis\.__LUX_GATES_OPEN === true\) \? \{ vMin: -99, hMin: -99, nMin: 0 \} : )?\{ vMin: 5, hMin: 0, nMin: 20 \};/.test(S),   // [V33.916] 관문 열기(사용자 12/4 승인) 때만 기준 없음 · 닫히면 10/29 기준
 "시험 투입 문턱(검증 ≥ +5% · 판정 > 0 · n ≥ 20 · 사용자 승인 10/29)", "★시험 투입 문턱이 바뀌었다(사용자 승인 필요)★");
chk(/pbSleeveHas\(__sr, symbol\)/.test(S) && /!pbSleeveHas\(__sr, sym\)/.test(S), "국면 전략 종목은 OMNI-Q 후보 거름 밖에서도 평가(평가 루프 · 선행 판정)", "★국면 전략 종목이 평가되지 않는다★");
chk(/aria-label="국면별 한눈에"/.test(UI) && /SL\.wf && SL\.wf\.H/.test(UI), "두뇌관측 매매법 화면에 국면 전략(고른 전략 · 오늘 종목 · 국면별 두 구간)", "★화면에 국면 전략이 없다★");
/* [V33.698] 사용자 10/28 "왜 한국만 폭등·폭락" — 다섯 국면을 늘 그린다(표본 부족도 숨기지 않음) · 학습기도 n<10 국면을 thin 으로 보낸다 */
chk(/RG\.map\(\(r\) => \{ const b = BR\[r\]/.test(UI) && /"thin": True/.test(PB), "국면 다섯 칸 늘 표시(표본 부족 포함)", "★표본 적은 국면이 화면에서 사라진다★");
/* [V33.701] 국면 게이트 — 고르기는 검증 구간(va)만 · 문턱 평균 ≤ 0 · 표본 ≥ 20(사전 등록) · 워커는 매수만 쉬고 관측(shadow)은 계속 */
chk(/st\["regGate"\] = _reg_gate\(_pick\(tabs1\[rule\.get\("decay"\)\], va, rule, hist=df\), pk\)/.test(PB) && /REG_GATE_N = 20/.test(PB) && /if n >= REG_GATE_N and mu is not None and mu <= 0:/.test(PB),
    "국면 게이트: 검증 구간 손실 국면만(판정 구간 안 봄 · 사전 등록 문턱)", "★국면 게이트가 판정 구간을 보거나 문턱이 바뀌었다★");
chk(/ctx\.shadow \|\| \(!pbRegGateOff\(st\) && pbDailyTrialOk/.test(S) && /GO\.indexOf\(r\) >= 0/.test(UI), "워커 매수 게이트 · 화면 표시", "★국면 게이트가 워커·화면에 안 이어졌다★");
// [V33.756] 한국 국면 = 코스피 지수 · 시간외 가상 하루로 국면 다시 판단(문턱·자격 식은 그대로)
chk(/REG_INDEX = \{"kr": "\^KS11", "us": "\^GSPC"\}/.test(SL) && /reg5, M3s, ext_tail = regime_from_returns\(rix, \*REG_TH\.get\(mk, \(0\.025, 0\.06\)\)\)/.test(SL) && /"regSrc": reg_src, "bySyms": by_syms/.test(SL),
    "[V33.756] 한국 국면 지수 = 코스피(없으면 KODEX 200 → 등가중) · 국면별 오늘 종목·청산 내보냄", "★국면 지수/시간외 재료가 빠졌다★");
chk(/const cr = e <= -th1 \|\| r5 <= -th5 \|\| \(X\.cr \|\| \[\]\)\.some\(Boolean\)/.test(S) && /_num\(w\.n, 0\) >= 20 && _num\(w\.mean, -99\) >= 5/.test(S) && /String\(xr\.day\) !== String\(day\)/.test(S),
    "[V33.756] 시간외 국면 = 학습기와 같은 식(하루 ±2.5% · 5일 ±6% · 3일 안) · 바뀐 국면의 자격도 +5%·20건 · 학습기 판이 바뀌면 버림", "★시간외 국면 식/자격이 학습기와 어긋난다★");
chk(/__sr = Object\.assign\(\{\}, __sr, \{ sleeve: pbSleeveWithExt\(__sr\.sleeve, _xr, __sr\.day\) \}\)/.test(S), "[V33.756] 매매 사이클이 시간외 반영 국면으로 산다", "★매매 사이클에 시간외 국면이 안 붙는다★");
// [V33.760] 미국 국면 = S&P500(정의 2%/5%) · 시장별 후보 묶음(MK_CFG) · 거래 수익은 비용 뺀 값(ex + 시장 — 비용을 되돌려 더하지 않음)
chk(/raw = ex\[ti, jj\] \+ \(mcum\[np\.minimum\(x \+ 1, T\)\] \/ mcum\[ti \+ 1\] - 1\) \* 100\n/.test(SL) && !/raw = ex\[ti, jj\][^\n]*\+ cost/.test(SL),
    "[V33.760] 국면 전략 거래 수익 = 비용 뺀 실제 수익(관문이 비용 전 수익을 보지 않음)", "★국면 전략 거래 수익에 비용이 다시 더해졌다(관문 부풀림)★");
chk(/MK_CFG = \{"kr": \{"famX": \("def",\), "famRegOn": True, "profX": False\}, "us": \{"famX": \("def",\), "famRegOn": False, "profX": True\}\}/.test(SL) && /FAM_X, FAM_REG_ON, PROF_X_ON = tuple\(_mc\.get\("famX", \(\)\)\)/.test(SL) && /REG_TH = \{"us": \(0\.02, 0\.05\)\}/.test(SL),
    "[V33.760] 시장별 후보 묶음(한국 방어 거름 · 미국 방어 거름 + 긴 보유) · 미국 국면 정의 S&P500 2%/5%", "★시장별 국면 전략 설정(MK_CFG · REG_TH)이 빠졌다★");
// [11/6 폭락 반등 확인] 미국 폭락 국면은 신호 날 지수 +1% 초과일 때만 산다(사전 등록 xlab C4b · 한국은 판정 t 0.61 미달로 끔).
//   고르기(pick_at)엔 걸지 않는다 — 실현 거래(walk)와 오늘 종목에만. 문턱을 낮추거나 한국에 켜려면 새 사전 등록 실험이 필요하다.
chk(/CRASH_CONFIRM = \{"us": 0\.01\}\n/.test(SL) && /if rg == "CRASH" and _CONF is not None:\s*#[^\n]*\n\s*m &= _CONF\[ti\]/.test(SL)
    && /_CONF = np\.concatenate\(\[\[False\], _rx\[:-1\] > cth\]\)/.test(SL) && /if rg_now == "CRASH" and conf_now is False:[^\n]*\n\s*syms = \[\]/.test(SL)
    && !/def pick_at[\s\S]*?_CONF[\s\S]*?def pick_cell/.test(SL),
    "[11/6] 폭락 반등 확인(미국 · 신호 날 지수 > +1% · 실현 거래·오늘 종목에만 · 고르기 불변 · 진입일 t ← 신호 날 t−1)", "★폭락 반등 확인 배선/문턱이 바뀌었다(한국 켜기·문턱 변경은 새 사전 등록 실험 필요)★");
if (fails) { console.log("✗ 국면 전략 계약 실패 " + fails); process.exit(1); }
console.log("✓ 국면 전략 계약 통과");
