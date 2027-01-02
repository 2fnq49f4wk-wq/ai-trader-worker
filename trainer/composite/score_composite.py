"""복합 판단(스택) 채점 전용 — 학습 없음 · GitHub Actions 2 vCPU · ≤3분 목표.
Layer1: UNIFIED-Q v3(h5/h20/h60 · umodel3 동결) + OMNI-Q 대용(동물원 일봉 팩터 LightGBM · 최근 420거래일만 계산) + 매매법 발화(설명·청산용, 메타 가중 0)
Layer2: 메타 V1(씨앗 3 순위 평균) → 백분위 q · 보정 P(초과>0) · E[초과5일] · 위험조정 = E/vol20
Layer3: 상위 K 동일가중 · 이름 15% 상한 · 그룹 노출 = 1.0(강세) / 0.6(지수 200일선 아래, us·kr) · 낙폭 브레이크(−15% → 0.5, −7.5% 회복 시 해제)는 워커가 계좌 낙폭으로 적용
뉴스 감성: 시점 안전 이력 ≥250 거래일 전까지 가중 0(아래 news_weight).
사용: python3 score_composite.py [--no-fetch]   출력: composite_latest.json"""
import gzip, json, os, sys, time
import numpy as np, pandas as pd, lightgbm as lgb
HERE = os.path.dirname(os.path.abspath(__file__)); U = os.environ.get("UQ_DIR", os.path.join(HERE, "..", "unified_q"))
sys.path.insert(0, HERE); sys.path.insert(0, U); sys.path.append(os.path.join(HERE, "..", "modal"))
import train_unified as tu
T0 = time.time()

# [V33.987] 장 중 봉 제외 — GHA 예약이 7~10시간 늦게 돌아(08:35Z 예약 → 15:56~18:07Z 실행) 미국 장 중 미완성 봉을 '채점일' 로 썼다(12-23 15:56Z us 12-23).
#   시장 현지 마감(+15분) 전이면 오늘 날짜 행을 뺀다. 날짜는 load_bars 가 거래소 현지 날짜로 맞춘 값.
_CLOSE = {"us": ("America/New_York", 16, 15), "alt": ("America/New_York", 16, 15), "kr": ("Asia/Seoul", 15, 45), "jp": ("Asia/Tokyo", 15, 45), "cn": ("Asia/Shanghai", 15, 15)}
def closed_only(sub, g):
    import datetime as _dt
    from zoneinfo import ZoneInfo as _Z
    tz, h, m = _CLOSE.get(g, ("UTC", 23, 59)); now = _dt.datetime.now(_Z(tz))
    if (now.hour, now.minute) < (h, m): sub = sub[sub["date"] < pd.Timestamp(now.date())]
    return sub
def coverage_note(sub):
    c = sub.groupby("date").size().tail(4)
    return " ".join("%s:%d" % (str(d)[5:10], n) for d, n in c.items())

def lb(fn, base):
    with gzip.open(os.path.join(base, fn), "rt") as f: return lgb.Booster(model_str=f.read())
def news_weight(rec):
    p = os.path.join(U, "news", "history_days.json")   # news_collect 가 쌓은 시점 안전 감성 일수(없으면 0)
    n = json.load(open(p)).get("days", 0) if os.path.exists(p) else 0
    return (0.0 if n < rec["news"]["min_days"] else rec["news"].get("w_after", 0.0)), n
def name_weights(v):
    """[V33.1057] 순위 순 종목의 20일 변동성 → 비중(합 1 · 상한 없음): 절반 고르게 + 절반 (순위 확신 ÷ 변동성). 워커 compWeights 와 같은 식"""
    n = len(v); a = v.where(v > 0); med = a.median(); a = a.fillna(med).clip(lower=med / 2) if med == med else v * 0 + 1
    c = pd.Series(np.arange(n, 0, -1.0), index=v.index) / a if med == med else a; return 0.5 / n + 0.5 * c / c.sum()
def mkt_risk(x, norm):
    """시장 위험 0~1 = 네 칸 평균: 200일선 아래 깊이(−10%=1) · 지수 변동성(평소의 2배=1) · VIX(40=1) · 신용(HYG/LQD 20일 −5%=1). 없는 값은 0"""
    f = lambda c: float(x[c].iloc[0]) if c in x and x[c].iloc[0] == x[c].iloc[0] else None; k = lambda a: round(min(1.0, max(0.0, a)), 3); m, v, i, c = f("ix_ma200"), f("ix_vol20"), f("vix"), f("credit_r20")
    o = {"t": k(-m / .10) if m is not None else 0, "v": k(v / norm - 1) if v is not None else 0, "x": k((i - 20) / 20) if i is not None else 0, "c": k(-c / .05) if c is not None else 0}; o["b"] = round(sum(o.values()) / 4, 4); return o
def main():
    rec = json.load(open(os.path.join(HERE, "composite_recipe.json"))); uq = json.load(open(os.path.join(U, "uq3_recipe.json")))
    df, meta_ = tu.build(fetch="--no-fetch" not in sys.argv[1:]); t_build = time.time() - T0
    UB = {mb: [lb(f, U) for f in fs] for mb, fs in uq["members"].items()}
    MB = [lb(f, HERE) for f in rec["members"]]
    import common, omq_core
    out = {}; nw, nd = news_weight(rec); NB = tu.fd.no_buy(tu.load_bars)   # [V33.1032] 점수만 내고 사지 않는 종목(ETF · 100주를 못 사는 종목)
    shadow = {}   # 날마다 두 순위를 함께 남긴다: c1 = 실전(V1 + 장기) · v1 = 장기를 뺀 순위(비교용)
    # [V33.1065] ★장기 판단 추가(사용자 2027-01-02 "지금 버전에서 60일 이상 바라보는 거 추가만")★ 최종 순위 = V1 순위 + 장기 순위(15·30·60·126·252거래일 머리 평균) 1:1.
    #   근거의 한계: 2020~26 합산 +1.7%p/년(t .71) — 우연과 구별되지 않는다. 불러오기·채점·뉴스 지수가 하나라도 빠지면 그 시장은 V1 순위와 V1 보정표로 돌아간다.
    try:
        import c1_score; rec1 = c1_score.load_recipe(); recL = json.load(open(os.path.join(HERE, "c1", "long_recipe.json")))
    except Exception as e: rec1 = recL = None; print("  [장기] 못 불러옴 → V1 만", repr(e)[:120], flush=True)
    for g, heads in uq["heads"].items():
        sub = closed_only(df[df.grp == g], g); print("  [채점일]", g, coverage_note(sub), flush=True)
        cnt = sub.groupby("date").size(); good = cnt[cnt >= 0.8 * cnt.tail(60).median()].index   # [V33.980] 끝날 원천이 비면(야후 null 봉) 그 날 빼고 — 종전: 알트가 한국 채권 3종만 남은 날을 '마지막 날'로 채점
        sub = sub[sub.date <= good.max()]; days = np.sort(sub.date.unique()); last = days[-1]
        P_all = common.panel(g, years=2); P = {k: v.loc[:last].iloc[-420:] for k, v in P_all.items()}   # [V33.980] UQ 와 같은 채점일까지만(빈 끝날 행 제외)   # OMNI 대용: 최근 420거래일만
        D = omq_core.ohlcv(P); names = json.load(open(os.path.join(HERE, "models", "omq_%s_cols.json" % g)))
        X, nm = omq_core.zoo(D, set(names)); X = X[:, :, [nm.index(n) for n in names]] if set(names) <= set(nm) else None; OM = lb("models/omq_%s.txt.gz" % g, HERE)
        def score_day(d):   # [V33.1067] 채점일 하루의 피처 표와 메타 점수 — 결합 그림자 책이 지난 날도 같은 식으로 채점한다
            x = sub[sub.date == d].copy(); i = int(np.searchsorted(days, d)); xd = D["close"].index.get_loc(pd.Timestamp(d))
            for h, spec in heads.items():                      # UQ 머리(평활 = 최근 sm 거래일 순위 평균 → 재순위)
                sm = int(spec.get("smooth", 1)); xs = sub[sub.date.isin(days[max(0, i + 1 - sm):i + 1])]; acc = pd.Series(0.0, index=xs.index)
                for mb in spec["members"]:
                    p = pd.Series(sum(b.predict(xs[uq["cols"][mb]].values) for b in UB[mb]), index=xs.index); acc += p.groupby(xs.date).rank(pct=True)
                r = acc.groupby(xs.date).rank(pct=True).groupby(xs.sym).mean()
                x["uq_" + h] = r.reindex(x.sym.values).rank(pct=True).values
            x["omq"] = pd.Series(OM.predict(X[xd]), index=D["close"].columns).rank(pct=True).reindex(x.sym.values).values if X is not None else 0.5
            x["gc"] = rec["gc"][g]
            for c in rec["cols"]:
                if c not in x.columns: x[c] = x.get("raw_" + c[4:], np.nan) if c.startswith("raw_") else np.nan
            return x, sum(b.predict(x[rec["cols"]].values.astype(np.float32)) for b in MB) / len(MB)
        x, sc = score_day(last)
        q = pd.Series(sc, index=x.sym.values).rank(pct=True); C = rec["cal"][g]
        lon = False   # 이 시장에 장기 판단이 들어갔는가
        if rec1 is not None and g in recL["cal"]:
            try:
                nn = [c for c in rec1["features"] if c.startswith("news_") and (c not in x.columns or x[c].isna().all())]
                if nn: raise ValueError("뉴스 지수 없음 %s" % nn[:3])   # 빈칸으로 채점하면 오류 없이 상위 종목 22~31%가 바뀐다
                c1 = c1_score.c1_scores(x, sc, rec1)[g]; n2 = 2 * rec["K"][g]   # 유지 띠(2K)까지 순위 순으로 — 나중에 같은 교체 규칙으로 두 안을 비교
                shadow[g] = {"day": str(pd.Timestamp(last).date()), "k": rec["K"][g], "v1": [s for s in q.sort_values(ascending=False).index if s not in NB][:n2]}
                if set(c1) != set(q.index): raise ValueError("종목이 다름 %d/%d" % (len(c1), len(q)))
                q = pd.Series(c1).reindex(q.index); C = recL["cal"][g]; lon = True
                shadow[g]["c1"] = [s for s in q.sort_values(ascending=False).index if s not in NB][:n2]   # 매수 목록과 같은 정렬(동점 순서까지 같게)
            except Exception as e: shadow.pop(g, None); print("  [장기] %s → V1 만" % g, repr(e)[:160], flush=True)
        pwin = np.interp(q.values, C["q"], C["p"]); e5 = np.interp(q.values, C["q"], C["e5"])
        vol = x["raw_vol20"].values if "raw_vol20" in x else np.full(len(x), C["vol_med"])
        k = rec["K"][g]; top = pd.Index([s for s in q.sort_values(ascending=False).index if s not in NB][:k])
        vs = pd.Series(vol, index=x.sym.values); w = name_weights(vs[top])
        bear = float(x["ix_ma200"].iloc[0]) <= 0 if "ix_ma200" in x else False
        expo = rec["exposure"]["bear_mult"] if (bear and g in rec["exposure"]["groups_regime"]) else 1.0
        out[g] = {"day": str(pd.Timestamp(last).date()), "policy": rec["policy"][g], "exposure": expo, "bear": bool(bear),
                  "mkt": mkt_risk(x, rec["exposure"]["norm_vol"][g]) if g in rec["exposure"]["norm_vol"] else None, "vol": {s: round(float(vs[s]), 5) for s in q.sort_values(ascending=False).index[:2 * k + 10] if vs[s] == vs[s]}, "buy": [{"s": s, "w": round(float(w[s] * expo), 4), "q": round(float(q[s]), 4),
                  "p": round(float(pwin[q.index.get_loc(s)]), 3), "e5": round(float(e5[q.index.get_loc(s)]) * 100, 3),
                  "radj": round(float(e5[q.index.get_loc(s)] / max(1e-3, vol[q.index.get_loc(s)])), 3)} for s in top],
                  "scores": {s: round(float(v), 4) for s, v in q.items()}, "long": lon, "news_weight": nw, "news_days": nd}
        if lon:   # [V33.1067] AI 순위 + 매매법 결합 — 실패하면 pb 칸이 없고 서버는 지금 방식 그대로
            try:
                import pb_hybrid
                def day_q(d):
                    xx, ss = (x, sc) if d == last else score_day(d); return xx, pd.Series(c1_score.c1_scores(xx, ss, rec1)[g]).reindex(xx.sym.values)
                pb = pb_hybrid.replay(g, [d for d in days if d in good], day_q, omq_core.ohlcv({k: v.loc[:last] for k, v in P_all.items()}), NB, lambda xx: mkt_risk(xx, rec["exposure"]["norm_vol"][g])["b"] if g in rec["exposure"]["norm_vol"] else None)
                for s, z in pb["pick"].items(): j = q.index.get_loc(s); z.update(q=round(float(q[s]), 4), p=round(float(pwin[j]), 3), e5=round(float(e5[j]) * 100, 3))
                for s in pb["pick"]: out[g]["vol"][s] = round(float(vs[s]), 5) if vs[s] == vs[s] else out[g]["vol"].get(s, 0)
                out[g]["pb"] = pb; print("  [결합]", g, "켬" if pb["on"] else "끔", "지난 %d일 %+.1f%%p" % (pb["days"], pb["edge"]), "· 이어 굴린 날", pb["replayed"], "· 신호", list(pb["pick"])[:6], "%.0fs" % pb.pop("sec"), flush=True)
            except Exception as e: print("  [결합] %s → 지금 방식" % g, repr(e)[:200], flush=True)
    tot = {g: sum(b["w"] for b in out[g]["buy"]) for g in out}
    json.dump({"model": "composite-v1", "scoredAt": int(time.time() * 1000), "targetExposure": tot, "markets": out, "shadow": {"c1": shadow}}, open(os.path.join(HERE, "composite_latest.json"), "w"), ensure_ascii=False)
    print("  [장기 추가 · V1 과 겹침]", {g: (v["day"], len(set(v["c1"][:v["k"]]) & set(v["v1"][:v["k"]])), v["k"]) for g, v in shadow.items()}, flush=True)
    print("채점 %.0fs (build %.0fs)" % (time.time() - T0, t_build), {g: (out[g]["day"], out[g]["exposure"], [b["s"] for b in out[g]["buy"][:3]]) for g in out})
if __name__ == "__main__":
    main()
