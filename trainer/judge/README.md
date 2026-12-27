# 실력/운 일일 판정기 (judge-v1)
필요: python3 · numpy · pandas (lightgbm 불필요). 추론 약 10초 · 외부 과금 0 · 네트워크 호출 없음.

## 실행
```
curl -s $BASE/api/ai-perf -o perf.json; curl -s "$BASE/api/trades?limit=5000" -o trades.json
curl -s https://data.lux-inv.com/pub/f/ai_jp.js -o ai_jp.json; curl -s https://data.lux-inv.com/pub/f/ai_cn.js -o ai_cn.json
OMP_NUM_THREADS=1 python3 judge.py --raw ../unified_q/raw --universe ../unified_q/universe.json --perf perf.json --trades trades.json \
  --asia ai_jp.json ai_cn.json --composite ../composite/composite_latest.json --state judge_state.json --out out.json
```
- 일봉 폴더 = unified_q/fetch_data.py 가 받는 raw/*.json 그대로({t,o,h,l,c,v,a,tz}). 지수 ^GSPC·^KS11·^N225·000001.SS 도 거기 있다.
- **추가로 받아야 할 일봉**: 체결 내역에 있으나 상위 200/150 유니버스에 없는 종목(옛 AI, 지금 약 270개). judge 실행 전에 `fetch_data.fetch(sym,"2y")` 로 raw 에 받는다(약 1분). 없으면 그 종목은 계산에서 빠진다(ledger.skipped).
- GHA 위치: .github/workflows/unified-q.yml 의 "종합 판단 채점" 다음 · "종합 판단 결과 올리기" 앞(composite_latest.json 의 scores 를 쓰므로).

## 날마다 저장해야 하는 것 = judge_state.json 하나 (지금은 저장되는 곳이 없다)
R2 uq/judge_state.json 에 두고 GHA 가 받아서(--state) → 실행 → 다시 올린다. 약 10KB → 1년 뒤 약 200KB. 안에 든 것:
1. `scores`: 시장별 그날 전 종목 점수(최근 15일만) — 순위 적중(IC)용. 지금 uq-shadow 는 상위 2K 뿐이라 IC 를 낼 수 없다.
2. `ic`: 5거래일마다 [날짜, 순위상관, 종목수] (누적, 영구).
3. `w`: 시장별 그날 종가 보유 비중(최근 520일) — 일본·중국은 체결 이력이 30건만 남아 이게 없으면 기록이 잘린다. 미국·한국은 /api/trades 로 복원된다(5,000건 상한에 닿기 전까지).
상태 파일이 비어도 돌아간다(IC 없이, 일본·중국은 최근 30건 범위만).

## out.json (markets.us|kr|jp|cn)
- `live_all`(실전 전체) · `live_new`(새 AI 2026-12-15~) · `walkforward`(전진 예측 = 백테스트, wf_static.json 고정값 · **실전과 섞지 말 것**)
- `p` 실력 확률 · `p_prior` 사전확률 10/20/30/50% 일 때 · `verdict` · `edge_pct`/`ci90_pct` 연 초과(%p, 계좌 기준) · `days_to_confirm`(지금 속도로 확정까지 거래일, null=지금 속도로는 불가) · `why` 근거 3개
- `excess_pct` 누적 초과 = `style_pct`(업종·스타일 쏠림 몫) + `excess_resid_pct`(종목 고르기 몫) · `placebo_pct` 가짜 AI 1만 개 중 백분위
- `regimes[]` 국면별 일수·초과·백분위·`p_adj`(7칸을 한꺼번에 본 것을 보정)·`shrunk_ann_pct`(계층 베이즈 축소, 연 %)·`p_pos`
- `curve`(live_all 만) d·ai·q05·q25·q50·q75·q95 = 가짜 AI 중앙값 대비 누적 초과(%p), old95 = 종전 화면의 띠
- `band95` 마지막 날 띠 폭: placebo / old / narrower_pct
## 파일
judge.py · judge_core.py · judge_model.json.gz(가중치 텍스트) · recipe.json(사전 25% · 문턱 · ETF 제외 목록) · wf_static.json
## 검증 요약·한계 (../test1.txt, ../PLAN.md)
- 매일 엿보기 20~252일 거짓 양성 1.0~3.1%(4시장), ECE 0.005(미·일)·0.010(한·중). 단 '순위는 맞는데 산 종목은 못 버는' 함정 계좌만 보면 IC 를 넣을 때 7~10%.
- 띠(q95) 자체를 한 시점에 넘는 가짜 AI 는 5.4~8.3%(중국이 최고) — 띠는 그림이고 판정은 p 로 한다.
- 504일 넘는 기록은 252일 조각을 합친다: IC 있음 ECE 0.045(높은 확률 쪽이 과신), IC 없음 0.019. walkforward 에 `p`(IC 포함)·`p_no_ic` 둘 다 싣는다.
- 실력 = 스타일·군집을 뺀 종목 고르기 + 일부 원수익 예측. 모멘텀 같은 스타일로 번 돈은 `style_pct` 로 따로 보인다(실력으로 거의 안 쳐 준다).
- 보유는 종가 기준: 장중 진입·당일 매도 손익, ETF·인버스 몫은 빠진다(ledger.fit = 계좌 실제 일수익과의 상관).
