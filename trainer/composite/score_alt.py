"""[V33.1056] 원자재 계좌 비중 채점 — 학습 없음, 1초. 금(IAU)·원자재 묶음(BCI), 나머지는 초단기 국채(SGOV). 주식 종합 판단과 같은 출력 형식.
점수 = (추세 21/63/126/252일 + 달러 126일 + 실질금리(TIP) 126일)/3 의 21일 평균 → 확신 clip(.5+점수, 0, 1) → 목표변동성 12%(120일) · 합 ≤ 1.
확인 구간 2020~26 샤프: 이 식 0.55 · 종전 추세 매매 0.25 · 고정 보유(금50/묶음25/현금25) 0.64. 종전보다 낫고 고정 보유는 못 이겼다 — 사용자 지시(유동 비중)로 켠다.
사용: python3 score_alt.py [RAW폴더] [출력.json] [--asof YYYY-MM-DD]"""
import datetime as dt, json, os, sys
from zoneinfo import ZoneInfo
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__))
def bars(raw, s, asof=None):
    j = json.load(open(os.path.join(raw, s.replace("^", "_").replace("=", "-") + ".json"))); z = ZoneInfo("America/New_York")
    ix = pd.DatetimeIndex(pd.to_datetime(j["t"], unit="s", utc=True)).tz_convert(z).tz_localize(None).normalize()
    a = pd.Series(np.array([np.nan if x is None else x for x in (j.get("a") or j["c"])], float), ix); a = a[np.array([x is not None for x in j["c"]])]; a = a[~a.index.duplicated(keep="last")]
    now = dt.datetime.now(z)                                   # 장 중 미완성 봉 제외(score_composite.closed_only 와 같은 뜻)
    if (now.hour, now.minute) < (16, 15): a = a[a.index < pd.Timestamp(now.date())]
    return a[:asof] if asof else a
def xs(r, T, n): return np.log1p(r).rolling(n, min_periods=n).sum() - np.log1p(T).rolling(n, min_periods=n).sum()
def score(raw, rec, asof=None):
    A = list(rec["budget"]); vn = rec["vol_n"]; B = {s: bars(raw, s, asof) for s in A + ["TIP", "^IRX", "DX-Y.NYB", "^GSPC"]}; ix = B["^GSPC"].index
    late = {a: int((ix > B[a].index[-1]).sum()) for a in A}
    if max(late.values()) > 2: raise SystemExit("원자재 ETF 일봉이 %s 거래일 늦다 — 채점하지 않는다" % late)
    ret = lambda s: B[s].reindex(ix).ffill(limit=5).pct_change(fill_method=None)
    R = pd.DataFrame({a: ret(a) for a in A})
    T = (B["^IRX"].reindex(B["^IRX"].index.union(ix)).ffill().reindex(ix) / 100).shift(1) * pd.Series(ix, ix).diff().dt.days.fillna(1) / 360
    d = B["DX-Y.NYB"].reindex(ix).ffill(); tr = lambda r: pd.concat([(xs(r, T, n) > 0).astype(float).where(xs(r, T, n).notna()) for n in rec["lookbacks"]], axis=1).mean(axis=1) * 2 - 1
    S = {"trend": pd.DataFrame({a: tr(R[a]) for a in A}), "dollar": pd.DataFrame({a: -np.sign(d - d.shift(126)) for a in A}), "real": pd.DataFrame({a: np.sign(xs(ret("TIP"), T, 126)) for a in A})}
    s = (sum(S[k].fillna(0) for k in S) / len(S)).rolling(rec["smooth"], min_periods=1).mean(); conv = (.5 + s).clip(0, 1)
    V = R.rolling(vn, min_periods=vn // 2).std() * 252 ** .5; b = pd.Series(rec["budget"], dtype=float); b /= b.sum(); full = (b / V).fillna(0)
    pv = (full.shift(1) * R.fillna(0)).sum(axis=1).rolling(vn, min_periods=vn // 2).std() * 252 ** .5
    W = (conv * b / V).fillna(0).mul(rec["target_vol"] / pv, axis=0); W = W.div(W.sum(axis=1).clip(lower=1), axis=0)
    w, cv, v, q, cal, buy = W.iloc[-1], conv.iloc[-1], V.iloc[-1], s.iloc[-1].rank(pct=True), rec["cal"], []
    for a in sorted(A, key=lambda a: -w[a]):
        e = float(np.interp(cv[a], cal["conv"], cal["e5"])); buy.append({"s": a, "w": round(float(w[a]), 4), "q": round(float(q[a]), 4), "p": round(float(np.interp(cv[a], cal["conv"], cal["p"])), 3), "e5": round(e * 100, 3), "radj": round(e / max(1e-4, float(v[a]) / 252 ** .5), 3)})
    cash = round(1 - float(w.sum()), 4); buy.append({"s": rec["cash"], "w": cash, "q": 0.0, "p": 0.5, "e5": 0.0, "radj": 0.0})
    return {"day": str(ix[-1].date()), "policy": rec["policy"], "exposure": round(1 - cash, 4), "bear": False, "dd_brake": [-1, 0, 1], "buy": [x for x in buy if x["w"] > 0], "scores": {a: round(float(q[a]), 4) for a in A}}
if __name__ == "__main__":
    av = sys.argv[1:]; asof = None
    if "--asof" in av: i = av.index("--asof"); asof = av[i + 1]; av = av[:i] + av[i + 2:]
    m = score(av[0] if av else os.path.join(HERE, "..", "unified_q", "raw"), json.load(open(os.path.join(HERE, "alt_recipe.json"))), asof)
    json.dump({"cm": m}, open(av[1] if len(av) > 1 else os.path.join(HERE, "alt_latest.json"), "w"), ensure_ascii=False)
    print("원자재", m["day"], m["policy"], [(b["s"], b["w"]) for b in m["buy"]])
