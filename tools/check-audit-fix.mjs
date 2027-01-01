/* [V33.925] 전수 점검(12/5)에서 찾은 같은 종류 버그 — 다시 생기지 않게 묶는다.
 *  ① 23시간 표 {a,b,days} 를 숫자로 읽던 곳(시간외 세션 상한 startTs NaN)  ② 관문 열림인데 시험 키가 다시 막힘
 *  ③ SR 청산 사유 꼴('[전략] SR-…')과 다른 LIKE  ④ 손실 연속·포트폴리오 통계에 헤지·인버스·빈 값  ⑤ 손절폭 하한 이중 반영
 *  ⑥ 장전 '그저께' 종가·지난 거래일 지수·시장폭 0%  ⑦ 미국 휴장일 세션 · 밤 비용 절약 · 원자재 덮어쓰기 · 분할 매도 라벨 */
import { readFileSync } from "node:fs";
const M = await import("../src/index.js");
const S = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
let fails = 0;
const chk = (c, m) => { if (c) console.log("  ok   " + m); else { fails++; console.log("  FAIL " + m); } };
const D = (iso) => new Date(iso);

const eg = S.slice(S.indexOf("async function extBuyGuard("), S.indexOf("async function extBuyGuard(") + 6000);
chk(/_winParts\(session === "pre" \? _w\.pre : _w\.post\)/.test(eg) && !/_w\.pre\[0\] : _w\.post\[0\]/.test(eg) && /Number\.isFinite\(startTs\)/.test(eg), "① 시간외 세션 상한: 23시간 조각 표에서 지금 조각의 시작 · NaN 이면 막음");
chk(/AND reason NOT LIKE '\[INV\]%' AND reason NOT LIKE '%HEDGE%'/.test(eg), "① 인버스·헤지 매수는 롱 시간외 자리를 안 먹는다");
chk(/\(globalThis\.__LUX_GATES_OPEN === true\) \? bad : \(bad \|\| \(s2\.mean != null && s2\.mean < 0\)\)/.test(S)
    && /e\.mode === "blocked" && \(globalThis\.__LUX_GATES_OPEN === true\)\) return \{ ok: true/.test(S), "② 관문 열림: 시험 키 재차단 없음 · 막힌 키도 기록만");
chk(!/reason LIKE 'SR-%'/.test(S) && (S.match(/reason LIKE '%\] SR-%'/g) || []).length >= 2, "③ SR 청산 LIKE 가 원장 사유 꼴과 같다(제동·화면)");
const ls = S.slice(S.indexOf("async function checkLossStreak("), S.indexOf("async function checkLossStreak(") + 1800);
chk(/pnl_pct IS NOT NULL AND reason NOT LIKE '\[HEDGE\]%' AND reason NOT LIKE '\[INV\]%'/.test(ls) && /_num\(t\.pnl_pct, 0\) < 0\) losses\+\+/.test(ls), "④ 손실 연속: 헤지·인버스·빈 값 제외 · 본전은 손실 아님");
const ps = S.slice(S.indexOf("async function portfolioStatistics("), S.indexOf("async function portfolioStatistics(") + 900);
chk((ps.match(/reason NOT LIKE '\[HEDGE\]%'/g) || []).length === 2, "④ 포트폴리오 통계(시장 증거 축소 입력)도 헤지·인버스 제외");
chk(/Math\.max\(price - _old, _fl\) \/ Math\.max\(price - _new, _fl\)/.test(S) && /const _stopPct = Math\.max\(stopDist, price \* SIZE_STOP_FLOOR_PCT \/ 100\)/.test(S), "⑤ 넓은손절·갭 축소가 손절폭 하한과 같은 기준");
{ const i = S.indexOf("function newsDescClean("), nd = new Function(S.slice(i, S.indexOf("\nasync function", i)) + "; return newsDescClean;")();   // [V33.1059] 뉴스 요약 손질
  chk(nd("Key TakeawaysKraft Heinz yields 6. 6% and PepsiCo yields 4.") === "Kraft Heinz yields 6.6% and PepsiCo yields…" && nd("X closed at $152. 34 on December 31.") === "X closed at $152.34 on December 31." && nd("raised 11% in 2026.") === "raised 11% in 2026." && nd("worst day came on Oct.") === "worst day came…" && nd("It rose. 5 stocks fell.") === "It rose. 5 stocks fell." && nd("word ".repeat(60)).length <= 220, "뉴스 요약: 머리말 제거 · 갈라진 소수점 · 끊긴 끝만 '…' (연도·날짜는 그대로)"); }
chk(!/__rvAdd|aladdinPreTradeCheck/.test(S), "⑤ [V33.1057] 알라딘 주문 전 거부·누적은 없앴다(남은 조각 없음)");
chk(/analyzeMarketRegime[\s\S]{0,2500}_fresh = marketLocalDate\(marketLocalTime\(market, new Date\(idx\.marketTime \* 1000\)\)\) === _todayLoc/.test(S) && /if \(_dayN === 0\) worstDayPct = 0;/.test(S), "⑥ 국면: 지난 거래일 지수는 '오늘' 신호에서 뺀다");
chk(/if \(brTotal >= 30 && !_brPre\)/.test(S), "⑥ 장전엔 시장폭을 저장하지 않는다");
chk(/extSessMkt\) \{ try \{ _pb = extTradePriceEx\(batchQuotes\[_pm\.b\]/.test(S) && /extSessMkt\) \{ try \{ _pbNow = extTradePriceEx\(/.test(S), "⑥ 페어: 시간외엔 두 다리 같은 세션 가격");
// ⑦ 세션 · 밤
chk(M.marketSessionNow("us", D("2026-12-25T13:00:00Z")) === "CLOSED" && M.marketSessionNow("us", D("2026-12-25T02:30:00Z")) === "CLOSED", "⑦ 크리스마스(및 전날 밤 21:00 이후)는 CLOSED");
chk(M.marketSessionNow("us", D("2026-12-28T13:00:00Z")) === "PRE" && M.marketSessionNow("us", D("2026-12-29T03:00:00Z")) === "POST", "⑦ 평일 장전·밤 세션은 그대로");
chk(M.usOvernightNow(D("2026-12-08T01:30:00Z")) === false && M.usOvernightNow(D("2026-12-08T02:30:00Z")) === true, "⑦ 23시간 장 밤 = 21:00 ET 부터(20~21시 쉼엔 야간 수집 안 함)");
chk(/market === "us" && usNightNow\(\) && Date\.now\(\) - _num\(__extTurn\[market\], 0\) < EXT_SWEEP_NIGHT_MS/.test(S) && /_usNightSkip = usOn && usNightNow\(n0\) && t - \(st\.usAt \|\| 0\) < 29000/.test(S), "⑦ 밤 절약이 사이클·DO 둘 다 걸린다");
chk(/LIVEQ_NAME = "live8"/.test(S), "⑦ DO 코드 바뀜 → 인스턴스 이름 갱신");
chk(/if \(marketSessionNow\(mk, new Date\(\)\) === "REGULAR"\) continue;\n      const p = mk === "us" \? getUSEt\(new Date\(\)\) : getKST\(new Date\(\)\), after = p\.totalMin >= 16 \* 60 \+ 30/.test(S), "⑦ 총자산 하루 기록: 정규장만 아니면(23시간 장 쉼 1시간에 묶이지 않음)");
chk((S.match(/\[V33\.925\] (★이미 보유한 종목을 또 사면|보유 중 추가 매수 금지)/g) || []).length === 2, "⑦ 원자재·대체 슬리브 보유 중 재매수 금지(포지션 덮어쓰기 유령 수량)");
chk(/pos\.meta\.realPnl = _rpS \+ pnl; pos\.meta\.realCost = _rcS \+ costBasis;/.test(S) && /mlLogSample\(DB, market, symbol, strategy, pos\.meta\.entryFeatures, entryPnlPct/.test(S) && /mlUpdateEventExpectancy\(DB, pos\.meta\.mlEvKeys, posPnlPct\)/.test(S), "⑦ 분할 매도: 학습 라벨 = 포지션 전체 수익률");
chk(/intra: \{ symbol: symbol, price: evPrice, prevClose: \(extSessMkt === "pre" && bq\.price > 0\) \? bq\.price : bq\.prevClose/.test(S), "⑥ 장전 dayPct 기준 = 전 거래일 종가");
// [V33.926~928] 크기 사슬 · 학습↔실전 · 청산
chk(/총바닥0\.25/.test(S) && /_szNote\(signal, "시장증거"/.test(S) && /_szNote\(signal, "확신·섹터·갭", combW\)/.test(S), "⑧ 크기 바닥은 사슬 끝 · 숨은 배수 사유 기록");
chk(/signal\.isStratRoute && signal\.sr && _num\(signal\.sr\.stop, 0\) > 0\) stopDist = Math\.max\(stopDist/.test(S), "⑧ 매매법 AI 수량 = 실제 손절폭");
chk(/omniqLiveBad\(_gH\)\) \{ mult \*= 0\.5/.test(S) && /OMNIQ_ROUTE_ENTRY_MAX_AGE_MS\) return null/.test(S) && /pbValWeak\(__sr\)/.test(S), "⑨ 실시간 손실 머리·약한 매매법 시장 반 크기 · 신규 진입 점수 신선도");
chk(/_omqWide && _peakR < 1/.test(S) && /Math\.max\(3, \(r\.trailAtrMult/.test(S) && /meta\.omqEnd && meta\.stopOv != null\) \? 0/.test(S) && /mode: "hold", stale: true/.test(S), "⑩ OMNI-Q 넓은 손절 보유: 트레일 +1R 뒤·3×ATR · 해제 뒤 시간손절 · 점수 낡음은 유지");
chk(/__usExtStop/.test(S) && /NXT 프리 일봉 청산/.test(S), "⑩ 미국 시간외 손절 두 차례 확인 · 한국 장전 일봉 청산 미룸");
if (fails) { console.log("\n✗ " + fails + "건 실패"); process.exit(1); }
console.log("\n✓ 전수 점검 고침 계약 통과");
