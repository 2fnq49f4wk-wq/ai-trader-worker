"""V1 + 장기 머리 순위 — [V33.1065] 사용자 지시로 실전 순위(사전 기준은 미달이었다). 학습·다운로드 없음.
score_composite.py 에서: rec1 = c1_score.load_recipe(폴더);  시장 루프 안 sc 계산 뒤  c1 = c1_score.c1_scores(x, sc, rec1)[g]"""
import gzip, json, os
import numpy as np, pandas as pd, lightgbm as lgb
_B = {}

def load_recipe(d=None):
    d = d or os.path.join(os.path.dirname(os.path.abspath(__file__)), "c1")
    r = json.load(open(os.path.join(d, "c1_recipe.json"))); r["_dir"] = d; return r

def _boosters(r):
    d = r.get("_dir") or os.path.dirname(os.path.abspath(__file__))
    if d not in _B:
        _B[d] = []
        for fn in r["heads"].values():
            with gzip.open(os.path.join(d, fn), "rt") as f: _B[d].append(lgb.Booster(model_str=f.read()))
    return _B[d]

def c1_scores(x, v1_score, recipe):
    """x: 하루치 피처 표(sym·grp 열 · 한 시장 또는 여러 시장). v1_score: x 행 순서의 V1 원점수(배열) 또는 sym 색인 Series.
    반환 {시장: {종목: q(0~1, 클수록 좋음)}}. 없는 피처는 NaN 으로 채우되, 종목 피처(rk_/raw_)가 하나라도 없으면 오류."""
    F = recipe["features"]; miss = [c for c in F if c not in x.columns]
    bad = [c for c in miss if c.startswith(("rk_", "raw_"))]
    if bad: raise ValueError("C1 종목 피처 없음: %s" % bad[:5])
    if isinstance(v1_score, pd.Series): v1 = v1_score.reindex(x["sym"].values).values.astype(float)
    else: v1 = np.asarray(v1_score, float)
    if len(v1) != len(x): raise ValueError("V1 점수 길이가 x 와 다름")
    X = x.reindex(columns=F); g = x["grp"].values
    for c in miss:
        if c.startswith("g_"): X[c] = (g == c[2:]).astype(np.float32)
    X = X.values.astype(np.float32); t = pd.DataFrame({"g": g, "s": x["sym"].values, "v": v1}); gb = t.groupby("g")
    lg = sum(pd.Series(b.predict(X, num_threads=2)).groupby(g).rank(pct=True) for b in _boosters(recipe))
    c = recipe["combine"]; t["c"] = c["w_v1"] * gb["v"].rank(pct=True) + c["w_long"] * lg.groupby(g).rank(pct=True)
    t["q"] = t.groupby("g")["c"].rank(pct=True); t = t[t["q"].notna()]
    return {k: {s: round(float(q), 4) for s, q in zip(z["s"], z["q"])} for k, z in t.groupby("g")}
