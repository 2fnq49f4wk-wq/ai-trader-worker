"""[V33.976] OMNI-Q 대용 채점용 최소판 — 동물원 일봉 팩터(qlib158·academic·alpha101) → 날짜 내 순위. 학습 코드는 학습 컨테이너에만 둔다."""
import numpy as np
import factor_screen as fs
fs.ZOOS = ("qlib158", "academic", "alpha101")
def ohlcv(P):
    k = (P["a"] / P["c"]).ffill(limit=3)
    D = {"open": P["o"] * k, "high": P["h"] * k, "low": P["l"] * k, "close": P["a"].ffill(limit=3), "volume": P["v"]}
    D["returns"] = D["close"].pct_change(fill_method=None); D["vwap"] = (D["high"] + D["low"] + D["close"]) / 3; D["amount"] = D["vwap"] * D["volume"]
    return D
def zoo(D, names=None):
    out, nm = [], []
    for fid, fn, need in fs.load_factors(lambda *a: None):
        if names is not None and fid not in names: continue
        try: F = fn({k: D[k] for k in D})
        except Exception: continue
        if F is None or getattr(F, "shape", (0, 0))[1] < 5: continue
        F = F.replace([np.inf, -np.inf], np.nan).reindex_like(D["close"])
        out.append(F.rank(axis=1, pct=True).values.astype(np.float32)); nm.append(fid)
    return np.stack(out, axis=2), nm
