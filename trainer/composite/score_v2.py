"""composite-v2 채점(학습 없음) — 당시 명단(PIT)으로 배운 성향 중립 LightGBM 9개(재학습본 3 × 씨앗 3) 순위 평균 → 5거래일 평활.
입력 = score_composite.py 와 같은 train_unified.build 표 · 출력 = 같은 시장 묶음 형식. trainer/composite/ 에 이 파일 · v2_recipe.json · models_v2/ 를 둔다.
단독: python3 score_v2.py --no-fetch            → composite_v2_latest.json(네 시장 · 그림자 기록용)
교체: python3 score_v2.py --no-fetch --merge    → composite_latest.json 에서 recipe.use 시장만 바꾼다(score_composite.py 를 먼저 돌린 뒤)
함수: score_v2.load() · score_v2.market(sub, g, R) — sub = 그 시장의 마감된 날만 남긴 행(채점일까지)"""
import gzip, json, os, sys, time
import numpy as np, pandas as pd, lightgbm as lgb
HERE = os.path.dirname(os.path.abspath(__file__))
def load():
    R = json.load(open(os.path.join(HERE, "v2_recipe.json")))
    def lb(f):
        with gzip.open(os.path.join(HERE, f), "rt") as h: return lgb.Booster(model_str=h.read())
    R["_b"] = [[lb(f) for f in fs] for fs in R["cuts"].values()]; return R
def scores(sub, g, R):
    days = np.sort(sub.date.unique()); x = sub[sub.date.isin(days[-R["smooth"]:])]
    miss = [c for c in R["cols"] if c not in x.columns]
    if miss: raise RuntimeError("V2 피처 없음 %s" % miss[:5])
    X = x[R["cols"]].values.astype(np.float32); acc = 0
    for bs in R["_b"]: acc = acc + pd.Series(sum(b.predict(X) for b in bs), index=x.index).groupby(x.date).rank(pct=True)
    s = acc.groupby(x.date).rank(pct=True).groupby(x.sym).mean(); last = x[x.date == days[-1]]
    return s.reindex(last.sym.values).rank(pct=True), last.set_index("sym"), days[-1]
def market(sub, g, R):
    q, x, last = scores(sub, g, R); C = R["cal"][g]; p = np.interp(q.values, C["q"], C["p"]); e = np.interp(q.values, C["q"], C["e5"]); ix = {s: i for i, s in enumerate(q.index)}
    k = R["K"][g]; w = min(1.0 / k, R["name_cap"]); bear = bool(float(x["ix_ma200"].iloc[0]) <= 0); expo = R["exposure"]["bear_mult"] if bear and g in R["exposure"]["groups_regime"] else 1.0
    vol = x["raw_vol20"].reindex(q.index).fillna(x["raw_vol20"].median()).values
    return {"day": str(pd.Timestamp(last).date()), "policy": R["policy_v1"][g], "exposure": expo, "bear": bear, "dd_brake": R["exposure"]["dd_brake"], "engine": "v2",
            "buy": [{"s": s, "w": round(w * expo, 4), "q": round(float(q[s]), 4), "p": round(float(p[ix[s]]), 3), "e5": round(float(e[ix[s]]) * 100, 3), "radj": round(float(e[ix[s]] / max(1e-3, vol[ix[s]])), 3)} for s in q.sort_values(ascending=False, kind="stable").index[:k]],
            "scores": {s: round(float(v), 4) for s, v in q.items()}, "news_weight": 0.0, "news_days": 0}
def main():
    import score_composite as SC
    t = time.time(); R = load(); df, _ = SC.tu.build(fetch="--no-fetch" not in sys.argv[1:]); out = {}
    for g in ("us", "kr", "jp", "cn"):
        sub = SC.closed_only(df[df.grp == g], g); n = sub.groupby("date").size(); sub = sub[sub.date <= n[n >= 0.8 * n.tail(60).median()].index.max()]; out[g] = market(sub, g, R)
    if "--merge" in sys.argv:
        fp = os.path.join(HERE, "composite_latest.json"); J = json.load(open(fp))
        for g in R["use"]:
            if out[g]["day"] >= J["markets"][g]["day"]: J["markets"][g] = out[g]
        J["model"] = "composite-v2(%s)+v1" % ",".join(R["use"]); J["targetExposure"] = {g: sum(b["w"] for b in m["buy"]) for g, m in J["markets"].items()}
    else:
        fp = os.path.join(HERE, "composite_v2_latest.json"); J = {"model": "composite-v2", "targetExposure": {g: sum(b["w"] for b in m["buy"]) for g, m in out.items()}, "markets": out}
    J["scoredAt"] = int(time.time() * 1000); json.dump(J, open(fp, "w"), ensure_ascii=False)
    print("V2 채점 %.0fs" % (time.time() - t), {g: (m["day"], m["exposure"], [b["s"] for b in m["buy"][:3]]) for g, m in out.items()})
if __name__ == "__main__": main()
