// [V33.119] 레버리지 결정기 계약 검증.
//
//   leverageDecide 는 ★실제 베팅 크기를 곱하는★ 함수다. 여기가 틀리면 손실이 그대로 배가된다.
//   그래서 "식이 그럴듯한가"가 아니라 ★답을 아는 입력에서 그 답이 나오는가★ 로 검사한다.
//
//   구조는 Freqtrade 의 leverage() 콜백을 옮긴 것이고, 규칙 자체는 공개 엔진·논문에서 왔다:
//     · 변동성 타게팅        AQR TSMOM / Deep Momentum Networks (Lim·Zohren·Roberts 2019)
//     · 총노출 테이퍼        Passivbot wallet_exposure_limit
//     · 드로다운 디리스크    CTA 표준
//   여기에 우리 고유의 문지기를 하나 더 뒀다: ★효율비(ER)★.
//   "많이 올랐다"가 아니라 "부드럽게 오르는가"로 천장을 연다. 같은 +3% 라도 한 방향으로
//   밀어올린 날과 ±3% 를 오간 날은 다른 사건이고, 후자에 레버리지를 걸면 그건 추격이다.

import { leverageDecide, pyramidDecide, DEFAULT_CFG, RISKENG,
         scalpMaeMult, SCALPMAE } from "../src/index.js";

let fails = 0;
const ok = (m) => console.log("  ok   " + m);
const bad = (m) => { fails++; console.log("  FAIL " + m); };
const near = (a, b, e) => Math.abs(a - b) <= (e == null ? 1e-3 : e);

const SC = DEFAULT_CFG.scalpLeverage;
const SW = DEFAULT_CFG.swingLeverage;
// 기본 입력 — 평시·중립. 여기서 하나씩만 바꿔가며 영향을 격리한다.
const base = {
  cfg: SC, isScalp: true, phase: "RANGE", er: 0.20,
  realVolPct: 15, targetVolPct: 15, kelly: null, modelTrusted: false,
  ddPct: 0, grossFrac: 0.2, grossCapFrac: RISKENG.maxGrossFrac
};
const L = (over) => leverageDecide(Object.assign({}, base, over));

// ══ ① 변동성 타게팅 — 크기 ∝ 목표/실현 ═════════════════════════════════════
{
  if (near(L({}).mult, 1)) ok("실현 = 목표 → 배수 1 (중립)");
  else bad("실현=목표인데 배수가 " + L({}).mult);

  // 실현변동성이 목표의 2배 → 절반으로 줄여야 목표 위험이 된다.
  const hi = L({ realVolPct: 30 });
  if (near(hi.mult, 0.5, 0.01)) ok("실현 30% vs 목표 15% → ×" + hi.mult + " (위험 절반으로 축소)");
  else bad("실현 2배인데 배수가 " + hi.mult + " (기대 0.5)");

  // 실현이 목표의 절반이어도 ★평시에는★ 천장 1.2 를 안 넘는다.
  const lo = L({ realVolPct: 7.5 });
  if (near(lo.mult, SC.ceilBase, 0.01)) ok("실현 7.5% (목표의 절반) · RANGE → ×" + lo.mult + " (평시 천장 " + SC.ceilBase + " 유지)");
  else bad("평시인데 천장을 넘었다: " + lo.mult);

  // 축소 방향은 하한(floor)까지만
  const vlo = L({ realVolPct: 200 });
  if (near(vlo.mult, SC.floor, 0.01)) ok("극단 변동성 → 하한 " + SC.floor + " 에서 멈춘다");
  else bad("하한이 안 걸렸다: " + vlo.mult);
}

// ══ ② ★폭등 천장은 '추세의 질'이 연다★ ═════════════════════════════════════
//   이게 이번 변경의 핵심이다. 같은 MELTUP 이라도 거친 상승엔 안 열린다.
{
  // 실현 5% vs 목표 15% → 이론상 ×3.0 을 원한다. 천장이 실제로 구속되는 구간이라야
  //   "천장이 얼마나 열렸나"를 잴 수 있다(비율이 천장보다 낮으면 비율이 답이 되어 버린다).
  const quiet = { realVolPct: 5 };

  const rough = L(Object.assign({}, quiet, { phase: "MELTUP", er: 0.20 }));
  if (near(rough.mult, SC.ceilBase, 0.01))
    ok("MELTUP 이지만 ER 0.20 < " + SC.erMin + " → ×" + rough.mult + " (거친 상승엔 천장 안 엶)");
  else bad("거친 MELTUP 에 천장이 열렸다: " + rough.mult + " — 추격이 된다");

  const smooth = L(Object.assign({}, quiet, { phase: "MELTUP", er: 0.50 }));
  if (near(smooth.mult, SC.ceilMeltup, 0.01))
    ok("MELTUP + ER 0.50 → ×" + smooth.mult + " (천장 " + SC.ceilMeltup + " 개방)");
  else bad("부드러운 MELTUP 에서 배수가 " + smooth.mult + " (기대 " + SC.ceilMeltup + ")");

  // 중간 ER 은 선형 — 계단이 아니라 경사로여야 한다(문턱 근처에서 배수가 튀지 않게).
  const mid = L(Object.assign({}, quiet, { phase: "MELTUP", er: 0.40 }));
  const want = SC.ceilBase + (SC.ceilMeltup - SC.ceilBase) * 0.5;
  if (near(mid.mult, want, 0.02)) ok("ER 0.40 (문턱과 만개의 중간) → ×" + mid.mult + " 선형 보간");
  else bad("ER 중간값에서 " + mid.mult + " (기대 " + want.toFixed(2) + ") — 계단형이면 문턱에서 배수가 튄다");

  // TREND_UP 은 MELTUP 보다 낮은 천장
  const tu = L(Object.assign({}, quiet, { phase: "TREND_UP", er: 0.50 }));
  if (tu.mult < smooth.mult && near(tu.mult, SC.ceilTrend, 0.01))
    ok("TREND_UP + ER 0.50 → ×" + tu.mult + " < MELTUP " + smooth.mult);
  else bad("TREND_UP 천장이 " + tu.mult + " (기대 " + SC.ceilTrend + ")");

  // ★하락 국면에서는 아무리 조용해도 안 연다★
  for (const ph of ["CRASH", "TREND_DOWN", "RANGE"]) {
    const d = L(Object.assign({}, quiet, { phase: ph, er: 0.60 }));
    if (near(d.mult, SC.ceilBase, 0.01)) ok(ph + " + ER 0.60 → ×" + d.mult + " (상승국면이 아니면 천장 안 엶)");
    else bad(ph + " 에서 천장이 열렸다: " + d.mult);
  }
}

// ══ ③ 단타 엣지(켈리) — 측정된 양의 엣지에만 열린다 ═══════════════════════
{
  const q = { realVolPct: 15, phase: "RANGE" };   // 변동성 중립 → 켈리 영향만 본다
  if (near(L(Object.assign({}, q, { kelly: 0.20, modelTrusted: false })).mult, 1))
    ok("모델 미신뢰 → 켈리가 좋아도 배수 1 (규칙엔진 단타엔 안 건다)");
  else bad("모델 미신뢰인데 배수가 올랐다");

  if (near(L(Object.assign({}, q, { kelly: -0.18, modelTrusted: true })).mult, 1))
    ok("음수 켈리 → 배수 1 (손실을 배가하지 않는다)");
  else bad("음수 켈리에 배수가 올랐다");

  const k20 = L(Object.assign({}, q, { kelly: 0.20, modelTrusted: true }));
  if (near(k20.mult, SC.maxMult, 0.01)) ok("켈리 0.20 · 모델신뢰 → ×" + k20.mult + " (maxMult)");
  else bad("켈리 0.20 에서 " + k20.mult + " (기대 " + SC.maxMult + ")");

  // 장타는 켈리 증폭을 쓰지 않는다(표본 축이 다르고 갭 위험이 비대칭)
  const sw = leverageDecide(Object.assign({}, base, { cfg: SW, isScalp: false, kelly: 0.30, modelTrusted: true }));
  if (near(sw.mult, 1)) ok("장타: 켈리 0.30 이어도 배수 1 (변동성 타게팅만 쓴다)");
  else bad("장타에 켈리 증폭이 걸렸다: " + sw.mult);
}

// ══ ④ 드로다운·총노출은 ★증폭분만★ 깎는다 ═════════════════════════════════
//   전부 곱하면 기본 1배까지 깎여 '레버리지 조절'이 아니라 '거래 축소'가 된다.
//   축소는 이미 crashGate·gapRisk·volTarget 이 담당한다. 여기 책임은 1 초과분이다.
{
  const strong = { realVolPct: 5, phase: "MELTUP", er: 0.50 };   // 천장 ×2.2 가 구속되는 상황
  const full = L(strong);
  const half = L(Object.assign({}, strong, { ddPct: SC.ddCut / 2 }));
  const wantHalf = 1 + (full.mult - 1) * 0.5;
  if (near(half.mult, wantHalf, 0.02)) ok("DD 절반 → 증폭분만 절반 (×" + full.mult + " → ×" + half.mult + ")");
  else bad("DD 절반에서 " + half.mult + " (기대 " + wantHalf.toFixed(2) + ")");

  const gone = L(Object.assign({}, strong, { ddPct: SC.ddCut * 2 }));
  if (near(gone.mult, 1, 0.01)) ok("DD 한도 초과 → ×1 (증폭 전부 소멸, 그러나 거래 자체는 막지 않는다)");
  else bad("DD 초과에서 " + gone.mult);

  // 총노출 테이퍼 — 한도의 taperFrom 까지는 영향 없고, 그 위에서 선형으로 준다.
  const cap = RISKENG.maxGrossFrac;
  const belowTaper = L(Object.assign({}, strong, { grossFrac: cap * (SC.taperFrom - 0.05) }));
  if (near(belowTaper.mult, full.mult, 0.01)) ok("총노출 " + ((SC.taperFrom - 0.05) * 100).toFixed(0) + "% < 테이퍼 시작점 → 영향 없음");
  else bad("테이퍼 시작 전인데 배수가 깎였다: " + belowTaper.mult);

  const atCap = L(Object.assign({}, strong, { grossFrac: cap }));
  if (near(atCap.mult, 1, 0.01)) ok("총노출 = 한도 → ×1 (증폭 소멸 — 절벽 대신 도착)");
  else bad("한도에서 " + atCap.mult);

  // ★경사로 중간★ — 끝점(시작 전·한도)만 보면 테이퍼를 통째로 지워도 통과한다.
  //   실제로 주입시험에서 그렇게 통과했다. '절벽이 아니라 경사로'라는 주장은 중간값이 증명한다.
  const uMid = (SC.taperFrom + 1) / 2;
  const midT = L(Object.assign({}, strong, { grossFrac: cap * uMid }));
  const wantMid = 1 + (full.mult - 1) * 0.5;     // 중간점의 테이퍼 계수는 정확히 0.5
  if (near(midT.mult, wantMid, 0.02))
    ok("총노출 " + (uMid * 100).toFixed(0) + "% of 한도 → ×" + midT.mult + " (증폭분 절반 — 절벽 아닌 경사로)");
  else bad("테이퍼 중간에서 " + midT.mult + " (기대 " + wantMid.toFixed(2) + ") — 테이퍼가 실제로 안 걸린다");

  // 단조성 — 노출이 늘수록 배수가 줄어야 한다(중간에 뒤집히면 사이징이 진동한다)
  let prev = Infinity, mono = true;
  for (let u = SC.taperFrom; u <= 1.0001; u += 0.05) {
    const m = L(Object.assign({}, strong, { grossFrac: cap * u })).mult;
    if (m > prev + 1e-9) mono = false;
    prev = m;
  }
  if (mono) ok("총노출 대비 배수 단조감소 (사이징 진동 없음)");
  else bad("총노출이 늘었는데 배수가 커지는 구간이 있다");
}

// ══ ⑤ 안전 상한·폴백 ═══════════════════════════════════════════════════════
{
  // 어떤 조합으로도 hardCap 을 못 넘는다
  const wild = L({ realVolPct: 1.5, phase: "MELTUP", er: 0.95, kelly: 0.40, modelTrusted: true, ddPct: 0, grossFrac: 0 });
  if (wild.mult <= SC.hardCap + 1e-9) ok("최대 조합 → ×" + wild.mult + " ≤ hardCap " + SC.hardCap);
  else bad("hardCap 을 넘었다: " + wild.mult);
  const wildSw = leverageDecide({ cfg: SW, isScalp: false, phase: "MELTUP", er: 0.95, realVolPct: 1.5, targetVolPct: 15, ddPct: 0, grossFrac: 0, grossCapFrac: RISKENG.maxGrossFrac });
  if (wildSw.mult <= SW.hardCap + 1e-9) ok("장타 최대 조합 → ×" + wildSw.mult + " ≤ hardCap " + SW.hardCap);
  else bad("장타 hardCap 초과: " + wildSw.mult);
  // ★장타 천장이 단타보다 낮아야 한다★ — 갭 위험이 비대칭이라는 설계 판단(V33.82)을 계약으로 못 박는다.
  if (SW.hardCap < SC.hardCap) ok("장타 hardCap " + SW.hardCap + " < 단타 " + SC.hardCap + " (오버나이트 갭 비대칭 반영)");
  else bad("장타 레버리지 상한이 단타 이상이다 — 갭 위험 설계와 어긋난다");

  // 입력이 없으면 조용히 1 (기능 정지 없음)
  if (near(leverageDecide({ cfg: SC, isScalp: true }).mult, 1)) ok("입력 없음 → ×1 폴백");
  else bad("빈 입력 폴백 실패");
  if (near(leverageDecide(null).mult, 1)) ok("null 입력 → ×1 폴백");
  else bad("null 폴백 실패");
  if (near(leverageDecide({ cfg: { enabled: false }, isScalp: true, realVolPct: 5, targetVolPct: 15 }).mult, 1))
    ok("enabled:false → ×1 (스위치가 실제로 끈다)");
  else bad("비활성인데 배수가 바뀐다");

  // posMult 는 단타에서만, 그리고 배수가 열린 만큼만
  const p = L({ realVolPct: 7.5, phase: "MELTUP", er: 0.50, kelly: 0.20, modelTrusted: true });
  if (p.posMult > 1 && p.posMult <= SC.concMult + 1e-9) ok("집중도 배수 ×" + p.posMult + " ≤ concMult " + SC.concMult);
  else bad("집중도 배수가 " + p.posMult);
  const p0 = L({ realVolPct: 30 });
  if (near(p0.posMult, 1)) ok("배수가 안 열리면 집중도도 그대로 1");
  else bad("배수가 1 이하인데 집중도가 " + p0.posMult);
}

// ══ ⑥ 배선 회귀 — 인라인 계산으로 되돌아가지 않았는가 ══════════════════════
{
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  // 호출부만 센다 — 정의(function leverageDecide(o))와 export 는 제외해야 '배선됐는가'를 묻는 게 된다.
  const nCall = (src.match(/leverageDecide\(\{/g) || []).length;
  if (nCall >= 2) ok("leverageDecide 호출부 " + nCall + "곳 (단타·장타)");
  else bad("leverageDecide 호출부가 " + nCall + "곳뿐 — 인라인 계산으로 회귀했다");
  if (/function leverageDecide\(/.test(src)) ok("순수함수로 분리돼 있다(합성입력으로 시험 가능)");
  else bad("leverageDecide 정의를 못 찾았다");
  // 단타가 변동성 축소를 반영하는가(종전 `_scLev > 1` 조건이면 축소가 통째로 빠진다)
  if (/if \(_scLev !== 1\)/.test(src)) ok("단타가 1 미만 배수(변동성 축소)도 반영한다");
  else bad("`_scLev > 1` 로 회귀 — 단타만 변동성 스로틀이 빠진다");
  // 이중계산 방지: 단타는 volTarget 블록에서 sizeScale 을 곱하지 않아야 한다
  if (/단타는 아래 전용 게이트\(leverageDecide\)가 변동성까지 함께 본다/.test(src))
    ok("단타 이중 변동성 계산 방지 주석·분기 유지");
  else bad("volTarget 과 leverageDecide 가 같은 변동성으로 두 번 깎을 수 있다");
}

// ══ ⑦ [V33.120] 경로 문지기(MAE) — '가는 길을 견디는가' ═══════════════════
//   켈리는 평균적으로 버는지를 본다. 방향을 맞혀도 먼저 손절에 닿으면 레버리지는
//   손실만 배가한다 — 그건 도착점 통계에 안 보이고 경로(MAE)에만 보인다.
{
  // ★hardCap 에 물리지 않는 시나리오를 쓴다.★ 켈리까지 얹으면 raw 가 4.4 라 상한 2.5 에
  //   붙어버리고, 그러면 계수를 절반으로 깎아도 결과가 그대로 2.5 다 — 효과가 안 보인다.
  //   (처음에 그렇게 써서 게이트가 잡았다. 상한에 물린 지점은 비교 대상이 될 수 없다)
  const strong = { realVolPct: 5, phase: "MELTUP", er: 0.50 };
  const full = L(strong).mult;

  const blocked = L(Object.assign({}, strong, { maeMult: 0, maeNote: "역행 0.90" }));
  if (near(blocked.mult, 1, 0.01)) ok("MAE 차단(계수 0) → ×1 (증폭 전부 소멸, 거래 자체는 막지 않는다)");
  else bad("MAE 차단인데 배수가 " + blocked.mult);

  const half = L(Object.assign({}, strong, { maeMult: 0.5 }));
  const wantHalf = 1 + (full - 1) * 0.5;
  if (near(half.mult, wantHalf, 0.02)) ok("MAE 계수 0.5 → 증폭분 절반 (×" + full + " → ×" + half.mult + ")");
  else bad("MAE 0.5 에서 " + half.mult + " (기대 " + wantHalf.toFixed(2) + ")");

  const free = L(Object.assign({}, strong, { maeMult: 1 }));
  if (near(free.mult, full, 0.01)) ok("MAE 계수 1 → 제한 없음(종전과 동일)");
  else bad("MAE 1 인데 배수가 달라졌다");

  // 장타는 이 문지기를 쓰지 않는다 — 손절폭이 ATR 기반으로 훨씬 넓어 지배적 실패모드가 아니다.
  const sw = leverageDecide({ cfg: SW, isScalp: false, phase: "MELTUP", er: 0.5,
    realVolPct: 5, targetVolPct: 15, ddPct: 0, grossFrac: 0, grossCapFrac: RISKENG.maxGrossFrac, maeMult: 0 });
  if (sw.mult > 1) ok("장타는 MAE 문지기 미적용 → ×" + sw.mult);
  else bad("장타에 MAE 문지기가 걸렸다: " + sw.mult);

  // ── 비율 → 계수 사상 ──
  const mkDB = (v) => ({
    prepare(sql) {
      const st = { _a: [], bind(...a) { st._a = a; return st; },
        async first() {
          if (/SELECT v FROM state WHERE k = \?/.test(sql) && st._a[0] === "scalp_mae")
            return v === null ? null : { v: JSON.stringify(v) };
          return null;
        },
        async all() { return { results: [] }; }, async run() { return {}; } };
      return st;
    }
  });
  const now = Date.now();
  const rdy = (ratio, over) => Object.assign({ ready: true, ratio: ratio, ts: now,
    freeBelow: SCALPMAE.freeBelow, blockAt: SCALPMAE.blockAt }, over || {});

  const lo = await scalpMaeMult(mkDB(rdy(0.40)));
  if (near(lo.mult, 1)) ok("역행/손절폭 0.40 ≤ " + SCALPMAE.freeBelow + " → 계수 1 (여유 충분)");
  else bad("여유 구간에서 계수가 " + lo.mult);

  const hi = await scalpMaeMult(mkDB(rdy(0.90)));
  if (near(hi.mult, 0)) ok("역행/손절폭 0.90 ≥ " + SCALPMAE.blockAt + " → 계수 0 (경로가 손절폭을 못 견딘다)");
  else bad("차단 구간에서 계수가 " + hi.mult);

  const mid = await scalpMaeMult(mkDB(rdy((SCALPMAE.freeBelow + SCALPMAE.blockAt) / 2)));
  if (near(mid.mult, 0.5, 0.02)) ok("중간 역행 → 계수 " + mid.mult + " (선형 — 문턱에서 튀지 않는다)");
  else bad("중간 구간 계수가 " + mid.mult + " (기대 0.5)");

  // 단조성 — 역행이 커질수록 계수가 줄어야 한다
  let prev = Infinity, mono = true;
  for (let r = 0.3; r <= 1.0001; r += 0.05) {
    const m = (await scalpMaeMult(mkDB(rdy(r)))).mult;
    if (m > prev + 1e-9) mono = false;
    prev = m;
  }
  if (mono) ok("역행 대비 계수 단조감소");
  else bad("역행이 커졌는데 계수가 커지는 구간이 있다");

  // ★모르면 종전과 같게★ — 측정 전·스태일·없음은 전부 1
  if (near((await scalpMaeMult(mkDB(null))).mult, 1)) ok("측정값 없음 → 계수 1 (종전 동작)");
  else bad("측정값이 없는데 계수가 1 이 아니다");
  if (near((await scalpMaeMult(mkDB({ ready: false, ts: now }))).mult, 1)) ok("ready:false → 계수 1");
  else bad("ready:false 처리 실패");
  const stale = await scalpMaeMult(mkDB(rdy(0.95, { ts: now - (SCALPMAE.staleH + 10) * 3600000 })));
  if (near(stale.mult, 1)) ok("스태일(" + SCALPMAE.staleH + "h 초과) → 계수 1 (낡은 측정으로 문을 닫지 않는다)");
  else bad("스태일 값을 그대로 썼다: " + stale.mult);
}

// ══ ⑧ MAE 배선 회귀 ════════════════════════════════════════════════════════
{
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  if (/mae: \+mae\.toFixed\(3\), mfe: \+mfe\.toFixed\(3\)/.test(src)) ok("백필 라벨이 MAE/MFE 를 담는다(미래 경로 정확값)");
  else bad("백필이 MAE/MFE 를 안 담는다 — 분포를 잴 표본이 안 쌓인다");
  if (/mae: _num\(it\.mae, 0\), mfe: _num\(it\.mfe, 0\), src: "live"/.test(src)) ok("라이브 라벨도 MAE/MFE 를 담고 src 로 구분한다");
  else bad("라이브 라벨에 MAE/MFE·src 가 없다");
  if (/if \(sm\.src === "live"\) \{ nLive\+\+; continue; \}/.test(src))
    ok("분포 적합이 라이브 표본을 제외한다(1분 관측은 고저를 못 봐 MAE 과소추정)");
  else bad("과소추정된 라이브 MAE 가 분포에 섞인다 — 낙관적으로 문이 열린다");
  if (/_stg\("scalpmae"/.test(src) && /\["scalpmae",/.test(src)) ok("scalpmae 단계가 크론·수동 양쪽에 등록됨");
  else bad("scalpmae 파이프라인 등록 누락");
  if (/maeMult: _num\(_st\.maeMult, 1\)/.test(src)) ok("매수 경로가 MAE 계수를 결정기에 넘긴다");
  else bad("MAE 계수가 결정기까지 안 간다 — 측정만 하고 안 쓰는 코드가 된다");
}

// ══ ⑦ 피라미딩(Turtle 유닛 추가 / Freqtrade adjust_trade_position) ═══════════
//   반환 addQty 는 ★실제로 더 사는 주식 수★ 다. 여기서 위험 계산이 틀리면
//   "이겼다고 생각한 자리"에서 계좌 위험이 조용히 커진다 — 가장 나쁜 형태의 버그다.
{
  const P = DEFAULT_CFG.pyramid;
  // 기준 상황: 100주를 100에 샀고, 손절은 이미 본전(100) 위인 102, ATR 2, 현재가 104.
  //   직전진입 100 + 0.5×2 = 101 이므로 가격조건 충족.
  const pbase = {
    cfg: P, price: 104, avg: 100, qty: 100, stopPrice: 102, atrN: 2,
    unitsAdded: 0, lastAddPrice: 100, phase: "MELTUP", er: 0.45,
    equity: 100000, heatPct: 1.0, maxHeatPct: 8, maxPosPct: 100, newStopCandidate: 102
  };
  const Y = (over) => pyramidDecide(Object.assign({}, pbase, over));

  const okAdd = Y({});
  if (okAdd.add && okAdd.addQty > 0) ok("본전잠금·MELTUP·0.5N 상승 → +" + okAdd.addQty + "주 (" + okAdd.why.join(" / ") + ")");
  else bad("정상 조건인데 안 더한다: " + okAdd.why.join(" / "));

  // ★핵심 불변식★ — 더한 뒤 전체 청산위험이 예산을 넘지 않는다.
  if (okAdd.add) {
    // ★유효손절(갭 버퍼 반영)으로 재야 한다★ — 명목손절로 재면 0 이 나와 불변식이 무의미해진다.
    const risk = Math.max(0, (okAdd.projAvg - okAdd.projStopEff)) * (pbase.qty + okAdd.addQty);
    const budget = pbase.equity * (P.riskPctOfEquity / 100);
    if (risk <= budget + 1e-6) ok("전체 청산위험 " + risk.toFixed(0) + " ≤ 예산 " + budget.toFixed(0));
    else bad("위험이 예산을 넘었다: " + risk.toFixed(0) + " > " + budget.toFixed(0));
    // ★위험이 0 으로 나오면 안 된다★ — 손절가를 그대로 믿으면 "공짜 레버리지"가 되어
    //   무한히 더하게 된다. 갭 버퍼를 깐 유효 손절가로 재야 주식 수가 늘어난 만큼 위험도 는다.
    if (okAdd.projRiskPct > 0) ok("갭보정 위험 " + okAdd.projRiskPct + "% > 0 (손절가를 그대로 믿지 않는다)");
    else bad("위험이 0% 로 나왔다 — 갭 버퍼가 안 걸렸다. 공짜 레버리지로 오인해 무한히 더하게 된다");
    if (okAdd.projStopEff < okAdd.projStop)
      ok("유효손절 " + okAdd.projStopEff + " < 명목손절 " + okAdd.projStop + " (갭 버퍼 " + P.gapBufferPct + "%)");
    else bad("유효손절이 명목손절 이상이다: " + okAdd.projStopEff);
    // 주식 수가 늘면 갭 손실도 는다 — 위험은 수량에 대해 증가해야 한다.
    const smallAdd = Y({ cfg: Object.assign({}, P, { unitFrac: 0.1 }) });
    if (smallAdd.add && smallAdd.projRiskPct < okAdd.projRiskPct)
      ok("적게 더하면 위험도 작다 (" + smallAdd.addQty + "주 " + smallAdd.projRiskPct + "% < " + okAdd.addQty + "주 " + okAdd.projRiskPct + "%)");
    else bad("수량과 위험이 함께 늘지 않는다");
  }

  // ★안 더해야 하는 경우들★
  if (!Y({ stopPrice: 99, newStopCandidate: 99 }).add) ok("손절이 평단 아래 → 안 더한다(물타기 방지)");
  else bad("본전잠금 전인데 더했다 — 계좌 위험이 커진다");
  if (!Y({ phase: "RANGE" }).add) ok("RANGE → 안 더한다");
  else bad("보합장에서 더했다");
  if (!Y({ phase: "TREND_DOWN" }).add) ok("TREND_DOWN → 안 더한다");
  else bad("하락장에서 더했다");
  if (!Y({ er: 0.20 }).add) ok("ER 0.20 < " + P.erMin + " → 안 더한다(거친 상승)");
  else bad("거친 상승에서 더했다");
  if (!Y({ price: 100.5 }).add) ok("직전진입 +0.5N 미달 → 안 더한다");
  else bad("가격이 충분히 안 갔는데 더했다");
  if (!Y({ unitsAdded: P.maxUnits }).add) ok("유닛 " + P.maxUnits + "/" + P.maxUnits + " 소진 → 안 더한다");
  else bad("유닛 상한을 넘겼다");
  if (!Y({ heatPct: 7.9, maxHeatPct: 8 }).add) ok("포트폴리오 히트 상한 근접 → 안 더한다");
  else bad("히트 상한을 넘겨 더했다");
  if (!Y({ stopPrice: null }).add) ok("손절가 없음 → 안 더한다(위험을 계산할 수 없다)");
  else bad("손절가 없이 더했다");
  if (!Y({ atrN: null }).add) ok("ATR 없음 → 안 더한다");
  else bad("ATR 없이 더했다");
  if (!pyramidDecide(null).add) ok("null 입력 → 안 더한다");
  else bad("null 폴백 실패");
  if (!pyramidDecide(Object.assign({}, pbase, { cfg: { enabled: false } })).add) ok("enabled:false → 스위치가 실제로 끈다");
  else bad("비활성인데 더했다");

  // 유닛 크기 상한 — 한 번에 두 배로 불리지 않는다
  const big = Y({ price: 130, stopPrice: 128, newStopCandidate: 128, avg: 100, qty: 100 });
  if (!big.add || big.addQty <= Math.floor(100 * P.unitFrac)) ok("유닛 크기 ≤ 원 수량 × " + P.unitFrac + " (" + (big.add ? "+" + big.addQty + "주" : "미추가") + ")");
  else bad("유닛이 너무 크다: +" + big.addQty + "주");

  // 종목 비중 상한이 걸리면 그만큼만
  const cap = Y({ maxPosPct: 10.5 });   // 자산 100,000 × 10.5% = 10,500 / 104 ≈ 100주 → 여유 거의 0
  if (!cap.add || (100 + cap.addQty) * 104 <= 100000 * 0.105 + 104)
    ok("종목 비중 상한 반영 (" + (cap.add ? "+" + cap.addQty + "주" : "미추가") + ")");
  else bad("비중 상한을 넘겨 더했다: +" + cap.addQty + "주");

  // 단조성 — 예산이 클수록 더 살 수 있어야 한다(뒤집히면 사이징이 진동한다)
  let prevQ = -1, mono = true;
  for (const r of [0.2, 0.3, 0.5, 0.8, 1.2]) {
    const y = Y({ cfg: Object.assign({}, P, { riskPctOfEquity: r }), stopPrice: 100, newStopCandidate: 100 });
    const q = y.add ? y.addQty : 0;
    if (q < prevQ - 1e-9) mono = false;
    prevQ = q;
  }
  if (mono) ok("리스크 예산 대비 추가수량 단조증가");
  else bad("예산을 늘렸는데 수량이 줄어드는 구간이 있다");
}

// ══ ⑧ 피라미딩 배선 회귀 ═══════════════════════════════════════════════════
{
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  const need = [
    [/pyramidDecide\(\{/, "매수 루프가 pyramidDecide 를 부른다(보유중 무조건 continue 로 회귀하지 않았다)"],
    [/positions\[symbol \+ "::" \+ strategy\]/, "포지션 키가 \"SYM::strategy\" 규약을 따른다"],
    [/!\(ctx\.pyramid && ctx\.pyramid\.units > 0\)/, "ALREADY_HELD 가드가 열쇠 있을 때만 열린다"],
    [/pmeta\.pyrUnits = Math\.max/, "유닛 카운터를 포지션 meta 에 남긴다"],
    [/qty = _pyr\.addQty;/, "추가 수량을 pyramidDecide 결과로 덮어쓴다"],
    [/pyramid: \(_pyr && _pyr\.add\) \? \{ units: 1 \} : null/, "열쇠는 판정 통과 시에만 실린다"]
  ];
  for (const [re, what] of need) {
    if (re.test(src)) ok(what);
    else bad(what + " — 배선이 끊겼다");
  }
  // ★열쇠 없이 열리면 안 된다★ — 가드가 무조건 통과로 바뀌지 않았는지
  if (/return "ALREADY_HELD " \+ strategy;/.test(src)) ok("ALREADY_HELD 가드 자체는 살아 있다");
  else bad("ALREADY_HELD 가드가 사라졌다 — 중복매수·물타기의 마지막 방어선이다");
}

// ══ ⑨ ★피라미딩이 학습 라벨을 오염시키지 않는가★ ═══════════════════════════
//   이건 단위시험으로는 안 보이고 통합했을 때만 드러나는 종류의 오류다.
//   피라미딩은 평단을 끌어올려 pnl_pct 를 낮춘다. 실측(합성경로):
//     100주@100 → 104 에서 +50, 106 에서 +48 → 평단 102.46
//       112 청산: 12.00% → 9.31%  (금액은 1200 → 1888 로 늘었는데 수익률은 줄었다)
//       102 손절: +2.00% → −0.45% (★부호가 뒤집힌다★)
//   부호가 뒤집히면 이진 라벨이 1→0 이 되는데 ★피처는 최초 진입 시점의 것★ 이다.
//   즉 가장 멀리 간 거래일수록 라벨이 0 이 되고, 그 라벨이 V33.116/117 의 유의성 기반
//   자동차단으로 흘러들어 ★가장 좋은 신호를 끄게★ 된다. 학습·통계는 최초 평단으로 재야 한다.
{
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  const need = [
    [/const entryPnlPct = \(_pyrBase != null && _pyrBase > 0\)/, "최초 진입 기준 수익률(entryPnlPct)을 따로 낸다"],
    [/if \(pmeta\.pyrBaseAvg == null\) pmeta\.pyrBaseAvg = prior\.avg;/, "첫 유닛 추가 때 최초 평단을 한 번만 기록한다"],
    [/mlLogSample\(DB, market, symbol, strategy, pos\.meta\.entryFeatures, entryPnlPct,/, "ML 표본이 entryPnlPct 를 쓴다"],
    [/const _statPct = entryPnlPct;/, "신호·섹터 통계가 entryPnlPct 를 쓴다"],
    [/_e0\.nSq\+\+; _e0\.sumSq \+= _statPct \* _statPct; _e0\.sumSqPnl \+= _statPct;/, "유의성 검정용 제곱합도 같은 자를 쓴다"]
  ];
  for (const [re, what] of need) {
    if (re.test(src)) ok(what);
    else bad(what + " — 피라미딩이 학습 라벨을 오염시킨다");
  }
  // 원장(trades)의 pnl_pct 는 ★실제 자본수익률 그대로★ 여야 한다 — 둘을 섞으면 회계가 어긋난다.
  if (/const pnlPct = costBasis > 0 \? \(pnl \/ costBasis \* 100\) : 0;/.test(src))
    ok("원장 pnl_pct 는 실제 자본수익률 그대로(회계 정합 유지)");
  else bad("원장 pnl_pct 정의가 바뀌었다 — 회계와 학습을 섞으면 안 된다");
  // 피라미딩이 없었으면 두 수치가 같아야 한다(무회귀).
  if (/\? \(\(price - _pyrBase\) \/ _pyrBase \* 100\) : posPnlPct;/.test(src) && /const posPnlPct = \(fullClose && _rcS > 0 && costBasis \+ _rcS > 0\) \? \(\(pnl \+ _rpS\) \/ \(costBasis \+ _rcS\) \* 100\) : pnlPct;/.test(src))
    ok("피라미딩 없으면 entryPnlPct == pnlPct (기존 거래 무회귀)");
  else bad("피라미딩이 없을 때의 폴백이 pnlPct 가 아니다");
}

// ══ ⑩ 거래당 리스크의 무조건 상한 ══════════════════════════════════════════
//   레버리지 배수는 사이징 사슬 여러 곳에서 곱해진다. 어느 한 경로가 최종 클램프를
//   ★건너뛰면★ 상한이 사라진다 — 실제로 3% 클램프는 거래별 켈리 블록 안에만 있었다.
{
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  if (/if \(riskPct > _swMax\) \{/.test(src) && /const riskDollar = equity \* \(riskPct \/ 100\) \* combW;/.test(src)) {
    const iCap = src.indexOf("if (riskPct > _swMax) {");
    const iUse = src.indexOf("const riskDollar = equity * (riskPct / 100) * combW;");
    if (iCap > 0 && iUse > iCap) ok("무조건 리스크 상한이 riskDollar 산출 ★앞★ 에 있다");
    else bad("리스크 상한이 riskDollar 뒤에 있다 — 아무 소용이 없다");
  } else bad("거래당 리스크의 무조건 상한이 없다 — 켈리 경로를 건너뛰면 레버리지가 상한 없이 실린다");
  // 레버리지 배수가 상한보다 먼저 곱해져야 상한이 의미가 있다
  const iLev = src.indexOf("riskPct = riskPct * _scLev;");
  const iCap2 = src.indexOf("if (riskPct > _swMax) {");
  if (iLev > 0 && iCap2 > iLev) ok("단타 레버리지 배수가 상한보다 먼저 곱해진다");
  else bad("레버리지가 상한 뒤에 곱해진다 — 상한을 우회한다");
}

console.log(fails ? "\n레버리지 계약 위반 " + fails + "건" : "\n  ok   레버리지 계약 통과");
process.exit(fails ? 1 : 0);
