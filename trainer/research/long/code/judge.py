"""통계와 판정표. 기준은 PLAN 4절에 고정 — 결과를 본 뒤 바꾸지 말 것."""
import json, numpy as np, pandas as pd
MK = ("us", "kr", "jp", "cn"); LAGS = (5, 10, 21)
def nw(d, L):
    d = np.asarray(d, float); m = d.mean(); x = d - m; n = len(x); s = (x * x).mean() + sum(2 * (1 - l / (L + 1)) * (x[l:] * x[:-l]).sum() / n for l in range(1, L + 1)); return float(m / np.sqrt(s / n)) if s > 0 else 0.0
def tmin(d): return min(nw(d, l) for l in LAGS)        # 세 시차 중 가장 작은 t(양수면 가장 약한 근거, 음수면 가장 나쁜 쪽)
def ann(d): return float(np.mean(d) * 25200)
def mdd(r): e = (1 + pd.Series(r)).cumprod(); return float((e / np.maximum(e.cummax(), 1) - 1).min() * 100)
def cagr(r): return float((np.prod(1 + np.asarray(r)) ** (252 / len(r)) - 1) * 100)
def pool(B, a, b): return pd.DataFrame({g: B[g][a] - B[g][b] for g in MK}).fillna(0).mean(axis=1)
def stats(B):
    o = {"market": {}, "pooled": {}}; H = "2024-01-01"
    for g in MK:
        x = B[g]; d = x.c1 - x.v1; o["market"][g] = dict(c1_v1=ann(d), t=tmin(d), c1_v1_2023=ann(d[d.index < H]), c1_v1_2426=ann(d[d.index >= H]), c1_index=ann(x.c1 - x["index"]), t_index=tmin(x.c1 - x["index"]), v1_index=ann(x.v1 - x["index"]), c1_ew=ann(x.c1 - x.ew), t_ew=tmin(x.c1 - x.ew), cagr={k: cagr(x[k]) for k in x}, sharpe={k: float(x[k].mean() / x[k].std() * 252 ** .5) for k in x}, mdd={k: mdd(x[k]) for k in x}, mdd_worse=mdd(x.v1) - mdd(x.c1))
    for n, a, b in (("c1_v1", "c1", "v1"), ("c1_index", "c1", "index"), ("c1_ew", "c1", "ew"), ("v1_index", "v1", "index")):
        d = pool(B, a, b); o["pooled"][n] = dict(ann=ann(d), t=tmin(d), t_lags={l: nw(d, l) for l in LAGS}, ann_2023=ann(d[d.index < H]), ann_2426=ann(d[d.index >= H]), t_2426=tmin(d[d.index >= H]), by_year={int(y): ann(v) for y, v in d.groupby(d.index.year)})
    m = {k: pd.DataFrame({g: B[g][k] for g in MK}).fillna(0).mean(axis=1) for k in ("v1", "c1")}; o["pooled"]["mdd"] = {k: mdd(v) for k, v in m.items()}; o["pooled"]["mdd_worse"] = mdd(m["v1"]) - mdd(m["c1"]); return o
def dev_gate(K):
    """개발 자료(K) 재현 관문 — 넘지 못하면 Z 를 열지 않는다"""
    p = K["pooled"]["c1_v1"]; M = K["market"]
    return [("E 개발 재현: K 합산 t ≥ 2, 2024-26 초과 > 0", "t %.2f · 24-26 %+.1f%%" % (p["t"], p["ann_2426"]), p["t"] >= 2 and p["ann_2426"] > 0),
            ("F 실거래 종목 K: 합산 초과 ≥ +3%/년 (예전 +6% 안팎의 절반)", "%+.1f%%/년" % p["ann"], p["ann"] >= 3),
            ("D-K 최대 낙폭: K 시장마다 V1 보다 3%p 넘게 나쁘지 않음", " ".join("%s %+.1f" % (g, M[g]["mdd_worse"]) for g in MK), max(M[g]["mdd_worse"] for g in MK) <= 3)]
def z_gate(Z, cover):
    p = Z["pooled"]["c1_v1"]; M = Z["market"]; pos = sum(M[g]["c1_v1"] > 0 for g in MK); low = min(M[g]["t"] for g in MK); wm = max(M[g]["mdd_worse"] for g in MK); ix = Z["pooled"]["c1_index"]["ann"]
    return [("A 봉인 합산 V1 대비 초과 > 0 이고 t ≥ 2 (NW 5·10·21 중 가장 작은 값)", "%+.1f%%/년 t %.2f" % (p["ann"], p["t"]), p["ann"] > 0 and p["t"] >= 2),
            ("B 최근 2024-26 초과 > 0, 앞 2020-23 도 > 0", "24-26 %+.1f · 20-23 %+.1f" % (p["ann_2426"], p["ann_2023"]), p["ann_2426"] > 0 and p["ann_2023"] > 0),
            ("C 네 시장 중 3곳 이상 플러스, 어느 시장도 t ≤ -1.5 아님", "%d/4 · 최저 t %.2f" % (pos, low), pos >= 3 and low > -1.5),
            ("D-Z 최대 낙폭: 시장마다·합산 모두 V1 보다 3%p 넘게 나쁘지 않음", "최악 시장 %+.1f · 합산 %+.1f" % (wm, Z["pooled"]["mdd_worse"]), wm <= 3 and Z["pooled"]["mdd_worse"] <= 3),
            ("G 봉인 합산이 배당 포함 지수보다 높음(초과 > 0)", "%+.1f%%/년" % ix, ix > 0),
            ("H 시험 온전함: 시장마다 채점된 종목 ≥ 뽑은 수의 80%", " ".join("%s %d/%d" % (g, *cover[g]) for g in MK), all(cover[g][0] >= .8 * cover[g][1] for g in MK))]
def table(rows): return "\n".join("%s | %s | %s" % ("통과" if ok else "미달", n, v) for n, v, ok in rows)
