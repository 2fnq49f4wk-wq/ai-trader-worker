"""[V33.535] ★OMNI-Q — Qlib 표준 머리(Vibe 동물원 피처 166 × LightGBM 순위) · 실력 증명 관문★

왜: OMNI 의 옛 발언 관문(상위 ≥10% 정밀도 하한 ≥ 60%)은 공개 데이터로 도달할 수 없는 기준이었다.
  가장 강한 공개 표준(Qlib LightGBM + Alpha158/101 류)을 우리 12년 일봉으로 표본 밖 검정하면(run 37762301209)
  상위 10% 의 '같은 날 동료 중앙값을 이긴 비율' 이 미국 52.1%(t 7.5) · 한국 53.6%(t 16) — 매우 확실한 실력이지만 60% 와는 거리가 멀다.
  (IC r 이면 상위10% 승률 ≈ Φ(1.75r): 60% 는 r≈0.15 — 어떤 공개 일봉 모델도 못 낸다.) 지금 OMNI 머리는 49~52%, t<1.4.
  사용자 결정(10/08): 60% 정밀도 대신 ★실력 증명 관문★ 으로 교체.

★관문(미리 등록 · 셋 다 통과해야 발언)★
  ① 통계적 실력 — 표본 밖(퍼지 전진) 상위 10% 의 동료 중앙값 승률: 95% 하한 > 50% 이고 t ≥ 3 (날짜 단위 t)
  ② 비용 뺀 수익 — 상위 10% 동일비중을 H일마다 갈아탈 때, 회전 비용 뺀 '유니버스 동일비중 대비 초과' 가 시험 구간의 ≥ 75%(최소 3)에서 > 0
  ③ 라이브 전진 — 학습기가 매 회차 올린 '그날 상위 10%' 를 워커가 ★덮어쓰기 금지★ 장부로 보관하고, H일 뒤 실제 가격으로 채점:
     채점된 날 ≥ 30 · 95% 하한 > 50%
  발언하면 워커는 ★좁히기만★ 한다: 신규 추세·스냅 진입 중 OMNI-Q 하위 절반을 막는다(OMNIQ_LOW). 넓히는 일은 없다.
"""
from __future__ import annotations

import math
import os
import time

import numpy as np

H = 5
Q = 0.10
FOLDS = 5
G1_T = 3.0
G2_FRAC = 0.75
G2_MIN = 3
G3_MIN_DAYS = 30
BAND = 0.25          # [반복 2] ② 보유 띠: 상위 10% 로 들어가 상위 25% 밖으로 밀려야 교체(Qlib TopK-Dropout 의 회전 억제)
ZOOS_Q = ("qlib158", "academic", "alpha101")   # [반복 2] alpha101 추가 — 12년 선별에서 한국 상위 통과(alpha101_040·044 t 9~10)
# ── [V33.539] 복합 모델(사용자 10/11: "OMNI 를 여러 역할을 하는 복합 모델로 · GitHub 검증 모델 개조 사용 OK") ──
#   같은 피처 패널을 공유하는 머리 여러 개: 순위 1·5·20일(5일 = 발언 머리 · 관문 ①②③) · 상승 확률(절대 · 위원회 후보) · 위험(다음 5일 실현변동성 순위).
#   학습기 두 종: LightGBM(Qlib 기본) vs DoubleEnsemble(Qlib 벤치마크 상위 — 표본 재가중 SR + 피처 선택 FS 로 하위 모델을 쌓는다, Zhang et al. 2020 ICDM).
#   ★미리 등록(데이터 보기 전)★: DE 는 두 시장 모두에서 ① 하한이 LGB 보다 ≥0.002 높고 ② 를 통과할 때만 5일 머리 학습기로 채택(LEARNER_5D).
HEADS_RANK = (1, 5, 20)
H20 = 20                    # [V33.543] 두 번째 발언 머리 지평
Y5_BLEND_MKTS = ("kr",)     # [V33.658] 5일 머리를 5일·20일 순위 평균으로 학습하는 시장(판정은 그대로 5일 수익)
LEARNER_5D = "lgb"          # 연구 회차(OMNIQ_LAB=1) 결과로만 바꾼다
#   [V33.558] 후보 "lgb_reg"(정규화 강화 · 잎 15 · 잎당 1,000 · L2 10 · 피처 60% · 150판) — 같은 규칙(두 시장 ① 하한 +0.002 · ② 통과)일 때만 채택.
DE_K = 4                    # DoubleEnsemble 하위 모델 수
DE_SR_BINS, DE_FS_BINS = 10, 5
DE_FS_RATIO = (0.8, 0.7, 0.6, 0.5, 0.4)
COST_RT = {"us": 0.0005 + 0.0005, "kr": (0.00015 + 0.001) + (0.00015 + 0.001 + 0.002)}   # 왕복(실험실 COST 와 같다)

# ── [V33.584] ★학습은 금요일 한 번 · 평일은 채점만★ — 사용자(10/13): "ai 모델 학습을 금요일 한번만 · 그 전까지는 수집만".
#   워커 매매 경로(OMNIQ_ROUTE)는 ★그날 피처★ 로 매긴 점수가 필요하다(점수 5일 넘으면 낡음). 그래서 평일 회차는 학습(퍼지 전진 5구간 ·
#   최종 적합)을 건너뛰고 ★금요일 모델로 그날 피처만 다시 채점★ 해 올린다. 관문 ①② 는 금요일 학습 결과 그대로, ③(라이브 장부)은 매번 다시 잰다
#   (장부 채점은 학습이 아니다 — 지난 픽을 실제 가격으로 맞춰 보는 것뿐). 모델은 GHA 캐시(actions/cache)에 둔다.
TRAIN_DOW = 4                    # 금요일(파이썬 월=0)
TRAIN_FROM_HOUR = 7              # 07시Z(한국장 마감 뒤) 이후 첫 회차가 학습한다
MODEL_MAX_AGE_S = 7.5 * 86400    # 금요일 학습이 빠졌으면(캐시 만료·실패) 다음 회차가 학습한다 — 자가 복구


LAST_OOS = {}  # [V33.610] 시장별 표본 밖(퍼지 전진) 5일 점수(날짜×종목) — playbook_sim 이 과거 후보(상위 20%)를 고른다
LAST_X = {}   # [V33.605] 시장별 마지막 피처 텐서(날짜×종목×피처 · 횡단면 순위) — strategy_router 가 빌려 쓴다


def should_train(mode, cached, names, now_ts=None):
    """이번 회차가 학습할지와 그 이유. mode: auto(기본) · train(강제) · score(채점만 — 캐시가 맞을 때만)."""
    import datetime as _dt
    now_ts = time.time() if now_ts is None else now_ts
    if mode == "train":
        return True, "강제 학습"
    if not cached or list(cached.get("names") or []) != list(names):
        return True, "캐시 없음 또는 피처 목록이 바뀜"
    t_at = float(cached.get("trainedAt") or 0) / 1000.0
    if now_ts - t_at > MODEL_MAX_AGE_S:
        return True, "모델 %.1f일 — 금요일 학습이 빠졌다" % ((now_ts - t_at) / 86400)
    if mode == "score":
        return False, "강제 채점"
    now = _dt.datetime.utcfromtimestamp(now_ts)
    if now.weekday() == TRAIN_DOW and now.hour >= TRAIN_FROM_HOUR:
        t = _dt.datetime.utcfromtimestamp(t_at)
        if t.date() != now.date() or t.hour < TRAIN_FROM_HOUR:
            return True, "금요일 학습"
    return False, "금요일 모델로 채점만"


def load_cache(path):
    import pickle
    try:
        with open(path, "rb") as f:
            c = pickle.load(f)
        return c if isinstance(c, dict) else {}
    except Exception:  # noqa: BLE001 — 캐시가 없거나 깨졌으면 학습한다
        return {}


def save_cache(path, cache):
    import os
    import pickle
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "wb") as f:
        pickle.dump(cache, f, protocol=pickle.HIGHEST_PROTOCOL)


def _last_row(mk, C, D):
    """채점할 마지막 날 — 한국 장중(00:00~06:30Z)에 돌면 오늘 일봉이 덜 찼다 → 어제까지."""
    last = D - 1
    if mk == "kr":
        import datetime as _dt
        now = _dt.datetime.utcnow()
        kst_today = int((now + _dt.timedelta(hours=9)).strftime("%Y%m%d"))
        try:
            if now.hour < 7 and int(C.index[last]) >= kst_today and last > 0:
                last -= 1
        except (TypeError, ValueError):
            pass
    elif mk == "us":
        # [V33.926] 미국도 — 정규장 중·마감 직후(ET 16:15 전, 표준시 기준으로 넉넉히)에 돌면 오늘 봉이 덜 찼다 → 어제까지.
        import datetime as _dt
        now = _dt.datetime.utcnow()
        et = now - _dt.timedelta(hours=5)
        et_today = int(et.strftime("%Y%m%d"))
        try:
            if (et.hour * 60 + et.minute) < 16 * 60 + 15 and int(C.index[last]) >= et_today and last > 0:
                last -= 1
        except (TypeError, ValueError):
            pass
    return last


def _lgb_params(seed=7, reg=False):
    import os
    # [V33.636] ★정규화 강화를 기본으로★ — 10년 퍼지 전진(한국 · 표본 밖 1,856일): 5일 ① 53.63% vs 지금 53.65%(같음) · 20일 ① 53.15% vs 52.97% ·
    #   20일 ② 마지막 띠 −0.21% vs −0.60% · 적합 차(표본 안−밖) 5일 0.19→0.13 · 20일 0.26→0.19. 같거나 나은 성적에 덜 외운다(V33.558 연구 후보 lgb_reg 그대로).
    # [V33.642] ★더 강한 정규화(reg2)를 기본으로★ — 10년 퍼지 전진(로컬 회차 · 같은 피처·같은 분할):
    #   한국 적합 차 5일 0.125→0.066 · 20일 0.192→0.114 · 20일 ② 띠 3/4→4/4 · ① 53.63%→53.53%(같은 수준).
    #   미국 5일 ① 51.42%(t 3.34) ② 3/4 · 차 0.064 · 20일 ① 53.32%(t 8.34) ② 3/4 · 차 0.086. 덜 외우면서 성적은 유지.
    p = {"objective": "regression", "learning_rate": 0.03, "num_leaves": 7, "min_data_in_leaf": 3000,
         "feature_fraction": 0.5, "bagging_fraction": 0.7, "bagging_freq": 1, "lambda_l2": 30.0,
         "verbose": -1, "seed": seed, "num_threads": int(os.environ.get("OMNI_THREADS", "8"))}
    if reg:
        # (연구 비교) 한 단계 더 — 잎 5 · 잎당 최소 5,000행 · L2 60(V33.642 기본이 옛 reg 가 됐다)
        p.update({"num_leaves": 5, "min_data_in_leaf": 5000, "lambda_l2": 60.0, "feature_fraction": 0.4})
    return p


def beat_rate(scores, y, days, q=Q):
    """날마다 점수 상위 q 가 y(동료 순위 0~1) > 0.5 인 비율 → (평균, 표준오차, t, 날 수)."""
    per = []
    for d in days:
        a, b = scores[d], y[d]
        ok = np.isfinite(a) & np.isfinite(b)
        if ok.sum() < 20:
            continue
        aa, bb = a[ok], b[ok]
        k = max(1, int(round(len(aa) * q)))
        top = np.argsort(-aa)[:k]
        per.append(float(np.mean(bb[top] > 0.5)))
    v = np.array(per)
    if len(v) < 2:
        return {"mu": None, "lb": None, "t": None, "days": int(len(v))}
    mu, se = float(v.mean()), float(v.std(ddof=1) / math.sqrt(len(v)))
    return {"mu": round(mu, 4), "lb": round(mu - 1.96 * se, 4), "t": round((mu - 0.5) / se, 2) if se > 0 else None, "days": int(len(v))}


def gate1(br):
    return bool(br["lb"] is not None and br["lb"] > 0.5 and br["t"] is not None and br["t"] >= G1_T)


def decile_excess(scores, fwd, days, cost_rt, q=Q, step=H, band=None):
    """H일마다 다시 보는 상위 q 동일비중의 '유니버스 동일비중 대비 초과' (회전 비용 뺀 뒤) — 기간 목록.
    band=None: 매번 상위 q 로 통째 교체. band=b: 보유 종목은 상위 b 안에 있는 한 유지하고, 빈자리만 상위 q 의 최상위로 채운다."""
    prev, xs = None, []
    for d in days[::step]:
        a, r = scores[d], fwd[d]
        ok = np.isfinite(a) & np.isfinite(r)
        if ok.sum() < 20:
            continue
        idx = np.where(ok)[0]
        k = max(1, int(round(len(idx) * q)))
        order = idx[np.argsort(-a[idx])]
        if band is None or prev is None:
            top = set(order[:k].tolist())
        else:
            kb = max(k, int(round(len(idx) * band)))
            keep = prev & set(order[:kb].tolist())
            top = set(keep)
            for j in order:
                if len(top) >= k:
                    break
                top.add(int(j))
        turn = 1.0 if prev is None else len(top - prev) / float(k)
        xs.append(float(np.mean(r[list(top)]) - np.mean(r[idx])) - turn * cost_rt)
        prev = top
    return xs


def gate2(fold_x):
    vals = [x for x in fold_x if x is not None]
    pos = sum(1 for x in vals if x > 0)
    need = max(G2_MIN, int(math.ceil(G2_FRAC * len(vals))))
    return bool(len(vals) >= G2_MIN and pos >= need), pos, need


def gate3(picks, C, y_rank, dk_index):
    """라이브 장부 채점 — picks: [{day, top:[sym]}]. y_rank: 날짜×종목 동료 순위(라벨과 같은 정의). 채점 가능한 날만."""
    per = []
    col = {s: j for j, s in enumerate(C.columns)}
    for p in picks or []:
        d = dk_index.get(str(p.get("day")))
        if d is None:
            continue
        b = y_rank[d]
        js = [col[s] for s in (p.get("top") or []) if s in col and np.isfinite(b[col[s]])]
        if len(js) < 3:
            continue
        per.append(float(np.mean(b[js] > 0.5)))
    v = np.array(per)
    if len(v) < 2:
        return {"days": int(len(v)), "mu": None, "lb": None, "ok": False}
    mu, se = float(v.mean()), float(v.std(ddof=1) / math.sqrt(len(v)))
    lb = mu - 1.96 * se
    return {"days": int(len(v)), "mu": round(mu, 4), "lb": round(lb, 4), "ok": bool(len(v) >= G3_MIN_DAYS and lb > 0.5)}


# ── [V33.684] ★③ = 모의 시뮬레이션 · 맞춤 기준★ (사용자 10/27: "매매법 AI 처럼 OMNI 도 기준을 바꿔 — 기준 표본이 전체 시장일 수는 없다 ·
#   모의 시뮬레이션으로 테스트해"). 종전 ③(실시간 장부 30일 · 승률 하한 > 50%)은 백테스트 실력으로 30일 안에 넘을 확률이 미 5일 ≈7% ·
#   미 20일 ≈16% — 학습을 다시 해도 달력이 지나야만, 그것도 운이 좋아야 열렸다. 그리고 기준이 '시장 전체 중앙값' 이라 하락장에서 위험 큰
#   종목을 고르면 실력과 상관없이 졌다(실시간 미 5일 30.8%).
#   ★규칙은 데이터를 보기 전에 여기 고정한다★(바꾸려면 사용자 결정):
#     거래   퍼지 전진 표본 밖 점수의 그날 상위 10% 를 점수 순으로 산다 — 하루 신규 ≤ 6 · 동시 보유 ≤ 미 10 / 한 8 · 같은 종목은 앞 거래가
#            끝나야 다시 · 다음 날 종가 진입 · H일 보유 · 왕복 비용 뺌(실전 경로와 같은 상한)
#     기준   같은 날 · 같은 위험 묶음(20일 변동성 5분위 × 20일 수익 3분위 = 15칸, 그날까지 값만)에서 ★뽑히지 않은★ 종목 평균(5개 이상)
#     초과   x = 고른 종목 수익 − 그 칸 평균 → 달마다 평균 → 달 묶음 t (같은 날·같은 달 거래가 함께 움직여 거래별 t 가 부푸는 것을 막는다)
#     통과   앞 80% 달: 24달 이상 · 거래 가중 초과 > 0 · 달 묶음 t ≥ 2  그리고  뒤 20% 달: 초과 > 0
#     회수   실시간 장부(같은 맞춤 기준) 10일 이상인데 평균 초과 < 0 → 발언 회수(워커가 다시 판정)
SIM_CAP_DAY = 6
SIM_CAP_OPEN = {"us": 10, "kr": 8}
SIM_MIN_CTRL = 5
SIM_MIN_MONTHS = 24
SIM_T = 2.0
SIM_LATE = 0.2
SIM_MONTH_MIN = 3
LIVE_REVOKE_DAYS = 10
N_BUCKET = 15
# [V33.685] ★어떤 국면에서도★(사용자 10/27) — 국면 = 매매법 AI 와 같은 5종(폭등·상승·보합·하락·폭락 · 동일가중 지수 200/50일선 + 급변).
#   사전 등록: ① 어느 국면도 '확실히 지지 않는다'(거래 ≥ REG_MIN_N 인 국면의 맞춤 초과 t > −2)
#             ② ★오늘 국면★ 의 맞춤 초과 > 0(그 국면 거래 ≥ REG_MIN_N 일 때 · 적으면 전체 판정에 맡김) — 회차마다 오늘 국면을 다시 본다
REG_MIN_N = 60
REG_KO = {"SURGE": "폭등", "BULL": "상승", "NEUTRAL": "보합", "BEAR": "하락", "CRASH": "폭락"}
# ── [V33.860] ★③ 손절 넣은 모의(측정만 · 판정에 안 씀)★ — 평가(11/21): ③ 는 5/20일을 손절 없이 들고 가정하는데, 실전 OMNI-Q 진입은
#   워커 checkExit 의 손절(미 −5% · 한 −4% 와 ATR 중 타이트한 쪽) · EOD-GAP(마감 25분 전 손절 여유 < R 의 35% → 종가 전량)에 먼저 잘린다
#   (라이브 60일 OMNI_Q 청산 50건: STOP 20건 평균 −5.5/−4.7% · EOD-GAP 10건 −3.5% · TREND-EXIT 15건 +2.1~2.8%).
#   같은 선택·같은 비용으로 일봉 OHLC 를 따라가며 근사한다:
#     손절가 sl = max(진입 − atrMult×ATR14, 진입×(1 − pct))  (워커 _entryStopPrice · trendRules / trendRulesKR)
#     매일  시가 ≤ sl → 시가 청산(갭) · 저가 ≤ sl → sl 청산 · 종가 − sl < 0.35×(진입 − sl) → 종가 청산(EOD-GAP) · 아니면 H일 끝 종가
#   근사에서 빠진 것: +1R 분할익절(tp1) 뒤 MA20 이탈(TREND-EXIT) · 트레일 · 본전락 · 장중 순서 — 손절 쪽만 보수적으로 잰다.
#   선택은 무손절 모의와 같다(손절로 빈 자리를 다시 채우지 않는다).
# [V33.863] 실전 OMNI-Q 손절을 바꿨다(워커 OMQ_STOP): 진입가 − 3×ATR · 재난 하한 −15% · EOD-GAP 없음 → 모의도 같은 자로 잰다(종전 美 5%/2×ATR · 韓 4%/1.7×ATR · EOD 0.35R)
STOP_RULES = {"us": {"pct": 0.15, "atr": 3.0}, "kr": {"pct": 0.15, "atr": 3.0}}
EOD_GAP_RATIO = -9.0   # 끔(종가가 손절선 밑일 때만 — 그 전에 손절/갭에 걸린다)
_PX = {}   # 시장별 {o,h,l,c,atr} 넓은 배열(날짜×종목) — run() 이 sim_gate 전에 채운다


def stop_px(P, C):
    """build_wide 표 → 손절 모의용 배열. ATR14 = 참 범위의 14일 단순 평균(그날까지)."""
    import pandas as pd
    Hh = P["high"].reindex_like(C).values.astype(float)
    Ll = P["low"].reindex_like(C).values.astype(float)
    Oo = P["open"].reindex_like(C).values.astype(float)
    Cc = C.values.astype(float)
    pc = np.vstack([np.full((1, Cc.shape[1]), np.nan), Cc[:-1]])
    tr = np.fmax(Hh - Ll, np.fmax(np.abs(Hh - pc), np.abs(Ll - pc)))
    atr = pd.DataFrame(tr).rolling(14, min_periods=10).mean().values
    return {"o": Oo, "h": Hh, "l": Ll, "c": Cc, "atr": atr}


def stop_returns(px, ds, js, hs, mk):
    """거래(진입 신호일 d · 종목 j · 보유 h)마다 손절 넣은 수익과 청산 사유(0=끝까지 · 1=손절 · 2=갭 손절 · 3=EOD-GAP)·보유 일수.
    진입 = d+1 종가 · 경로 = d+2 … d+h+1. 경로 값이 비면 그날은 건너뛴다(끝 종가가 무손절 수익과 같다)."""
    rl = STOP_RULES.get(mk, STOP_RULES["us"])
    ds, js, hs = np.asarray(ds, int), np.asarray(js, int), np.asarray(hs, int)
    D = px["c"].shape[0]
    e = px["c"][np.minimum(ds + 1, D - 1), js]
    a = px["atr"][np.minimum(ds + 1, D - 1), js]
    sl = np.fmax(e * (1 - rl["pct"]), np.where(np.isfinite(a), e - rl["atr"] * a, -np.inf))
    hm = int(hs.max()) if len(hs) else 0
    off = np.arange(1, hm + 1)[None, :]
    tt = np.minimum(ds[:, None] + 1 + off, D - 1)
    live = off <= hs[:, None]
    jj = js[:, None]
    O, L, Cl = px["o"][tt, jj], px["l"][tt, jj], px["c"][tt, jj]
    s2 = sl[:, None]
    gap = live & (O <= s2)
    hit = live & ~gap & (L <= s2)
    eod = live & ~gap & ~hit & ((Cl - s2) < EOD_GAP_RATIO * (e - sl)[:, None])
    ev = gap | hit | eod
    first = np.where(ev.any(axis=1), ev.argmax(axis=1), -1)
    rows = np.arange(len(ds))
    fc = first.clip(0)
    px_out = np.where(gap[rows, fc], O[rows, fc], np.where(hit[rows, fc], sl, Cl[rows, fc]))
    end = px["c"][np.minimum(ds + 1 + hs, D - 1), js]
    ret = np.where(first >= 0, px_out / e - 1.0, end / e - 1.0)
    why = np.where(first < 0, 0, np.where(gap[rows, fc], 2, np.where(hit[rows, fc], 1, 3)))
    held = np.where(first >= 0, fc + 1, hs)
    return ret, why, held


def _stop_sim(px, rows, dates, mk, cost):
    """sim_gate 의 거래(rows: d, j, h, 칸 평균, 무손절 수익)로 손절 모의 요약 — 무손절 모의와 같은 자(맞춤 초과 · 달 묶음 t · 뒤 20%)."""
    if px is None or len(rows) < 30:
        return None
    A = np.array(rows, dtype=float)
    ds, js, hs, ctrl, r0 = A[:, 0].astype(int), A[:, 1].astype(int), A[:, 2].astype(int), A[:, 3], A[:, 4]
    rs, why, held = stop_returns(px, ds, js, hs, mk)
    rs = np.where(np.isfinite(rs), rs, r0)
    x = rs - ctrl
    mo = np.array([int(str(dates[int(d)])[:6]) for d in ds])
    months = sorted(set(mo.tolist()))
    cut = months[int(len(months) * (1 - SIM_LATE))] if len(months) >= 5 else months[-1]
    early, late = mo < cut, mo >= cut
    es = _month_stats(x[early], mo[early])
    late_mx = round(float(x[late].mean()), 5) if late.sum() else None
    ex = {}
    for k_, nm in ((0, "hold"), (1, "stop"), (2, "gap"), (3, "eod")):
        m_ = why == k_
        ex[nm] = {"n": int(m_.sum()), "mean": round(float(rs[m_].mean()), 5) if m_.any() else None}
    net = rs - cost
    out = {"rule": dict(STOP_RULES.get(mk, STOP_RULES["us"]), eod=EOD_GAP_RATIO), "n": int(len(rs)),
           "mx": _month_stats(x, mo).get("mx"), "net": round(float(net.mean()), 5), "win": round(float((x > 0).mean()), 4),
           "absWin": round(float((net > 0).mean()), 4), "absWin0": round(float((r0 - cost > 0).mean()), 4),
           "early": es, "lateMx": late_mx, "held": round(float(held.mean()), 2), "exits": ex,
           "stopFrac": round(float((why > 0).mean()), 4)}
    out["okIf"] = bool((es.get("mN") or 0) >= SIM_MIN_MONTHS and (es.get("mx") or 0) > 0 and (es.get("mT") or 0) >= SIM_T and (late_mx or 0) > 0)
    return out


def market_regime(C):
    """매매법 AI(playbook_sim._regime)와 같은 정의 → 날짜별 국면 문자열 배열."""
    r = C.pct_change(fill_method=None).mean(axis=1).fillna(0)
    idx = (1 + r).cumprod()
    m200, m50 = idx.rolling(200, min_periods=120).mean(), idx.rolling(50, min_periods=40).mean()
    up = m50 > m50.shift(10)
    reg = np.where((idx > m200) & up, "BULL", np.where((idx < m200) & ~up, "BEAR", "NEUTRAL"))
    r5 = (1 + r).rolling(5).apply(np.prod, raw=True) - 1
    crash = ((r <= -0.025) | (r5 <= -0.06)).astype(float).rolling(3, min_periods=1).max() > 0
    surge = ((r >= 0.025) | (r5 >= 0.06)).astype(float).rolling(3, min_periods=1).max() > 0
    return np.where(crash.values, "CRASH", np.where(surge.values, "SURGE", reg))


# [V33.686] ★맞춤 라벨 후보★ — 지금 모델은 '그날 시장 전체 중앙값' 을 이기도록 배우는데, ③ 은 '같은 날 같은 위험 묶음' 대비로 잰다.
#   배우는 목표와 재는 잣대가 다르다. 후보 = (수익 − 같은 날·같은 묶음 평균)의 그날 순위. ★사전 등록 채택★: 그 머리의 지금 모델이 ③ 미달이고
#   후보가 ③ 통과(국면 규칙 포함) · ① 통과(종전 정의: 시장 전체 대비 상위 10% 승률) · ② 통과일 때만 그 머리를 후보로 바꾼다. 끄기 OMNIQ_MATCH=0.
MATCH_CAND = os.environ.get("OMNIQ_MATCH", "1") != "0"


def matched_rank(fwd, bk):
    """날짜×종목: (수익 − 그날 같은 위험 묶음 평균)의 그날 백분위 순위. 묶음 종목 5개 미만이면 NaN."""
    D, S = fwd.shape
    out = np.full((D, S), np.nan, dtype=np.float32)
    for d in range(D):
        r, b = fwd[d], bk[d]
        ok = np.isfinite(r) & np.isfinite(b)
        if ok.sum() < 20:
            continue
        kb = b[ok].astype(int)
        sm, ct = np.bincount(kb, weights=r[ok], minlength=N_BUCKET), np.bincount(kb, minlength=N_BUCKET)
        x = np.full(S, np.nan)
        good = ct[kb] >= SIM_MIN_CTRL
        idx = np.where(ok)[0]
        x[idx[good]] = r[ok][good] - (sm[kb] / np.maximum(ct[kb], 1))[good]
        m = np.isfinite(x)
        if m.sum() < 20:
            continue
        o = np.argsort(np.argsort(x[m]))
        out[d, np.where(m)[0]] = (o + 0.5) / m.sum()
    return out


# [V33.688] ★점수 변형 후보(재학습 없음)★ — 표본 밖 점수 행렬을 그대로 바꿔 ③①② 를 다시 잰다. ★사전 등록★: 그 머리가 아직 ③ 미달일 때만,
#   정해진 순서(blend → neutral → blendN)로 재서 ③①② 모두 통과하는 첫 후보를 채택. 실전 점수도 같은 변형을 최종 모델 출력에 건다.
#   blend  = 5일·20일 머리 그날 순위의 평균(매매법시뮬에서 한국 'avg 머리' 가 검증 상위였다)
#   neutral = 점수 − 같은 날·같은 위험 묶음 평균 점수(묶음 안에서 고르기 — ③ 잣대와 같은 축)
#   blendN = blend 뒤 neutral
SCORE_VARIANTS = ("blend", "neutral", "blendN")


def _rank_rows(a):
    out = np.full(a.shape, np.nan, dtype=np.float32)
    for d in range(a.shape[0]):
        m = np.isfinite(a[d])
        if m.sum() >= 2:
            o = np.argsort(np.argsort(a[d, m]))
            out[d, np.where(m)[0]] = (o + 0.5) / m.sum()
    return out


def _neutral_rows(a, bk):
    out = np.full(a.shape, np.nan, dtype=np.float32)
    for d in range(a.shape[0]):
        x, b = a[d], bk[d]
        ok = np.isfinite(x) & np.isfinite(b)
        if ok.sum() < 20:
            continue
        kb = b[ok].astype(int)
        sm, ct = np.bincount(kb, weights=x[ok], minlength=N_BUCKET), np.bincount(kb, minlength=N_BUCKET)
        out[d, np.where(ok)[0]] = x[ok] - sm[kb] / np.maximum(ct[kb], 1)
    return out


def bucket_recent(bk, last, look=5):
    """오늘 행의 위험 묶음 — 오늘 봉이 아직 없는 종목은 최근 look 일 안의 마지막 묶음(V33.689: 한국 450 중 120종목만 채점된 것 수리)."""
    row = bk[last].copy()
    for b in range(1, look + 1):
        if last - b < 0:
            break
        m = ~np.isfinite(row)
        if not m.any():
            break
        row[m] = bk[last - b][m]
    return row


def score_variant(kind, a5, a20, bk):
    """날짜×종목 점수 행렬(또는 1행) → 변형. a5·a20 은 같은 모양."""
    if kind in ("blend", "blendN"):
        r5, r20 = _rank_rows(a5), _rank_rows(a20)
        a = np.where(np.isfinite(r5) & np.isfinite(r20), (r5 + r20) / 2.0, np.nan).astype(np.float32)
    else:
        a = a5
    if kind in ("neutral", "blendN"):
        a = _neutral_rows(a, bk)
    return a


def regime_now(g3, reg_now):
    """오늘 국면으로 ③ 의 '오늘 국면' 판정을 다시 매긴다(평일 채점만 회차도). g3 는 sim_gate 결과."""
    if not g3 or g3.get("kind") != "sim":
        return g3
    g3 = dict(g3)
    by = {b["reg"]: b for b in (g3.get("byReg") or [])}
    b = by.get(reg_now)
    g3["regNow"] = reg_now
    g3["nowOk"] = bool(b is None or b["n"] < REG_MIN_N or (b.get("mean") or 0) > 0)
    g3["ok"] = bool(g3.get("allOk") and g3.get("regOk") and g3["nowOk"])
    return g3
# 전환 스위치 — "sim": ③ = 모의 시뮬레이션(위) · 실시간 장부 = 회수 장치 / "live": 종전 ③(실시간 30일) · 모의 결과는 g3sim 으로 기록만
# [V33.687] "auto"(기본) = ★머리별★: 모의 ③ 통과 머리는 모의 판정(정식 발언 가능 · 회수 장치) · 미통과 머리는 종전 판정 그대로(잠정이 섀도우로 떨어지지 않게)
#   — 측정 회차(V33.684 run 40454017140) 미 5일·20일 통과 · 한 5일·20일 미달 확인 뒤 전환.
G3_MODE = os.environ.get("OMNIQ_G3", "auto")


def risk_buckets(C):
    """날짜×종목 위험 묶음 번호(0~14) — 20일 변동성 5분위 × 20일 수익 3분위. 그날 종가까지만 쓴다."""
    r = C.pct_change(fill_method=None)
    v = r.rolling(20, min_periods=15).std().rank(axis=1, pct=True).values
    m = (C / C.shift(20) - 1.0).rank(axis=1, pct=True).values
    return np.floor(np.clip(v, 0, 0.9999) * 5) * 3 + np.floor(np.clip(m, 0, 0.9999) * 3)


def _ctrl(r, b, ok, picked):
    """그날 칸마다 뽑히지 않은 종목의 (합, 수)."""
    msk = ok.copy()
    msk[picked] = False
    kb = b[msk].astype(int)
    return np.bincount(kb, weights=r[msk], minlength=N_BUCKET), np.bincount(kb, minlength=N_BUCKET)


def _month_stats(xs, mo):
    """거래 초과 xs 를 달 mo 로 묶어 {mx: 거래 가중 평균, mT: 달 묶음 t, mN: 달 수, mWin: 이긴 달}."""
    ms, ws = [], []
    for m_ in sorted(set(mo.tolist())):
        sel = mo == m_
        if sel.sum() < SIM_MONTH_MIN:
            continue
        ms.append(float(xs[sel].mean())); ws.append(float(sel.sum()))
    if len(ms) < 3:
        return {"mN": len(ms), "mx": None, "mT": None, "mWin": None}
    a, w = np.array(ms), np.array(ws)
    sd = float(a.std(ddof=1))
    return {"mN": int(len(a)), "mx": round(float((a * w).sum() / w.sum()), 5), "mT": round(float(a.mean() / (sd / math.sqrt(len(a)))), 2) if sd > 0 else 0.0,
            "mWin": int((a > 0).sum())}


def sim_gate(scores, tdays, fwd, bk, dates, mk, h, cost, reg=None, px=None):
    """③ 모의 시뮬레이션 · 맞춤 기준(위 규칙) → 판정 dict. scores: 표본 밖 점수(날짜×종목) · fwd: 다음 날 종가 진입 H일 수익.
    [V33.860] px(없으면 _PX[mk]) 가 있으면 같은 거래를 손절·EOD-GAP 넣어 다시 잰 결과를 out["stopSim"] 에 싣는다(판정엔 안 씀)."""
    busy, opn, rows, srows = {}, [], [], []
    for d in sorted(set(int(x) for x in tdays)):
        a, r, b = scores[d], fwd[d], bk[d]
        ok = np.isfinite(a) & np.isfinite(r) & np.isfinite(b)
        if ok.sum() < 20:
            continue
        idx = np.where(ok)[0]
        k = max(1, int(round(len(idx) * Q)))
        top = idx[np.argsort(-a[idx])[:k]]
        sums, cnt = _ctrl(r, b, ok, top)
        opn = [x for x in opn if x > d]
        n_day = 0
        for j in top:
            j = int(j)
            if busy.get(j, -1) > d:
                continue
            if n_day >= SIM_CAP_DAY or len(opn) >= SIM_CAP_OPEN.get(mk, 10):
                break
            kk = int(b[j])
            if cnt[kk] < SIM_MIN_CTRL:
                continue
            rows.append((d, float(r[j]) - cost, float(r[j]) - float(sums[kk] / cnt[kk])))
            hd = int(h[d]) if hasattr(h, "__len__") else h   # [V33.690] 날마다 보유 기간이 다를 수 있다(crashH5)
            srows.append((d, j, hd, float(sums[kk] / cnt[kk]), float(r[j])))   # [V33.860] 손절 모의용(같은 선택)
            busy[j] = d + hd + 1
            opn.append(d + hd + 1)
            n_day += 1
    out = {"kind": "sim", "ok": False, "n": len(rows), "h": (h if not hasattr(h, "__len__") else "mix"), "needMonths": SIM_MIN_MONTHS, "needT": SIM_T, "late": SIM_LATE}
    if len(rows) < 30:
        return out
    arr = np.array(rows)
    mo = np.array([int(str(dates[int(d)])[:6]) for d in arr[:, 0]])
    months = sorted(set(mo.tolist()))
    cut = months[int(len(months) * (1 - SIM_LATE))] if len(months) >= 5 else months[-1]
    early, late = mo < cut, mo >= cut
    es, ls = _month_stats(arr[early, 2], mo[early]), _month_stats(arr[late, 2], mo[late])
    late_mx = round(float(arr[late, 2].mean()), 5) if late.sum() else None
    out.update({"mx": _month_stats(arr[:, 2], mo).get("mx"), "net": round(float(arr[:, 1].mean()), 5), "win": round(float((arr[:, 2] > 0).mean()), 4),
                "early": es, "lateMx": late_mx, "lateN": int(late.sum()), "lateMonths": ls.get("mN"), "from": int(months[0]), "cut": int(cut),
                "to": int(months[-1])})
    out["allOk"] = bool((es.get("mN") or 0) >= SIM_MIN_MONTHS and (es.get("mx") or 0) > 0 and (es.get("mT") or 0) >= SIM_T and (late_mx or 0) > 0)
    by = []
    if reg is not None:
        rg = np.array([reg[int(d)] for d in arr[:, 0]])
        for r_ in ("SURGE", "BULL", "NEUTRAL", "BEAR", "CRASH"):
            x = arr[rg == r_, 2]
            if not len(x):
                continue
            sd = float(x.std(ddof=1)) if len(x) > 2 else 0.0
            by.append({"reg": r_, "ko": REG_KO[r_], "n": int(len(x)), "mean": round(float(x.mean()), 5),
                       "t": round(float(x.mean() / (sd / math.sqrt(len(x)))), 2) if sd > 0 else 0.0, "win": round(float((x > 0).mean()), 3)})
    out["byReg"] = by
    out["regMinN"] = REG_MIN_N
    out["regOk"] = bool(not any(b["n"] >= REG_MIN_N and b["t"] <= -2 for b in by))
    try:   # [V33.860] 측정만 — 실패해도 ③ 판정은 그대로
        ss = _stop_sim(px if px is not None else _PX.get(mk), srows, dates, mk, cost)
        if ss is not None:
            out["stopSim"] = ss
    except Exception:  # noqa: BLE001
        pass
    return regime_now(dict(out, ok=False), str(reg[-1]) if reg is not None and len(reg) else None)


def live_matched(picks, C, fwd, bk, y_rank):
    """실시간 장부(학습기가 올린 '그날 상위 10%')를 같은 맞춤 기준으로 채점 → {days, mx(평균 초과), mu/lb(종전 동료 승률 · 표시용)}.
    아직 H일이 안 지난 날은 fwd 가 비어 빠진다."""
    col = {s: j for j, s in enumerate(C.columns)}
    dk = {str(k2): i for i, k2 in enumerate(C.index)}
    per, beat = [], []
    for p in picks or []:
        d = dk.get(str(p.get("day")))
        if d is None:
            continue
        r, b = fwd[d], bk[d]
        ok = np.isfinite(r) & np.isfinite(b)
        js = [col[s] for s in (p.get("top") or []) if s in col and ok[col[s]]]
        if len(js) < 3:
            continue
        sums, cnt = _ctrl(r, b, ok, np.array(js, dtype=int))
        xs = [float(r[j] - sums[int(b[j])] / cnt[int(b[j])]) for j in js if cnt[int(b[j])] >= SIM_MIN_CTRL]
        if len(xs) < 3:
            continue
        per.append(float(np.mean(xs)))
        yr = y_rank[d]
        beat.append(float(np.mean([yr[j] > 0.5 for j in js if np.isfinite(yr[j])] or [np.nan])))
    g = {"days": len(per), "mx": round(float(np.mean(per)), 5) if per else None, "needDays": LIVE_REVOKE_DAYS}
    bv = np.array([x for x in beat if np.isfinite(x)])
    g["mu"] = round(float(bv.mean()), 4) if len(bv) else None
    g["revoke"] = bool(g["days"] >= LIVE_REVOKE_DAYS and g["mx"] is not None and g["mx"] < 0)
    return g


def speak_of(gate):
    return bool((gate.get("g1") or {}).get("ok") and (gate.get("g2") or {}).get("ok") and (gate.get("g3") or {}).get("ok")
                and not (gate.get("g3live") or {}).get("revoke"))


def _fit_lgb(X, y, objective="regression", rounds=300, weight=None, seed=7, reg=False):
    import lightgbm as lgb
    p = _lgb_params(seed, reg=reg)
    p["objective"] = objective
    return lgb.train(p, lgb.Dataset(X, label=y, weight=weight), num_boost_round=rounds)


class DoubleEnsemble:
    """Qlib DEnsembleModel 의 핵심을 옮긴 것(MIT, microsoft/qlib) — 하위 LightGBM K 개를
    ① 표본 재가중(SR): 앞 모델의 학습 손실 곡선(끝 손실 + 감소 정도)을 구간으로 나눠, 잘 못 맞히는 구간에 무게를 더 준다(감쇠)
    ② 피처 선택(FS): 피처를 섞었을 때 손실이 얼마나 느는지(g)로 구간을 나눠, 덜 중요한 구간일수록 덜 뽑는다
    로 차례로 만들고 예측을 평균한다. 계산량 때문에 SR 곡선·FS 는 표본 일부(최대 4만 행)로 잰다."""
    def __init__(self, k=DE_K, rounds=300, seed=7):
        self.k, self.rounds, self.seed = k, rounds, seed
        self.models, self.feats = [], []

    def fit(self, X, y):
        rng = np.random.default_rng(self.seed)
        n, f = X.shape
        w = np.ones(n, dtype=np.float32)
        feats = np.arange(f)
        sub = rng.choice(n, size=min(n, 40000), replace=False)
        for i in range(self.k):
            m = _fit_lgb(X[:, feats], y, rounds=self.rounds, weight=w, seed=self.seed + i)
            self.models.append(m)
            self.feats.append(feats.copy())
            if i == self.k - 1:
                break
            # ① SR — 손실 곡선(5개 지점)
            pts = [max(1, int(self.rounds * r)) for r in (0.2, 0.4, 0.6, 0.8, 1.0)]
            Lc = np.stack([(m.predict(X[sub][:, feats], num_iteration=t) - y[sub]) ** 2 for t in pts], axis=1)
            l_end = Lc[:, -1]
            l_dec = Lc[:, 0] - Lc[:, -1]
            h = 0.5 * _rank01(l_end) + 0.5 * (1.0 - _rank01(l_dec))
            bins = np.minimum((h * DE_SR_BINS).astype(int), DE_SR_BINS - 1)
            hb = np.array([h[bins == b].mean() if np.any(bins == b) else 0.0 for b in range(DE_SR_BINS)])
            wb = 1.0 / (0.9 ** (i + 1) * hb + 0.1)
            # 전체 표본에 무게를 주려면 전체 손실이 필요하다 — 마지막 지점만 전체로 잰다(비용 절충)
            l_all = (m.predict(X[:, feats]) - y) ** 2
            b_all = np.minimum((_rank01(l_all) * DE_SR_BINS).astype(int), DE_SR_BINS - 1)
            w = wb[b_all].astype(np.float32)
            w = w / w.mean()
            # ② FS — 섞었을 때 손실 증가
            base = float(np.mean(l_end))
            g = np.zeros(len(feats))
            Xs = X[sub][:, feats].copy()
            for j in range(len(feats)):
                col = Xs[:, j].copy()
                Xs[:, j] = rng.permutation(col)
                g[j] = float(np.mean((m.predict(Xs) - y[sub]) ** 2)) - base
                Xs[:, j] = col
            order = np.argsort(-g)
            chunks = np.array_split(order, DE_FS_BINS)
            keep = []
            for b, ch in enumerate(chunks):
                kk = max(1, int(round(len(ch) * DE_FS_RATIO[b])))
                keep += list(rng.choice(ch, size=min(len(ch), kk), replace=False))
            feats = feats[np.sort(np.array(keep))]
        return self

    def predict(self, X):
        return np.mean([m.predict(X[:, fs]) for m, fs in zip(self.models, self.feats)], axis=0)


def _rank01(v):
    r = np.argsort(np.argsort(v))
    return r / max(1, len(v) - 1)


def _auc(p, yb):
    pos, neg = p[yb == 1], p[yb == 0]
    if len(pos) < 10 or len(neg) < 10:
        return None
    r = _rank01(np.concatenate([pos, neg])) * (len(pos) + len(neg) - 1) + 1
    return float((r[:len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def _imp_top(bst, names, k=40):
    """[V33.615] 5일 머리 모델의 gain 중요도 상위 k — 화면용(판정에 안 씀)."""
    try:
        g = bst.feature_importance("gain")
        tot = float(g.sum()) or 1.0
        idx = np.argsort(-g)[:k]
        return [{"name": str(names[i]), "share": round(float(g[i]) / tot, 4)} for i in idx]
    except Exception:  # noqa: BLE001
        return None


STRUCT_MAX_TREES = 240


def _struct(bst, names, max_trees=STRUCT_MAX_TREES):
    """[V33.631] ★모델 구조 전부(화면용 · 판정에 안 씀)★ — 사용자(10/16) "옛날 OMNI 처럼 노드들을 볼 수 있게".
    피처 전체 이름 · gain 비중 · 분기 수 · 나무마다 실제 분기 피처 번호(앞 max_trees 그루) · 잎 수. 실패하면 None(화면은 종전 요약)."""
    try:
        g = np.asarray(bst.feature_importance("gain"), dtype=float)
        sp = np.asarray(bst.feature_importance("split"), dtype=float)
        tot = float(g.sum()) or 1.0
        dm = bst.dump_model(num_iteration=-1)
        trees, leaves = [], []
        for ti in dm.get("tree_info", []):
            fs_, nl = [], [0]

            def walk(nd):
                if "split_feature" in nd:
                    fs_.append(int(nd["split_feature"]))
                    walk(nd.get("left_child") or {})
                    walk(nd.get("right_child") or {})
                elif "leaf_index" in nd or "leaf_value" in nd:
                    nl[0] += 1
            walk(ti.get("tree_structure") or {})
            leaves.append(nl[0])
            if len(trees) < max_trees:
                trees.append(fs_)
        return {"feat": [str(x) for x in names], "gain": [round(float(x) / tot, 5) for x in g], "split": [int(x) for x in sp],
                "trees": trees, "nTrees": len(leaves), "leaves": round(float(np.mean(leaves)), 1) if leaves else None}
    except Exception:  # noqa: BLE001
        return None


INSIDER = {}   # [V33.642] 시장별 {종목: [[공개 다음날 yyyymmdd, 매수 금액 $], ...]} — 미국 SEC Form 4 공개시장 매수(P). omniq_gha 가 넣는다(없으면 피처 없음)


def _insider_feats(P, mk, log):
    """[V33.642] ★내부자 공개시장 매수 피처★ — 10년 실측(2016~2026 · 미국 471종목 · 8,673건): 공시 다음날 진입 60일 초과 +1.97%(t 7.8) ·
    20일 +0.58%(t 4.6) · 앞 55%/뒤 45% 둘 다 양수. 그날까지 공개된 것만(미래 안 봄). 이름 in_*: 최근 60·20 거래일 매수 금액(log) · 건수."""
    import pandas as pd
    ins = INSIDER.get(mk) or {}
    if not ins:
        return []
    C = P["close"]
    idx = [int(str(d)[:8]) for d in C.index]
    V = pd.DataFrame(0.0, index=C.index, columns=C.columns)
    N = pd.DataFrame(0.0, index=C.index, columns=C.columns)
    import bisect
    hit = 0
    for s_, evs in ins.items():
        if s_ not in V.columns:
            continue
        for d, val in evs:
            i = bisect.bisect_left(idx, int(d))
            if i >= len(idx):
                continue
            V.iat[i, V.columns.get_loc(s_)] += float(val or 0)
            N.iat[i, N.columns.get_loc(s_)] += 1
            hit += 1
    if not hit:
        return []
    ok = C.notna()
    out = []
    for w in (60, 20):
        out.append(("in_val%d" % w, np.log1p(V.rolling(w, min_periods=1).sum()).where(ok)))
        out.append(("in_n%d" % w, N.rolling(w, min_periods=1).sum().where(ok)))
    log("      내부자 매수 피처 %d개(사건 %d)" % (len(out), hit))
    return out


EVENTS = {}   # [V33.615] 시장별 {"earn": {...}, "news": {...}} — omniq_gha 가 학습 전에 넣는다(실적·뉴스 피처)


def _pb_feats(P):
    """[V33.615] ★매매법 신호 피처★ — 매매법 AI 도감 17종의 '오늘 뜸'(0/1) + '최근 5일 안에 뜬 횟수'.
    OMNI-Q 가 매매법 AI 의 후보 선별기이므로, 어떤 매매법 셋업이 걸린 종목이 실제로 올랐는지를 같이 배운다. 이름 pb_* / pb5_*."""
    import strategy_catalog as CAT
    sig = CAT.signals({k: P[k] for k in ("open", "high", "low", "close", "volume") if k in P})
    out = []
    for pid, S in sig.items():
        f = S.astype(float)
        out.append(("pb_" + pid, f.where(P["close"].notna())))
        out.append(("pb5_" + pid, f.rolling(5, min_periods=1).sum().where(P["close"].notna())))
    return out


def _event_feats(P, mk, log):
    """[V33.615] ★실적(미국) · 뉴스(한국) 피처★ — omni.earn_feats / news_feats 를 그날까지만(미래 안 봄). 이름 ev_*."""
    import omni
    import pandas as pd
    ev = EVENTS.get(mk) or {}
    ear, nws = ev.get("earn") or {}, ev.get("news") or {}
    if not ear and not nws:
        return []
    C = P["close"]
    cols = {}
    t0 = time.time()
    for s_ in C.columns:
        pe, pn = ear.get(s_), nws.get(s_)
        if not pe and not pn:
            continue
        rows = []
        for dk in C.index:
            r = {}
            if pe:
                r.update(omni.earn_feats(pe, dk))
            if pn:
                r.update(omni.news_feats(pn, dk))
            rows.append(r)
        df = pd.DataFrame(rows, index=C.index)
        for k in df.columns:
            cols.setdefault(k, {})[s_] = df[k]
    out = []
    for k, d in cols.items():
        F = pd.DataFrame(d).reindex(index=C.index, columns=C.columns)
        if F.notna().mean().mean() >= 0.05:
            out.append(("ev_" + k, F))
    log("      실적·뉴스 피처 %d개(%.0fs)" % (len(out), time.time() - t0))
    return out


# ── [V33.620] ★거시·섹터 피처★ — 사용자 10/15 "섹터·미국/한국·물가지수 발표 대응 · 악재면 헬스케어·보험·은행·필수소비재 · 금리 인하면 기술주 · 서프라이즈엔 다르게".
#   OMNI-Q 피처는 전부 '그날 종목 간 순위' 다. 그날 모든 종목에 같은 값(CPI 서프라이즈 하나)은 순위로 바꾸면 전부 0.5 — 아무것도 못 배운다.
#   그래서 거시는 ★종목별 민감도 × 지금 거시 상태★ 로 넣는다(그 거시에서 '어느 종목이 이득인가'):
#     민감도 = 120일 베타(시장 SPY · 금리 TLT · 금 GLD) · 섹터 = 250일 상관이 가장 큰 섹터 ETF(XL* 11 + SMH · 21일마다 과거만으로 다시 정함 ·
#     한국은 전날 미국 섹터 ETF 와의 상관) · 거시 상태 = TLT·SPY 수익 · 시장 스트레스(60일 낙폭 + 20일 변동) · 연방기금금리 60일 변화 ·
#     발표 서프라이즈(CPI·근원 CPI·PPI·실업률·고용 — 실제 변화 − 직전 6개월 추세, 표준화 · 발표 뒤 10일 반감) — FRED 무료(합의 예측치 없음 → 추세가 기대).
#   발표일은 보수적으로 늦게 잡는다(미래 정보 누출 없음). 미국 = 그날 종가 · 한국 = 전날 미국 마감까지만. 끄려면 OMNIQ_MACRO=0.
SECTOR_NOW = {}   # 시장별 {종목: 섹터 ETF}
SECTOR_IDX = {}   # [V33.740] 시장별 날짜×종목 섹터 번호와 섹터 20일 강도 순위 — 국면 전략(regime_sleeve)의 '강한 업종 주도주' 거름이 쓴다(과거 250일만 · 미래 정보 없음)
MACRO = {}   # omniq_gha 가 넣는다: {"etf": {sym: {daykey: close}}, "fred": {id: [(YYYY-MM-DD, v), ...]}}
SECTOR_ETFS = ("XLK", "XLV", "XLF", "XLP", "XLE", "XLU", "XLI", "XLY", "XLB", "XLRE", "XLC", "SMH")
DEFENSIVE = ("XLV", "XLP", "XLU")
GROWTH = ("XLK", "XLC", "SMH")
FRED_IDS = {"CPIAUCSL": (15, "pct"), "CPILFESL": (15, "pct"), "PPIFIS": (16, "pct"), "UNRATE": (8, "diff"), "PAYEMS": (8, "diff")}   # (발표일 근사 = 다음 달 그 날짜 · 보수적, 변화 방식)


def fetch_fred(log=print):
    """FRED CSV(키 없음) — 월별 거시 + 일별 연방기금금리(DFF). 실패한 계열은 빠진다."""
    import urllib.request
    out = {}
    for sid in list(FRED_IDS) + ["DFF"]:
        try:
            req = urllib.request.Request("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + sid, headers={"User-Agent": "ai-trader-worker omniq (github actions)"})
            t = urllib.request.urlopen(req, timeout=60).read().decode()
            rows = []
            for ln in t.splitlines()[1:]:
                a = ln.split(",")
                if len(a) >= 2 and a[0][:2] in ("19", "20"):
                    try:
                        rows.append((a[0], float(a[1])))
                    except ValueError:
                        pass
            out[sid] = rows[-400:] if sid != "DFF" else rows[-2000:]
        except Exception as e:  # noqa: BLE001
            log("      ⚠️ FRED %s 못 받음: %s" % (sid, e))
    log("      거시(FRED) %s" % " · ".join("%s %d" % (k, len(v)) for k, v in out.items()))
    return out


def _dk2ts(dk):
    import pandas as pd
    return pd.Timestamp(str(int(dk)))


def _macro_surprise(fred, dates, strict):
    """발표 서프라이즈(표준화 · 발표 뒤 반감 10일) — dates(일 키) 마다 값. strict = 발표일 '다음 날부터'(한국)."""
    import pandas as pd
    res = {}
    dts = [_dk2ts(d) for d in dates]
    for sid, (rday, kind) in FRED_IDS.items():
        rows = fred.get(sid) or []
        if len(rows) < 30:
            continue
        v = np.array([x[1] for x in rows], dtype=float)
        ch = (v[1:] / v[:-1] - 1) * 100 if kind == "pct" else np.diff(v)
        rel, srp = [], []
        for k in range(8, len(ch)):
            exp_ = ch[k - 6:k].mean()
            sd = ch[max(0, k - 24):k].std() or 1e-9
            obs = pd.Timestamp(rows[k + 1][0])
            ry, rm = (obs.year + (obs.month // 12), obs.month % 12 + 1)
            rel.append(pd.Timestamp(year=ry, month=rm, day=rday))
            srp.append((ch[k] - exp_) / sd)
        rel, srp = np.array(rel, dtype="datetime64[ns]"), np.array(srp)
        out = np.zeros(len(dates))
        for i, d in enumerate(dts):
            dd = np.datetime64(d)
            m = (rel < dd) if strict else (rel <= dd)
            if not m.any():
                continue
            j = np.nonzero(m)[0][-1]
            age = (dd - rel[j]) / np.timedelta64(1, "D")
            out[i] = srp[j] * 0.5 ** (age / 10.0)
        res[sid] = out
    return res


def _macro_feats(P, mk, log):
    import pandas as pd
    etf_raw = (MACRO or {}).get("etf") or {}
    C = P["close"]
    dates = list(C.index)
    if "SPY" not in etf_raw or "TLT" not in etf_raw:
        log("      ⚠️ 거시·섹터 피처: SPY/TLT 일봉 없음 — 건너뜀")
        return []
    strict = mk == "kr"

    def ser(sym):
        s = pd.Series(etf_raw[sym]).sort_index()
        s = s[~s.index.duplicated(keep="last")]
        idx = np.array([int(d) for d in dates])
        if strict:   # 한국 날짜 d ← 미국 d 보다 앞선 마지막 마감
            pos = np.searchsorted(s.index.values.astype(np.int64), idx, side="left") - 1
        else:
            pos = np.searchsorted(s.index.values.astype(np.int64), idx, side="right") - 1
        vals = np.where(pos >= 0, s.values[np.clip(pos, 0, None)], np.nan)
        return pd.Series(vals, index=C.index, dtype=float)

    R = C.pct_change(fill_method=None)
    spy, tlt = ser("SPY"), ser("TLT")
    gld = ser("GLD") if "GLD" in etf_raw else None
    rs, rt = spy.pct_change(fill_method=None), tlt.pct_change(fill_method=None)
    W = 120

    def beta(rm):
        mi, mm = R.rolling(W, min_periods=60).mean(), rm.rolling(W, min_periods=60).mean()
        cov = R.mul(rm, axis=0).rolling(W, min_periods=60).mean().sub(mi.mul(mm, axis=0))
        var = rm.rolling(W, min_periods=60).var(ddof=0)
        return cov.div(var.replace(0, np.nan), axis=0)

    # 한국은 자기 시장(동일가중) 베타 + 전날 미국 베타
    rk = R.mean(axis=1) if mk == "kr" else rs
    b_mkt, b_tlt = beta(rk), beta(rt)
    b_spy = beta(rs) if mk == "kr" else b_mkt
    b_gld = beta(gld.pct_change(fill_method=None)) if gld is not None else None
    # 섹터 — 21일마다 과거 250일 상관 최대 섹터 ETF
    secs = [s for s in SECTOR_ETFS if s in etf_raw]
    SR = pd.DataFrame({s: ser(s).pct_change(fill_method=None) for s in secs})
    T, N = C.shape
    sec_idx = np.full((T, N), -1, dtype=np.int16)
    Rv, SRv = R.values, SR.values
    last = -1
    for t in range(250, T):
        if last < 0 or t - last >= 21:
            a, b = Rv[t - 249:t + 1], SRv[t - 249:t + 1]
            ok = np.isfinite(b).all(axis=1)
            a, b = a[ok], b[ok]
            if len(b) >= 120:
                a0 = np.nan_to_num(a - np.nanmean(a, axis=0), nan=0.0)
                b0 = b - b.mean(axis=0)
                cor = (a0.T @ b0) / (np.sqrt((a0 ** 2).sum(axis=0))[:, None] * np.sqrt((b0 ** 2).sum(axis=0))[None, :] + 1e-12)
                cur = np.argmax(cor, axis=1).astype(np.int16)
                cur[np.isfinite(a).sum(axis=0) < 120] = -1
            else:
                cur = np.full(N, -1, dtype=np.int16)
            last = t
        sec_idx[t] = cur
    cum = (1 + SR.fillna(0)).cumprod()
    s5, s20 = (cum / cum.shift(5) - 1).values, (cum / cum.shift(20) - 1).values
    srank = pd.DataFrame(s20).rank(axis=1, pct=True).values
    def pick(M):
        out = np.full((T, N), np.nan)
        for k in range(len(secs)):
            m = sec_idx == k
            out[m] = np.broadcast_to(M[:, k:k + 1], (T, N))[m]
        return pd.DataFrame(out, index=C.index, columns=C.columns)
    sec5, sec20, secrk = pick(s5), pick(s20), pick(srank)
    ret20 = C / C.shift(20) - 1
    flag = lambda names: pd.DataFrame(np.isin(sec_idx, [secs.index(x) for x in names if x in secs]).astype(float), index=C.index, columns=C.columns)
    f_def, f_gro, f_fin = flag(DEFENSIVE), flag(GROWTH), flag(("XLF",))
    # 거시 상태(그날 하나)
    spy_c = spy
    stress = (-(spy_c / spy_c.rolling(60, min_periods=20).max() - 1)).fillna(0) * 10 + rs.rolling(20, min_periods=10).std().fillna(0) * 100
    tlt5, tlt20, spy5 = tlt / tlt.shift(5) - 1, tlt / tlt.shift(20) - 1, spy / spy.shift(5) - 1
    fred = (MACRO or {}).get("fred") or {}
    fed = None
    if fred.get("DFF"):
        dff = pd.Series({pd.Timestamp(d): v for d, v in fred["DFF"]}).sort_index()
        ts_ = [_dk2ts(d) - (pd.Timedelta(days=1) if strict else pd.Timedelta(0)) for d in dates]
        now = dff.reindex(ts_, method="ffill").values
        ago = dff.reindex([t - pd.Timedelta(days=60) for t in ts_], method="ffill").values
        fed = pd.Series(now - ago, index=C.index)
    sur = _macro_surprise(fred, dates, strict) if fred else {}
    mul = lambda B, s: B.mul(s, axis=0)
    out = [("mx_rate20", mul(b_tlt, tlt20)), ("mx_rate5", mul(b_tlt, tlt5)), ("mx_mkt5", mul(b_mkt, spy5)),
           ("mx_stress_def", -mul(b_mkt, stress)), ("mx_def_stress", mul(f_def, stress)), ("mx_gro_rate", mul(f_gro, tlt20)),
           ("mx_fin_yield", mul(f_fin, -tlt20)), ("mx_sec5", sec5), ("mx_sec20", sec20), ("mx_sec_rank", secrk), ("mx_vs_sec20", ret20 - sec20),
           ("mx_b_tlt", b_tlt), ("mx_b_mkt", -b_mkt)]
    if mk == "kr":
        out.append(("mx_us_night", mul(b_spy, rs)))
    if b_gld is not None:
        out.append(("mx_gold20", mul(b_gld, gld / gld.shift(20) - 1)))
    if fed is not None:
        out += [("mx_fed_rate", mul(b_tlt, -fed)), ("mx_fed_gro", mul(f_gro, -fed))]
    for sid, v in sur.items():
        sv = pd.Series(v, index=C.index)
        out.append(("mx_s_%s_rate" % sid.lower(), mul(b_tlt, sv)))
        out.append(("mx_s_%s_mkt" % sid.lower(), mul(b_mkt, sv)))
    SECTOR_NOW[mk] = {str(s_): secs[k] for s_, k in zip(C.columns, sec_idx[-1]) if k >= 0}
    SECTOR_IDX[mk] = {"index": C.index, "cols": [str(c) for c in C.columns], "idx": sec_idx, "srank": srank}   # 화면·매매법 AI 용 지금 섹터
    nsec = int((sec_idx[-1] >= 0).sum())
    log("      거시·섹터 피처 %d개 · 섹터 배정 %d/%d종목 · 서프라이즈 %s" % (len(out), nsec, N, ",".join(sur) or "없음"))
    return out


def _features_q(P, log, mk=None):
    """portfolio_lab._features 와 같되 동물원에 alpha101 을 더한다(반복 2)."""
    import factor_screen as fs
    old = fs.ZOOS
    facs = None
    fs.ZOOS = ZOOS_Q
    try:
        facs = fs.load_factors(log)
    finally:
        fs.ZOOS = old
    avail = {"open", "high", "low", "close", "volume", "vwap", "amount", "returns"}
    out, names = [], []
    t0 = time.time()
    for fid, fn, need in facs:
        if not need <= avail:
            continue
        try:
            F = fn({k: P[k] for k in avail})
        except Exception:  # noqa: BLE001
            continue
        if F is None or getattr(F, "shape", (0, 0))[1] < 20:
            continue
        F = F.replace([np.inf, -np.inf], np.nan).reindex_like(P["close"])
        out.append(F.rank(axis=1, pct=True).values.astype(np.float32))
        names.append(fid)
    # [V33.596] ★원장에서 번 규칙 전략을 AI 가 배운다★(사용자 10/14: "승률 높던 규칙 매수 전략을 전략 중 하나로 학습시켜")
    #   미국 SN_RSI2(상승추세 단기 과매도 · 20포지션 +0.70% t 2.3) · 한국 TR_PULLBACK(추세 안 눌림 · 34포지션 +0.91%) 의 조건을
    #   피처로 넣는다(워커 evaluateSnapEntry · evaluateTrendEntry 와 같은 정의). 다른 피처처럼 날짜별 횡단면 순위로 바꾸며,
    #   쓸모는 OMNI-Q 관문(표본 밖 걷기)이 판정한다 — 피처를 넣는다고 발언이 열리지 않는다. 끄려면 OMNIQ_RULEFEAT=0.
    if os.environ.get("OMNIQ_RULEFEAT", "1") != "0":
        try:
            for nm, F in _rule_feats(P):
                F = F.replace([np.inf, -np.inf], np.nan).reindex_like(P["close"])
                out.append(F.rank(axis=1, pct=True).values.astype(np.float32))
                names.append(nm)
        except Exception as e:  # noqa: BLE001
            log("      ⚠️ 규칙 피처 실패: %s" % e)
    # [V33.615] 매매법 신호(34) · 실적·뉴스 — 다른 피처처럼 날짜별 횡단면 순위. 끄려면 OMNIQ_PBFEAT=0 · OMNIQ_EVFEAT=0
    for flag, fn in (("OMNIQ_PBFEAT", lambda: _pb_feats(P)), ("OMNIQ_EVFEAT", lambda: _event_feats(P, mk, log)), ("OMNIQ_MACRO", lambda: _macro_feats(P, mk, log)), ("OMNIQ_INSIDER", lambda: _insider_feats(P, mk, log))):
        if os.environ.get(flag, "1") == "0":
            continue
        try:
            for nm_, F in fn():
                F = F.replace([np.inf, -np.inf], np.nan).reindex_like(P["close"])
                out.append(F.rank(axis=1, pct=True).values.astype(np.float32))
                names.append(nm_)
        except Exception as e:  # noqa: BLE001
            log("      ⚠️ %s 피처 실패: %s" % (flag, e))
    FEAT_GROUPS[mk or "?"] = _groups(names)
    log("      피처 %d개 (%s · %.0fs) %s" % (len(names), "+".join(ZOOS_Q), time.time() - t0, FEAT_GROUPS[mk or "?"]))
    return (np.stack(out, axis=2) if out else None), names


FEAT_GROUPS = {}


def _groups(names):
    """피처 묶음 수 — 화면(모델 구조)용."""
    g = {"동물원(Alpha158·101·학술)": 0, "규칙 전략": 0, "매매법 신호": 0, "실적·뉴스": 0, "거시·섹터": 0}
    for n in names:
        n = str(n)
        if n.startswith("rule_"):
            g["규칙 전략"] += 1
        elif n.startswith(("pb_", "pb5_")):
            g["매매법 신호"] += 1
        elif n.startswith("ev_"):
            g["실적·뉴스"] += 1
        elif n.startswith("mx_"):
            g["거시·섹터"] += 1
        elif n.startswith("in_"):
            g["내부자"] = g.get("내부자", 0) + 1
        else:
            g["동물원(Alpha158·101·학술)"] += 1
    return g


def _rule_feats(P):
    """[V33.596] 규칙 전략 조건 → 피처(이름 rule_*). P: 날짜×종목 넓은 표."""
    c = P["close"]
    ma5, ma20, ma50, ma200 = (c.rolling(n, min_periods=n).mean() for n in (5, 20, 50, 200))
    d = c.diff()
    up2 = d.clip(lower=0).rolling(2).mean()
    dn2 = (-d.clip(upper=0)).rolling(2).mean()
    rsi2 = 100 - 100 / (1 + up2 / dn2.replace(0, np.nan))
    rsi2 = rsi2.where(dn2 > 0, 100.0)
    hi20 = c.rolling(20, min_periods=20).max()
    up = (c > ma200) & (ma50 > ma200)
    sn = (up & (rsi2 <= 12) & (c < ma5)).astype(float)
    gap20 = c / ma20 - 1
    trpb = ((ma20 > ma50) & (gap20.abs() <= 0.04) & (d > 0)).astype(float)
    return [("rule_rsi2", -rsi2),                        # 낮을수록(과매도) 높은 순위
            ("rule_sn_rsi2", sn.where(ma200.notna())),
            ("rule_tr_pullback", trpb.where(ma50.notna())),
            ("rule_pb_depth", (-(gap20)).where(ma20 > ma50)),   # 추세 안에서 MA20 아래로 깊을수록
            ("rule_off_hi20", -(c / hi20 - 1))]


def _ledger_old(req, BASE, HDR, mk, C, ylab, h, log):
    """종전 ③(실시간 장부 · 동료 승률 하한 · 30일) — OMNIQ_G3=live 일 때 판정."""
    g = {"days": 0, "mu": None, "lb": None, "ok": False}
    if req is None:
        return g
    try:
        params = {"mkt": mk} if h == H else {"mkt": mk, "h": str(h)}
        r = req.get(BASE + "/api/omni-q-picks", params=params, headers=HDR, timeout=60)
        r.raise_for_status()
        g = gate3(r.json().get("picks") or [], C, ylab, {str(k2): i for i, k2 in enumerate(C.index)})
    except Exception as e:  # noqa: BLE001
        log("      ⚠️ [OMNI-Q %s] %d일 장부 읽기 실패: %r — ③ 미달로 둔다" % (mk, h, e))
    return g


def _ledger(req, BASE, HDR, mk, C, fwd, bk, ylab, h, log):
    """실시간 장부 채점(학습 아님) — 워커가 보관한 과거 '그날 상위 10%' 를 실제 가격 · [V33.684] 맞춤 기준으로 맞춰 본다(회수 장치)."""
    g = {"days": 0, "mx": None, "mu": None, "needDays": LIVE_REVOKE_DAYS, "revoke": False}
    if req is None:
        return g
    try:
        params = {"mkt": mk} if h == H else {"mkt": mk, "h": str(h)}
        r = req.get(BASE + "/api/omni-q-picks", params=params, headers=HDR, timeout=60)
        r.raise_for_status()
        g = live_matched(r.json().get("picks") or [], C, fwd, bk, ylab)
    except Exception as e:  # noqa: BLE001
        log("      ⚠️ [OMNI-Q %s] %d일 장부 읽기 실패: %r — 회수 판정 없이 둔다" % (mk, h, e))
    return g


def _score_only(mk, cached, C, X, y, req, BASE, HDR, log):
    """[V33.584] 금요일 모델(cached)로 그날 피처만 채점한다 — 학습 없음. 관문 ①② 는 금요일 결과 · ③ 은 다시 잰다."""
    try:
        D, S = C.shape
        last = _last_row(mk, C, D)
        xl = X[last]
        s_last = cached["bst"].predict(xl).astype(np.float64)
        ok = np.isfinite(s_last) & np.isfinite(xl).any(axis=1)
        syms = [C.columns[j] for j in range(S) if ok[j]]
        sv = s_last[ok]
        if len(sv) < 20:
            return None
        pct = (np.argsort(np.argsort(sv)) + 0.5) / len(sv)
        sc = {s_: round(float(p_), 4) for s_, p_ in zip(syms, pct)}
        k = max(1, int(round(len(syms) * Q)))
        top = [syms[j] for j in np.argsort(-sv)[:k]]
        extra = {}
        for hk, mdl in (cached.get("heads") or {}).items():
            try:
                v = mdl.predict(xl)[ok]
                if hk == "pUp":
                    extra[hk] = {s_: round(float(p_), 4) for s_, p_ in zip(syms, v)}
                else:
                    pv = (np.argsort(np.argsort(v)) + 0.5) / len(v)
                    extra[hk] = {s_: round(float(p_), 4) for s_, p_ in zip(syms, pv)}
            except Exception as e:  # noqa: BLE001
                log("      ⚠️ [OMNI-Q %s] 머리 %s 채점 실패: %r" % (mk, hk, e))
        f20 = (C.shift(-(H20 + 1)) / C.shift(-1) - 1.0)
        y20 = f20.rank(axis=1, pct=True).values
        fwd5 = (C.shift(-(H + 1)) / C.shift(-1) - 1.0).values
        bk = risk_buckets(C)
        # [V33.684] ③(모의 시뮬레이션)은 금요일 학습 결과 그대로 · 실시간 장부(회수 장치)만 다시 잰다
        g3 = _ledger(req, BASE, HDR, mk, C, fwd5, bk, y, H, log)
        g3_20 = _ledger(req, BASE, HDR, mk, C, f20.values, bk, y20, H20, log)
        gate = dict(cached.get("gate") or {})
        gate20 = dict(cached.get("gate20") or {})
        reg_today = str(market_regime(C)[-1])
        for gg_ in (gate, gate20):   # [V33.685] 오늘 국면으로 ③ 다시(측정 단계면 g3sim)
            for key in ("g3", "g3sim"):
                if (gg_.get(key) or {}).get("kind") == "sim":
                    gg_[key] = regime_now(gg_[key], reg_today)
        o3, o3_20 = None, None
        for gg_, live_, h_, y_ in ((gate, g3, H, y), (gate20, g3_20, H20, y20)):   # [V33.687] 머리별 — 모의면 회수 장치만 · 종전이면 실시간 30일 다시
            if not gg_:
                continue
            if (gg_.get("g3") or {}).get("kind") == "sim":
                gg_["g3live"] = live_
                gg_["speak"] = speak_of(gg_)
            else:
                o_ = _ledger_old(req, BASE, HDR, mk, C, y_, h_, log)
                gg_["g3"] = dict(o_, needDays=G3_MIN_DAYS)
                gg_["speak"] = bool((gg_.get("g1") or {}).get("ok") and (gg_.get("g2") or {}).get("ok") and o_["ok"])
        # [V33.688] 금요일 학습에서 채택한 점수 변형을 평일 채점에도 똑같이(검증한 점수와 실전 점수가 같게)
        v5k, v20k = (gate or {}).get("variant"), (gate20 or {}).get("variant")
        if (v5k or v20k) and extra.get("r20"):
            try:
                p5 = np.array([sc[s_] for s_ in syms], dtype=np.float32)[None, :]
                p20 = np.array([extra["r20"].get(s_, np.nan) for s_ in syms], dtype=np.float32)[None, :]
                colix = {c_: j for j, c_ in enumerate(C.columns)}
                bl = bucket_recent(bk, last)[[colix[s_] for s_ in syms]][None, :]
                def _pm(v):
                    okv = np.isfinite(v); pv = np.full(len(v), np.nan)
                    pv[okv] = (np.argsort(np.argsort(v[okv])) + 0.5) / max(1, okv.sum())
                    return {s_: round(float(p_), 4) for s_, p_ in zip(syms, pv) if np.isfinite(p_)}
                if v5k:
                    sc = _pm(score_variant(v5k, p5, p20, bl)[0])
                    top = [s_ for s_, _ in sorted(sc.items(), key=lambda kv: -kv[1])[:k]]
                if v20k in ("crash5", "crashH5"):
                    if reg_today == "CRASH":
                        extra["r20"] = dict(sc)
                    elif v20k == "crashH5":
                        extra["r20"] = _pm(score_variant("neutral", p20, p5, bl)[0])
                elif v20k:
                    extra["r20"] = _pm(score_variant(v20k, p20, p5, bl)[0])
            except Exception as e:  # noqa: BLE001
                log("      ⚠️ [OMNI-Q %s] 채점만 점수 변형 실패: %r" % (mk, e))
        top20 = []
        r20 = extra.get("r20") or {}
        if r20:
            k20 = max(1, int(round(len(r20) * Q)))
            top20 = [s_ for s_, _ in sorted(r20.items(), key=lambda kv: -kv[1])[:k20]]
        log("      [OMNI-Q %s] 실시간 장부(맞춤) 5일 %d일 · 초과 %s%s · 20일 %d일 · 초과 %s%s" % (
            mk, g3["days"], g3["mx"], " → 회수" if g3["revoke"] else "", g3_20["days"], g3_20["mx"], " → 회수" if g3_20["revoke"] else ""))
        return {"mkt": mk, "day": str(C.index[last]), "h": H, "q": Q, "trainedAt": int(cached["trainedAt"]),
                "scoredAt": int(time.time() * 1000), "scoreOnly": True, "nFeat": int(cached.get("nFeat") or xl.shape[1]), "n": len(sc),
                "featGroups": cached.get("featGroups"), "featTop": cached.get("featTop"), "struct": cached.get("struct"),
                "scores": sc, "top": top, "heads": extra, "learner": cached.get("learner") or LEARNER_5D, "lab": cached.get("lab"),
                "gate": gate, "top20": top20, "gate20": gate20 or None}
    except Exception as e:  # noqa: BLE001
        log("      ⚠️ [OMNI-Q %s] 채점만 예외: %r" % (mk, e))
        return None


def run(daily, mkt_by_sym, day_key_of, BASE=None, HDR=None, upload=True, log=print, cache=None, mode="auto"):
    import pandas as pd
    import lightgbm as lgb
    import factor_screen as fs
    import portfolio_lab as pl
    pl._vt()
    from src.quantlib.crossvalidation import purged_walk_forward_splits
    req = None
    if upload and BASE:
        import requests as req
    log("   ── [OMNI-Q] Qlib 표준 머리(동물원 피처 LightGBM 순위 · H=%d) · 실력 증명 관문 ①②③ ──" % H)
    out = {}
    for mk in ("us", "kr"):
        t0 = time.time()
        P = fs.build_wide(daily, mkt_by_sym, mk, day_key_of)
        if P is None:
            continue
        C = P["close"]
        D, S = C.shape
        X, names = _features_q(P, log, mk)
        if X is None:
            continue
        LAST_X[mk] = {"X": X, "names": names, "dates": list(C.index), "syms": list(C.columns)}   # [V33.605] 매매법 선택 AI 가 같은 피처를 쓴다(다시 계산하지 않는다)
        fwd = (C.shift(-(H + 1)) / C.shift(-1) - 1.0)
        y = fwd.rank(axis=1, pct=True).values
        fwdv = fwd.values
        valid = np.isfinite(y).sum(axis=1) >= 20
        days = np.where(valid & (np.arange(D) >= 120))[0]
        if len(days) < 200:
            log("   · %s 표본일 부족" % mk)
            continue
        # [V33.584] 학습 회차인가(금요일) — 아니면 금요일 모델로 그날 피처만 채점해 올리고 다음 시장으로
        cached = cache.get(mk) if isinstance(cache, dict) else None
        do_train, why_train = should_train(mode, cached, names)
        log("   · [OMNI-Q %s] %s — %s" % (mk, "학습" if do_train else "채점만(학습 없음)", why_train))
        if not do_train:
            body = _score_only(mk, cached, C, X, y, req, BASE, HDR, log)
            if body is not None:
                out[mk] = body["gate"]
                log("      [OMNI-Q %s] 오늘(%s) %d종목 채점(금요일 모델 · 학습 %s) · 발언 %s (%.0fs)" % (
                    mk, body["day"], body["n"], time.strftime("%m-%d %H:%MZ", time.gmtime(body["trainedAt"] / 1000.0)),
                    "가능" if body["gate"]["speak"] else "불가(섀도우)", time.time() - t0))
                if req is not None:
                    try:
                        r = req.post(BASE + "/api/omni-q", headers=HDR, json=body, timeout=120)
                        log("      [OMNI-Q %s] 업로드 %s %s" % (mk, r.status_code, r.text[:200]))
                    except Exception as e:  # noqa: BLE001
                        log("      ⚠️ [OMNI-Q %s] 업로드 실패: %r" % (mk, e))
                continue
            log("      ⚠️ [OMNI-Q %s] 채점만 실패 — 이번 회차는 학습한다" % mk)
        lab_end = np.arange(len(days)) + H + 1
        splits = list(purged_walk_forward_splits(len(days), label_end_times=lab_end, n_folds=FOLDS, embargo_fraction=0.02, expanding=True))
        # [V33.656] ★20일 라벨은 20일로 퍼지★ — 종전엔 20일 머리도 5일 분할(lab_end = +H+1)을 써서 시험 구간 직전 15일치 학습 표본의 라벨이
        #   시험 구간 수익을 품었다(누출 → 20일 머리 관문 ①② 가 부풀었을 수 있다). 시험 구간은 같고 학습 쪽만 더 깎는다.
        splits20 = list(purged_walk_forward_splits(len(days), label_end_times=np.arange(len(days)) + H20 + 1, n_folds=FOLDS, embargo_fraction=0.02, expanding=True))
        F = X.shape[2]

        fitdiag = {}

        def cv(lab, learner="lgb", objective="regression", diag=None, diag_y=None, sps=None):
            """퍼지 전진 표본 밖 점수(날짜×종목) + 시험 날 목록.
            [V33.558] diag 이름을 주면 ★적합 진단★ — 마지막 구간 모델로 학습구간 끝 250일의 승률(표본 안)을 재서 표본 밖 승률과 나란히 둔다.
            표본 안 ≫ 표본 밖(차 > 0.08) = 과적합 · 둘 다 ≈ 0.5 = 과소적합. 판정에 쓰지 않는다(기록·관측)."""
            sc = np.full((D, S), np.nan, dtype=np.float32)
            tdays = []
            last = None
            for sp in (sps or splits):
                tr, te = days[sp.train], days[sp.test]
                Xtr, ytr = X[tr].reshape(-1, F), lab[tr].reshape(-1)
                mm = np.isfinite(ytr)
                if mm.sum() < 5000:
                    continue
                mdl = (DoubleEnsemble().fit(Xtr[mm], ytr[mm]) if learner == "de" else
                       _fit_lgb(Xtr[mm], ytr[mm], objective, rounds=(150 if learner == "lgb_reg" else 300), reg=(learner == "lgb_reg")))
                sc[te] = mdl.predict(X[te].reshape(-1, F)).reshape(len(te), S).astype(np.float32)
                tdays += list(te)
                last = (mdl, tr, te)
            if diag and last is not None:
                try:
                    mdl, tr, te = last
                    ins = tr[-250:]
                    si = np.full((D, S), np.nan, dtype=np.float32)
                    si[ins] = mdl.predict(X[ins].reshape(-1, F)).reshape(len(ins), S).astype(np.float32)
                    yy = y if diag_y is None else diag_y
                    bi, bo = beat_rate(si, yy, list(ins)), beat_rate(sc, yy, list(te))
                    gap = (bi["mu"] - bo["mu"]) if (bi["mu"] is not None and bo["mu"] is not None) else None
                    kind = ("과적합 의심" if gap is not None and gap > 0.08 else
                            "과소적합 의심" if (bi["mu"] is not None and bi["mu"] < 0.51) else "정상 범위")
                    fitdiag[diag] = {"inMu": bi["mu"], "outMu": bo["mu"], "gap": None if gap is None else round(gap, 4), "kind": kind}
                    log("      [OMNI-Q %s · 적합 진단 %s] 표본 안(학습 끝 250일) 승률 %s · 표본 밖(마지막 구간) %s · 차 %s → %s" %
                        (mk, diag, bi["mu"], bo["mu"], fitdiag[diag]["gap"], kind))
                except Exception as e:  # noqa: BLE001 — 진단은 본 판정을 막지 않는다
                    log("      [OMNI-Q 적합 진단 실패] %s" % e)
            return sc, tdays

        def judge(sc, tdays, lab_rank, fwd_vals, tag, step=H, sps=None):
            fx, fx0 = [], []
            for sp in (sps or splits):
                te = [d for d in days[sp.test] if d in set(tdays)]
                if not te:
                    continue
                xs = decile_excess(sc, fwd_vals, te, COST_RT[mk], band=BAND, step=step)   # 지평만큼 쉬고 갈아탄다(겹침 없음)
                xs0 = decile_excess(sc, fwd_vals, te, COST_RT[mk], step=step)
                fx.append(round(float(np.mean(xs)), 5) if xs else None)
                fx0.append(round(float(np.mean(xs0)), 5) if xs0 else None)
            b = beat_rate(sc, lab_rank, tdays)
            g2_, pos_, need_ = gate2(fx)
            log("      [OMNI-Q %s · %s] ① 상위10%% 승률 %s · 하한 %s · t %s · 날 %d → %s · ② 띠 %s 양수 %d/%d → %s" %
                (mk, tag, b["mu"], b["lb"], b["t"], b["days"], "통과" if gate1(b) else "미달", fx, pos_, len(fx), "통과" if g2_ else "미달"))
            return b, fx, fx0, g2_, pos_, need_

        import os as _os
        LAB = _os.environ.get("OMNIQ_LAB") == "1"
        f20 = (C.shift(-(H20 + 1)) / C.shift(-1) - 1.0)
        y20 = f20.rank(axis=1, pct=True).values
        # [V33.656] (실험 · OMNIQ_Y5=blend) 5일 머리를 5일·20일 순위 평균으로 학습 — 신호가 덜 출렁여 갈아타기 비용이 준다. 판정은 그대로 5일 수익.
        # [V33.658] ★한국만 혼합 라벨 기본★ — 10년 퍼지 전진(lab oqreg · 20일 퍼지 분할): 한국 5일 ② 띠 1/4 → 3/4(통과) · ① t 11.3 → 8.9(통과 유지) /
        #   미국 ① t 3.34 → 2.69(미달) 이라 미국은 종전 5일 라벨. OMNIQ_Y5=blend|off 로 두 시장 모두 강제 가능(실험).
        Y5MODE = _os.environ.get("OMNIQ_Y5", "") or ("blend" if mk in Y5_BLEND_MKTS else "")
        if Y5MODE == "off":
            Y5MODE = ""
        y5tr = (pd.DataFrame((y + y20) / 2.0).rank(axis=1, pct=True).values if Y5MODE == "blend" else y)
        sp5 = splits20 if Y5MODE == "blend" else None
        scores, test_all = cv(y5tr, LEARNER_5D, diag="5일", diag_y=y, sps=sp5)
        LAST_OOS[mk] = {"sc": scores, "dates": list(C.index), "syms": list(C.columns)}   # [V33.610] 표본 밖 5일 점수 — 매매법 시뮬 후보를 실전과 같게
        br, fold_x, fold_x0, g2, pos, need = judge(scores, test_all, y, fwdv, "5일 · " + LEARNER_5D + (" · blend" if Y5MODE == "blend" else ""), sps=sp5)
        # [V33.543] ★두 번째 발언 머리 — 20일 순위★(연구 회차 10/11: 미국 ① 53.3% t 12.9 · 한국 54.0% t 18.0 · ② 4/4). 관문 ①②③ 동일 · 20일마다 갈아탐.
        s20, t20 = cv(y20, diag="20일", diag_y=y20, sps=splits20)
        LAST_OOS[mk]["sc20"] = s20   # [V33.622] 20일 머리 표본 밖 점수 — 매매법 시뮬이 후보 머리(5일·20일·평균)를 검증으로 고른다
        br20, fx20, _, g2_20, pos20, need20 = judge(s20, t20, y20, f20.values, "20일 순위(발언 머리 2)", step=H20, sps=splits20)
        g1_20 = gate1(br20)
        # [V33.684~686] ③ 모의 시뮬레이션 · 맞춤 기준 — 그리고 맞춤 라벨 후보(사전 등록 채택 규칙은 MATCH_CAND 주석)
        bk = risk_buckets(C)
        regs = market_regime(C)
        try:
            _PX[mk] = stop_px(P, C)   # [V33.860] 손절 모의용 OHLC·ATR(이미 올린 일봉 · 새 내려받기 없음)
        except Exception as e:  # noqa: BLE001
            _PX.pop(mk, None)
            log("      ⚠️ [OMNI-Q %s] 손절 모의 배열 실패: %r" % (mk, e))
        g3 = sim_gate(scores, test_all, fwdv, bk, list(C.index), mk, H, COST_RT[mk], reg=regs)
        g3_20 = sim_gate(s20, t20, f20.values, bk, list(C.index), mk, H20, COST_RT[mk], reg=regs)
        labsel, yM20 = {"5": "base", "20": "base"}, None
        if MATCH_CAND:
            try:
                yM5, yM20 = matched_rank(fwdv, bk), matched_rank(f20.values, bk)
                sM, tM = cv(yM5, LEARNER_5D)
                bM, fxM, fx0M, g2M, posM, needM = judge(sM, tM, y, fwdv, "5일 · 맞춤 라벨(후보)")
                g3M = sim_gate(sM, tM, fwdv, bk, list(C.index), mk, H, COST_RT[mk], reg=regs)
                sM20, tM20 = cv(yM20, sps=splits20)
                bM20, fxM20, _, g2M20, posM20, needM20 = judge(sM20, tM20, y20, f20.values, "20일 · 맞춤 라벨(후보)", step=H20, sps=splits20)
                g3M20 = sim_gate(sM20, tM20, f20.values, bk, list(C.index), mk, H20, COST_RT[mk], reg=regs)
                for tg, a, b_ in (("5일", g3, g3M), ("20일", g3_20, g3M20)):
                    log("      [OMNI-Q %s · %s] ③ 지금 라벨 %s(맞춤 %s · 앞 t %s · 뒤 %s · 국면 %s · 오늘 %s) vs 맞춤 라벨 %s(맞춤 %s · 앞 t %s · 뒤 %s · 국면 %s · 오늘 %s)" % (
                        mk, tg, "통과" if a["ok"] else "미달", a.get("mx"), (a.get("early") or {}).get("mT"), a.get("lateMx"), a.get("regOk"), a.get("nowOk"),
                        "통과" if b_["ok"] else "미달", b_.get("mx"), (b_.get("early") or {}).get("mT"), b_.get("lateMx"), b_.get("regOk"), b_.get("nowOk")))
                if (not g3["ok"]) and g3M["ok"] and gate1(bM) and g2M:
                    scores, test_all, br, fold_x, fold_x0, g2, pos, need, g3, y5tr = sM, tM, bM, fxM, fx0M, g2M, posM, needM, g3M, yM5
                    LAST_OOS[mk]["sc"] = sM
                    labsel["5"] = "matched"
                if (not g3_20["ok"]) and g3M20["ok"] and gate1(bM20) and g2M20:
                    s20, t20, br20, fx20, g2_20, pos20, need20, g3_20 = sM20, tM20, bM20, fxM20, g2M20, posM20, needM20, g3M20
                    g1_20 = gate1(br20)
                    LAST_OOS[mk]["sc20"] = sM20
                    labsel["20"] = "matched"
                log("      [OMNI-Q %s] 라벨 선택 — 5일 %s · 20일 %s (사전 등록: 지금 ③ 미달 · 후보 ③①② 통과일 때만 맞춤)" % (mk, labsel["5"], labsel["20"]))
            except Exception as e:  # noqa: BLE001 — 후보 실패는 지금 모델을 그대로 둔다
                log("      ⚠️ [OMNI-Q %s] 맞춤 라벨 후보 실패: %r — 지금 라벨 유지" % (mk, e))
        # [V33.688] 점수 변형 후보(재학습 없음 · 사전 등록 순서) — 머리마다 ③ 미달일 때만
        varsel = {"5": None, "20": None}
        try:
            both = sorted(set(int(d) for d in test_all) & set(int(d) for d in t20))
            for hk in ("5", "20"):
                if (g3 if hk == "5" else g3_20)["ok"]:
                    continue
                for kind in (SCORE_VARIANTS if hk == "5" else SCORE_VARIANTS + ("crash5", "crashH5")):
                    if kind == "crashH5":   # [V33.690] 20일 머리 — 평소 neutral(20일 보유) · 폭락 국면 날은 5일 머리 점수 + 5일 보유(국면 맞춤 보유 기간) · 사전 등록
                        crm = np.asarray(regs) == "CRASH"
                        cv_ = _rank_rows(score_variant("neutral", s20, scores, bk))
                        cr = np.where(crm)[0]
                        cv_[cr] = _rank_rows(scores[cr])
                        fmix = np.where(crm[:, None], fwdv, f20.values)
                        ymix = np.where(crm[:, None], y, y20)
                        hmix = np.where(crm, H, H20)
                        bV, fxV, fx0V, g2V, posV, needV = judge(cv_, both, ymix, fmix, "20일 · 점수 변형 crashH5", step=H20, sps=splits20)
                        g3V = sim_gate(cv_, both, fmix, bk, list(C.index), mk, hmix, COST_RT[mk], reg=regs)
                    elif kind == "crash5":   # [V33.689] 20일 머리 — 폭락 국면 날만 5일 머리(채택 변형 반영) 점수 · 사전 등록
                        cv_ = _rank_rows(s20)
                        cr = np.where(np.asarray(regs) == "CRASH")[0]
                        cv_[cr] = _rank_rows(scores[cr])
                        bV, fxV, fx0V, g2V, posV, needV = judge(cv_, both, y20, f20.values, "20일 · 점수 변형 crash5", step=H20, sps=splits20)
                        g3V = sim_gate(cv_, both, f20.values, bk, list(C.index), mk, H20, COST_RT[mk], reg=regs)
                    elif hk == "5":
                        cv_ = score_variant(kind, scores, s20, bk)
                        bV, fxV, fx0V, g2V, posV, needV = judge(cv_, both, y, fwdv, "5일 · 점수 변형 " + kind)
                        g3V = sim_gate(cv_, both, fwdv, bk, list(C.index), mk, H, COST_RT[mk], reg=regs)
                    else:
                        cv_ = score_variant(kind, s20, scores, bk)
                        bV, fxV, fx0V, g2V, posV, needV = judge(cv_, both, y20, f20.values, "20일 · 점수 변형 " + kind, step=H20, sps=splits20)
                        g3V = sim_gate(cv_, both, f20.values, bk, list(C.index), mk, H20, COST_RT[mk], reg=regs)
                    e_ = g3V.get("early") or {}
                    log("      [OMNI-Q %s · %s일 · 변형 %s] ③ %s(맞춤 %s · 앞 t %s · 뒤 %s · 국면 %s · 오늘 %s) · ① %s · ② %s" % (
                        mk, hk, kind, "통과" if g3V["ok"] else "미달", g3V.get("mx"), e_.get("mT"), g3V.get("lateMx"), g3V.get("regOk"), g3V.get("nowOk"),
                        "통과" if gate1(bV) else "미달", "통과" if g2V else "미달"))
                    if g3V["ok"] and gate1(bV) and g2V:
                        varsel[hk] = kind
                        if hk == "5":
                            scores, test_all, br, fold_x, fold_x0, g2, pos, need, g3 = cv_, both, bV, fxV, fx0V, g2V, posV, needV, g3V
                            LAST_OOS[mk]["sc"] = cv_
                        else:
                            s20, t20, br20, fx20, g2_20, pos20, need20, g3_20 = cv_, both, bV, fxV, g2V, posV, needV, g3V
                            g1_20 = gate1(br20)
                            LAST_OOS[mk]["sc20"] = cv_
                        break
            log("      [OMNI-Q %s] 점수 변형 선택 — 5일 %s · 20일 %s" % (mk, varsel["5"] or "없음", varsel["20"] or "없음"))
        except Exception as e:  # noqa: BLE001
            log("      ⚠️ [OMNI-Q %s] 점수 변형 후보 실패: %r — 그대로" % (mk, e))
        lab_rep = {}
        if LAB:
            # (연구) DoubleEnsemble vs LightGBM — 미리 등록한 채택 규칙의 재료
            sde, tde = cv(y, "de")
            bde, fde, _, g2de, _, _ = judge(sde, tde, y, fwdv, "5일 · DoubleEnsemble")
            lab_rep["de"] = {"lb": bde["lb"], "t": bde["t"], "g2": g2de, "folds": fde, "lgbLb": br["lb"]}
            # (연구) [V33.558] 정규화 강화 LightGBM — 과적합 대응. ★미리 등록★: 두 시장 모두 ① 하한이 LGB 보다 ≥0.002 높고 ② 통과일 때만 채택
            sreg, treg = cv(y, "lgb_reg", diag="5일·정규화")
            breg, freg, _, g2reg, _, _ = judge(sreg, treg, y, fwdv, "5일 · 정규화 강화")
            lab_rep["reg"] = {"lb": breg["lb"], "t": breg["t"], "g2": g2reg, "folds": freg, "lgbLb": br["lb"],
                              "fit": fitdiag.get("5일·정규화"), "fitLgb": fitdiag.get("5일")}
            # (연구) 순위 머리 1·20일
            for Hh in (1,):   # 20일은 위에서 매 회차 잰다
                fh = (C.shift(-(Hh + 1)) / C.shift(-1) - 1.0)
                yh = fh.rank(axis=1, pct=True).values
                sh, th = cv(yh)
                bh, fxh, _, g2h, _, _ = judge(sh, th, yh, fh.values, "%d일 순위" % Hh)
                lab_rep["r%d" % Hh] = {"lb": bh["lb"], "t": bh["t"], "g2": g2h, "folds": fxh}
            # (연구) 상승 확률(절대) — AUC · 상위10% 상승 적중
            ydir = np.where(np.isfinite(fwdv), (fwdv > 0).astype(np.float32), np.nan)
            sd, td = cv(ydir, objective="binary")
            pp, yy = sd[td].reshape(-1), ydir[td].reshape(-1)
            mm = np.isfinite(pp) & np.isfinite(yy)
            auc = _auc(pp[mm], yy[mm].astype(int))
            log("      [OMNI-Q %s · 상승확률] 표본 밖 AUC %s · 기저 상승률 %.3f" % (mk, None if auc is None else round(auc, 4), float(np.mean(yy[mm]))))
            lab_rep["dir"] = {"auc": None if auc is None else round(auc, 4), "base": round(float(np.mean(yy[mm])), 4)}
            # (연구) 위험 — 다음 5일 실현변동성 순위 예측의 순위 IC
            vol = P["close"].pct_change(fill_method=None).rolling(5).std().shift(-5)
            yv = vol.rank(axis=1, pct=True).values
            sv_, tv_ = cv(yv)
            ics = []
            for d in tv_:
                a_, b_ = sv_[d], yv[d]
                ok_ = np.isfinite(a_) & np.isfinite(b_)
                if ok_.sum() >= 20:
                    ics.append(np.corrcoef(_rank01(a_[ok_]), _rank01(b_[ok_]))[0, 1])
            ric = float(np.nanmean(ics)) if ics else None
            log("      [OMNI-Q %s · 위험] 다음 5일 변동성 순위 IC %s (날 %d)" % (mk, None if ric is None else round(ric, 4), len(ics)))
            lab_rep["risk"] = {"ic": None if ric is None else round(ric, 4)}
            # [V33.543] ★위험 사이징 미리 등록 검정★ — 5일 상위10% 를 동일비중 vs 예측 위험 역가중(w ∝ 1/(0.5+위험순위), 평균 1, 0.6~1.4)
            #   채택: 두 시장 모두 ≥3/4 구간에서 샤프(기간 수익 평균/표준편차) ≥ 동일비중 × 1.10 · 평균 수익 하락 ≤ 0.02%p/기간
            sz = []
            for sp in splits:
                te = [d for d in days[sp.test] if d in set(test_all) and d in set(tv_)]
                eq_r, rw_r = [], []
                for d in te[::H]:
                    a5, rk, rr = scores[d], sv_[d], fwdv[d]
                    ok_ = np.isfinite(a5) & np.isfinite(rk) & np.isfinite(rr)
                    if ok_.sum() < 20:
                        continue
                    idx = np.where(ok_)[0]
                    kq = max(1, int(round(len(idx) * Q)))
                    top_ = idx[np.argsort(-a5[idx])[:kq]]
                    rkq = _rank01(sv_[d][idx])[np.argsort(-a5[idx])[:kq]]
                    w = 1.0 / (0.5 + rkq)
                    w = np.clip(w / w.mean(), 0.6, 1.4)
                    w = w / w.mean()
                    eq_r.append(float(np.mean(rr[top_])))
                    rw_r.append(float(np.sum(w * rr[top_]) / len(top_)))
                if len(eq_r) >= 10:
                    se, sr = float(np.std(eq_r)), float(np.std(rw_r))
                    sh_e = float(np.mean(eq_r)) / se if se > 0 else 0.0
                    sh_r = float(np.mean(rw_r)) / sr if sr > 0 else 0.0
                    sz.append({"shEq": round(sh_e, 4), "shRw": round(sh_r, 4), "muEq": round(float(np.mean(eq_r)), 5), "muRw": round(float(np.mean(rw_r)), 5),
                               "win": bool(sh_r >= sh_e * 1.10 and float(np.mean(rw_r)) >= float(np.mean(eq_r)) - 0.0002)})
            nwin = sum(1 for z in sz if z["win"])
            ok_sz = bool(len(sz) >= 3 and nwin >= max(3, int(math.ceil(0.75 * len(sz)))))
            log("      [OMNI-Q %s · 위험 사이징] 구간 %s → 이김 %d/%d → %s" % (mk, sz, nwin, len(sz), "통과" if ok_sz else "미달"))
            lab_rep["sizing"] = {"folds": sz, "wins": nwin, "ok": ok_sz}
        g1 = gate1(br)
        # 최종 모델: 라벨이 있는 모든 날로 학습 → 마지막 날(오늘 피처) 채점
        Xa, ya = X[days].reshape(-1, F), y5tr[days].reshape(-1)
        m = np.isfinite(ya)
        bst = (DoubleEnsemble().fit(Xa[m], ya[m]) if LEARNER_5D == "de" else
               _fit_lgb(Xa[m], ya[m], rounds=(150 if LEARNER_5D == "lgb_reg" else 300), reg=(LEARNER_5D == "lgb_reg")))
        # 미완성 봉 금지: 한국 장중(00:00~06:30Z)에 돌면 오늘 일봉이 덜 찼다 → 어제까지(미국은 이 학습기 시각에 장이 닫혀 있다)
        last = _last_row(mk, C, D)
        s_last = bst.predict(X[last]).astype(np.float64)
        ok = np.isfinite(s_last) & np.isfinite(X[last]).any(axis=1)
        syms = [C.columns[j] for j in range(S) if ok[j]]
        sv = s_last[ok]
        pct = (np.argsort(np.argsort(sv)) + 0.5) / len(sv) if len(sv) else sv
        sc = {s: round(float(p), 4) for s, p in zip(syms, pct)}
        k = max(1, int(round(len(syms) * Q)))
        top = [syms[j] for j in np.argsort(-sv)[:k]]
        day = str(C.index[last])
        # [V33.539] 복합 머리 — 오늘 점수(같은 피처 · 각자 라벨로 전체 학습). 발언은 5일 머리만(관문 ①②③). 나머지는 기록·관측용.
        extra = {}
        head_models = {}   # [V33.584] 평일 채점용으로 보관(캐시)
        try:
            def _final(lab, objective="regression", key=None):
                la = lab[days].reshape(-1)
                mm = np.isfinite(la)
                mdl_ = _fit_lgb(Xa[mm], la[mm], objective)
                if key:
                    head_models[key] = mdl_
                return mdl_.predict(X[last])[ok]
            def _pctmap(v):
                pv = (np.argsort(np.argsort(v)) + 0.5) / len(v)
                return {s_: round(float(p_), 4) for s_, p_ in zip(syms, pv)}
            for Hh in (1, 20):
                fh = (C.shift(-(Hh + 1)) / C.shift(-1) - 1.0)
                lab_h = yM20 if (Hh == 20 and labsel["20"] == "matched") else fh.rank(axis=1, pct=True).values   # [V33.686] 20일 머리 맞춤 라벨 채택 시
                extra["r%d" % Hh] = _pctmap(_final(lab_h, key="r%d" % Hh))
            ydir = np.where(np.isfinite(fwdv), (fwdv > 0).astype(np.float32), np.nan)
            extra["pUp"] = {s_: round(float(p_), 4) for s_, p_ in zip(syms, _final(ydir, "binary", key="pUp"))}
            vol = P["close"].pct_change(fill_method=None).rolling(5).std().shift(-5)
            extra["risk"] = _pctmap(_final(vol.rank(axis=1, pct=True).values, key="risk"))
        except Exception as e:  # noqa: BLE001
            log("      ⚠️ [OMNI-Q %s] 복합 머리 채점 실패: %r — 5일 머리만 올린다" % (mk, e))
        # [V33.688] 채택한 점수 변형을 오늘 점수에도 — 5일(sc·top) · 20일(heads.r20)
        try:
            if (varsel["5"] or varsel["20"]) and extra.get("r20"):
                p5 = np.array([sc[s_] for s_ in syms], dtype=np.float32)[None, :]
                p20 = np.array([extra["r20"].get(s_, np.nan) for s_ in syms], dtype=np.float32)[None, :]
                colix = {c_: j for j, c_ in enumerate(C.columns)}
                bl = bucket_recent(bk, last)[[colix[s_] for s_ in syms]][None, :]
                if varsel["5"]:
                    v5 = score_variant(varsel["5"], p5, p20, bl)[0]
                    okv = np.isfinite(v5)
                    pv = np.full(len(v5), np.nan)
                    pv[okv] = (np.argsort(np.argsort(v5[okv])) + 0.5) / okv.sum()
                    sc = {s_: round(float(p_), 4) for s_, p_ in zip(syms, pv) if np.isfinite(p_)}
                    top = [s_ for s_, _ in sorted(sc.items(), key=lambda kv: -kv[1])[:k]]
                if varsel["20"] in ("crash5", "crashH5"):   # 오늘이 폭락 국면이면 20일 머리 = 5일 머리 점수(변형 반영) · crashH5 는 워커가 5일 보유
                    if str(regs[last]) == "CRASH":
                        extra["r20"] = dict(sc)
                    elif varsel["20"] == "crashH5":
                        v20 = score_variant("neutral", p20, p5, bl)[0]
                        okv = np.isfinite(v20)
                        pv = np.full(len(v20), np.nan)
                        pv[okv] = (np.argsort(np.argsort(v20[okv])) + 0.5) / okv.sum()
                        extra["r20"] = {s_: round(float(p_), 4) for s_, p_ in zip(syms, pv) if np.isfinite(p_)}
                elif varsel["20"]:
                    v20 = score_variant(varsel["20"], p20, p5, bl)[0]
                    okv = np.isfinite(v20)
                    pv = np.full(len(v20), np.nan)
                    pv[okv] = (np.argsort(np.argsort(v20[okv])) + 0.5) / okv.sum()
                    extra["r20"] = {s_: round(float(p_), 4) for s_, p_ in zip(syms, pv) if np.isfinite(p_)}
        except Exception as e:  # noqa: BLE001
            log("      ⚠️ [OMNI-Q %s] 오늘 점수 변형 실패: %r" % (mk, e))
        # [V33.684] 실시간 장부(같은 맞춤 기준 · 회수 장치) — ③ 모의 판정은 위(라벨 선택과 함께)
        live = _ledger(req, BASE, HDR, mk, C, fwdv, bk, y, H, log)
        live20 = _ledger(req, BASE, HDR, mk, C, f20.values, bk, y20, H20, log)
        old3, old3_20 = _ledger_old(req, BASE, HDR, mk, C, y, H, log), _ledger_old(req, BASE, HDR, mk, C, y20, H20, log)
        for tg, gg, lv in (("5일", g3, live), ("20일", g3_20, live20)):
            e_ = gg.get("early") or {}
            log("      [OMNI-Q %s · %s] ③ 모의 시뮬 거래 %d · 맞춤 초과 %s(앞 %s달 t %s · 이긴 달 %s) · 뒤 20%% 초과 %s(%s건) · 순수익 %s → %s · 실시간 장부 %d일 초과 %s%s" % (
                mk, tg, gg.get("n", 0), gg.get("mx"), e_.get("mN"), e_.get("mT"), e_.get("mWin"), gg.get("lateMx"), gg.get("lateN"), gg.get("net"),
                "통과" if gg["ok"] else "미달", lv["days"], lv["mx"], " → 회수" if lv["revoke"] else ""))
            log("        국면별 맞춤 초과 %s · 확실히 지는 국면 없음 %s · 오늘 국면 %s → %s" % (
                " · ".join("%s n%d %+.3f%%(t %s)" % (b["ko"], b["n"], b["mean"] * 100, b["t"]) for b in gg.get("byReg") or []),
                "예" if gg.get("regOk") else "아니오", REG_KO.get(gg.get("regNow"), gg.get("regNow")), "통과" if gg.get("nowOk") else "미달"))
            ss_ = gg.get("stopSim")
            if ss_:   # [V33.860] 손절 넣은 모의(측정만)
                ex_ = ss_.get("exits") or {}
                log("        손절 넣은 모의 — 맞춤 초과 %s(무손절 %s) · 앞 t %s · 뒤 %s · 순수익 %s(무손절 %s) · 절대 승률 %s(무손절 %s) · 손절로 끝 %s · 평균 보유 %s일 · 손절 %s건 %s · 갭 %s건 %s · EOD %s건 %s → 이 자로면 %s" % (
                    ss_.get("mx"), gg.get("mx"), (ss_.get("early") or {}).get("mT"), ss_.get("lateMx"), ss_.get("net"), gg.get("net"), ss_.get("absWin"), ss_.get("absWin0"),
                    ss_.get("stopFrac"), ss_.get("held"), (ex_.get("stop") or {}).get("n"), (ex_.get("stop") or {}).get("mean"), (ex_.get("gap") or {}).get("n"),
                    (ex_.get("gap") or {}).get("mean"), (ex_.get("eod") or {}).get("n"), (ex_.get("eod") or {}).get("mean"), "통과" if ss_.get("okIf") else "미달"))
        top20 = []
        r20 = extra.get("r20") or {}
        if r20:
            k20 = max(1, int(round(len(r20) * Q)))
            top20 = [s_ for s_, _ in sorted(r20.items(), key=lambda kv: -kv[1])[:k20]]
        use5 = G3_MODE == "sim" or (G3_MODE == "auto" and g3["ok"])
        use20 = G3_MODE == "sim" or (G3_MODE == "auto" and g3_20["ok"])
        speak = speak_of({"g1": {"ok": g1}, "g2": {"ok": g2}, "g3": g3, "g3live": live}) if use5 else bool(g1 and g2 and old3["ok"])
        speak20 = speak_of({"g1": {"ok": g1_20}, "g2": {"ok": g2_20}, "g3": g3_20, "g3live": live20}) if use20 else bool(g1_20 and g2_20 and old3_20["ok"])
        log("      [OMNI-Q %s] ③ 방식 %s — 5일 %s · 20일 %s (종전 실시간 30일: 5일 %d일 하한 %s · 20일 %d일 하한 %s)" % (
            mk, G3_MODE, "모의" if use5 else "종전", "모의" if use20 else "종전", old3["days"], old3["lb"], old3_20["days"], old3_20["lb"]))
        g3s = g3s_20 = None
        if not use5:   # 종전 판정 — 모의 결과는 g3sim 으로 기록만
            g3, live, g3s = dict(old3, needDays=G3_MIN_DAYS), None, g3
        if not use20:
            g3_20, live20, g3s_20 = dict(old3_20, needDays=G3_MIN_DAYS), None, g3_20
        t_ms = int(time.time() * 1000)
        body = {"mkt": mk, "day": day, "h": H, "q": Q, "trainedAt": t_ms, "scoredAt": t_ms, "scoreOnly": False, "nFeat": len(names), "n": len(sc), "y5": Y5MODE or "5d",
                "scores": sc, "top": top, "heads": extra, "learner": LEARNER_5D, "lab": lab_rep or None,
                "featGroups": FEAT_GROUPS.get(mk), "featTop": _imp_top(bst, names), "struct": _struct(bst, names),
                "gate": {"g1": dict(br, ok=g1, needT=G1_T), "g2": {"folds": fold_x, "foldsFullSwap": fold_x0, "band": BAND, "pos": pos, "need": need, "ok": g2},
                         "g3": g3, "g3live": live, "g3sim": g3s, "speak": speak, "fit": fitdiag.get("5일"), "label": labsel["5"], "variant": varsel["5"]},
                "top20": top20,
                "gate20": {"g1": dict(br20, ok=g1_20, needT=G1_T), "g2": {"folds": fx20, "band": BAND, "step": H20, "pos": pos20, "need": need20, "ok": g2_20},
                           "g3": g3_20, "g3live": live20, "g3sim": g3s_20, "speak": speak20, "fit": fitdiag.get("20일"), "label": labsel["20"], "variant": varsel["20"]}}
        out[mk] = body["gate"]
        if isinstance(cache, dict):   # [V33.584] 다음 금요일까지 평일 회차가 이 모델로 채점한다
            cache[mk] = {"names": list(names), "trainedAt": t_ms, "learner": LEARNER_5D, "bst": bst, "heads": head_models,
                         "gate": body["gate"], "gate20": body["gate20"], "lab": body["lab"], "nFeat": len(names),
                         "featGroups": body["featGroups"], "featTop": body["featTop"], "struct": body["struct"]}
            cache["_trained"] = True
        log("      [OMNI-Q %s] 오늘(%s) %d종목 채점 · 상위 %d · 발언 %s (%.0fs)" % (mk, day, len(sc), len(top), "가능" if speak else "불가(섀도우)", time.time() - t0))
        if req is not None:
            try:
                r = req.post(BASE + "/api/omni-q", headers=HDR, json=body, timeout=120)
                log("      [OMNI-Q %s] 업로드 %s %s" % (mk, r.status_code, r.text[:200]))
            except Exception as e:  # noqa: BLE001
                log("      ⚠️ [OMNI-Q %s] 업로드 실패: %r" % (mk, e))
    return out
