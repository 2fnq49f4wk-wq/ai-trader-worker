"""[V33.1057] 대체자산 3계좌 비중 채점 — 원자재(cm) · 미국 채권(bdus) · 한국 채권(bdkr). 학습 없음, 1초. 주식 종합 판단과 같은 출력 형식.
점수 = 신호 평균의 21일 평균 → 확신 clip(.5+점수, 0, 1) → 목표 변동성(원자재 12% · 미 채권 6% · 한 채권 2.5%) · 합 ≤ 1 · 나머지는 초단기 국채/단기채권.
신호: 추세 21/63/126/252일(공통) · 원자재 = 달러 126일 + 실질금리(TIP) 126일 · 채권 = 금리 곡선(3개월·5년·10년)의 이자 매력.
확인 구간 2020~26 샤프(이 식 / 고정 보유): 원자재 0.55 / 0.64(종전 추세 매매 0.25) · 미 채권 −0.48 / −0.35 · 한 채권 −0.67 / −0.29.
★채권은 고정 비중보다 나았다는 증거가 없다★ — 사용자 지시(1/1 "채권도 고정비중으로 하지 말고")로 켠다. 되돌리려면 alt_recipe.json 그룹의 policy 를 switch 아닌 값으로.
사용: python3 score_alt.py [RAW폴더] [출력.json] [--asof YYYY-MM-DD]"""
import datetime as dt, json, os, sys
from zoneinfo import ZoneInfo
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__))
def bars(raw, s, asof=None):
    kr = s.endswith(".KS"); z = ZoneInfo("Asia/Seoul" if kr else "America/New_York")
    j = json.load(open(os.path.join(raw, s.replace("^", "_").replace("=", "-") + ".json")))
    ix = pd.DatetimeIndex(pd.to_datetime(j["t"], unit="s", utc=True)).tz_convert(z).tz_localize(None).normalize()
    a = pd.Series(np.array([np.nan if x is None else x for x in (j.get("a") or j["c"])], float), ix); a = a[np.array([x is not None for x in j["c"]])]; a = a[~a.index.duplicated(keep="last")]
    now = dt.datetime.now(z)                                   # 장 중 미완성 봉 제외(score_composite.closed_only 와 같은 뜻)
    if (now.hour, now.minute) < ((15, 45) if kr else (16, 15)): a = a[a.index < pd.Timestamp(now.date())]
    return a[:asof] if asof else a
def xs(r, T, n): return np.log1p(r).rolling(n, min_periods=n).sum() - np.log1p(T).rolling(n, min_periods=n).sum()
def score(raw, rec, g, asof=None):
    sp, vn, C = rec["groups"][g], rec["vol_n"], rec["carry"]; A, kr = list(sp["budget"]), g == "bdkr"; M0 = {}
    B = lambda s: M0[s] if s in M0 else M0.setdefault(s, bars(raw, s, asof))
    ix = B("114260.KS").index.intersection(B("148070.KS").index) if kr else B("^GSPC").index
    late = {a: int((ix > B(a).index[-1]).sum()) for a in A + ([sp["cash"]] if kr else [])}
    if max(late.values()) > 2: raise SystemExit("%s 일봉이 %s 거래일 늦다 — 채점하지 않는다" % (g, late))
    ret = lambda s: B(s).reindex(ix).ffill(limit=5).pct_change(fill_method=None); R = pd.DataFrame({a: ret(a) for a in A})
    M = pd.DataFrame({k: B(s) for k, s in (("irx", "^IRX"), ("y5", "^FVX"), ("y10", "^TNX"))}).ffill() / 100
    if kr: M.index = M.index + pd.Timedelta(days=1)            # 미국 금리는 한국 다음 날부터 안다
    M = M.reindex(M.index.union(ix)).ffill().reindex(ix)
    T = ret(sp["cash"]).fillna(0) if kr else M.irx.shift(1) * pd.Series(ix, ix).diff().dt.days.fillna(1) / 360
    tr = lambda r: pd.concat([(xs(r, T, n) > 0).astype(float).where(xs(r, T, n).notna()) for n in rec["lookbacks"]], axis=1).mean(axis=1) * 2 - 1
    S = {"trend": pd.DataFrame({a: tr(R[a]) for a in A})}
    if "carry" in sp["signals"]:
        c = (M.y5 - M.irx) + C["roll_mult"] * (M.y10 - M.y5) / C["roll_div"]; m = c.rolling(C["z_win"], min_periods=C["z_min"]); z = ((c - m.median()) / m.std()).clip(-2, 2) / 2
        S["carry"] = pd.DataFrame({a: (0 * z if a in ("LQD", "HYG") else z) for a in A})
    if "dollar" in sp["signals"]:
        d = B("DX-Y.NYB").reindex(ix).ffill(); S["dollar"] = pd.DataFrame({a: -np.sign(d - d.shift(126)) for a in A}); S["real"] = pd.DataFrame({a: np.sign(xs(ret("TIP"), T, 126)) for a in A})
    s = (sum(S[k].fillna(0) for k in S) / len(S)).rolling(rec["smooth"], min_periods=1).mean(); conv = (.5 + s).clip(0, 1)
    V = R.rolling(vn, min_periods=vn // 2).std() * 252 ** .5; b = pd.Series(sp["budget"], dtype=float); b /= b.sum(); full = (b / V).fillna(0)
    pv = (full.shift(1) * R.fillna(0)).sum(axis=1).rolling(vn, min_periods=vn // 2).std() * 252 ** .5
    W = (conv * b / V).fillna(0).mul(sp["target_vol"] / pv, axis=0); W = W.div(W.sum(axis=1).clip(lower=1), axis=0)
    w, cv, v, q, cal, buy = W.iloc[-1], conv.iloc[-1], V.iloc[-1], s.iloc[-1].rank(pct=True), sp["cal"], []
    if not np.isfinite(w.to_numpy()).all(): raise SystemExit(g + " 비중에 빈 값 — 채점하지 않는다")
    for a in sorted(A, key=lambda a: -w[a]):
        e = float(np.interp(cv[a], cal["conv"], cal["e5"])); buy.append({"s": a, "w": round(float(w[a]), 4), "q": round(float(q[a]), 4), "p": round(float(np.interp(cv[a], cal["conv"], cal["p"])), 3), "e5": round(e * 100, 3), "radj": round(e / max(1e-4, float(v[a]) / 252 ** .5), 3)})
    cash = round(1 - float(w.sum()), 4); buy.append({"s": sp["cash"], "w": cash, "q": 0.0, "p": 0.5, "e5": 0.0, "radj": 0.0})
    return {"day": str(ix[-1].date()), "policy": sp["policy"], "exposure": round(1 - cash, 4), "bear": False, "dd_brake": [-1, 0, 1], "buy": [x for x in buy if x["w"] > 0], "scores": {a: round(float(q[a]), 4) for a in A}}
if __name__ == "__main__":
    av = sys.argv[1:]; asof = None; out = {}
    if "--asof" in av: i = av.index("--asof"); asof = av[i + 1]; av = av[:i] + av[i + 2:]
    rec = json.load(open(os.path.join(HERE, "alt_recipe.json")))
    for g in rec["groups"]:
        try: m = out[g] = score(av[0] if av else os.path.join(HERE, "..", "unified_q", "raw"), rec, g, asof); print(g, m["day"], m["policy"], [(b["s"], b["w"]) for b in m["buy"]])
        except (Exception, SystemExit) as e: print("★" + g + " 채점 실패★", repr(e)[:200])      # 한 계좌가 실패해도 나머지는 올린다 — 워커는 지난 채점을 6일까지 쓴다
    json.dump(out, open(av[1] if len(av) > 1 else os.path.join(HERE, "alt_latest.json"), "w"), ensure_ascii=False)
    sys.exit(0 if out else 1)
