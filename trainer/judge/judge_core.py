"""판정 모델 공용: 일봉 → 단면 잔차 · 증거(특징) 계산 · 신경망 추론. numpy/pandas 만 쓴다."""
import json, gzip, os, numpy as np, pandas as pd
EDGE = [0, .35, .7, 1.1, 1.6, 2.3, 99]                 # IR 양수 구간 경계
CLS = ["neg", "zero"] + ["p%d" % i for i in range(6)]
MIDS = np.array([-1.0, 0, .2, .52, .9, 1.33, 1.92, 2.75])
def load_raw(fp):
    d = json.load(open(fp)); tz = d.get("tz") or "UTC"
    ix = pd.to_datetime(np.array(d["t"], dtype="int64"), unit="s", utc=True).tz_convert(tz).tz_localize(None).normalize()
    f = pd.DataFrame({"a": d.get("a") or d["c"], "c": d["c"], "v": d["v"]}, index=ix).astype(float)
    return f[~f.index.duplicated(keep="last")].dropna(subset=["c"])
def panel(raw, syms, cal=None, start=None):
    B = {}
    for s in syms:
        fp = os.path.join(raw, s.replace("^", "_").replace("=", "-") + ".json")
        if os.path.exists(fp): B[s] = load_raw(fp)
    C = {k: pd.DataFrame({s: b[k] for s, b in B.items()}).sort_index() for k in "acv"}
    ix = C["c"].index[C["c"].notna().mean(axis=1) > .5] if cal is None else cal
    if start is not None: ix = ix[ix >= pd.Timestamp(start)]
    return {k: v.reindex(ix) for k, v in C.items()}
def _z(x):
    m = np.isfinite(x); y = np.zeros_like(x)
    if m.sum() < 10: return y
    r = np.argsort(np.argsort(x[m])) / (m.sum() - 1) - .5; y[m] = r / r.std(); return y
def build(P, npc=8):
    """R = 일수익(NaN = 거래 불가), D = 단면 평균을 뺀 수익, E = 스타일 5 + PCA npc 를 뺀 잔차, X = 전날까지의 스타일 노출"""
    A = P["a"].ffill(limit=3); R = A.pct_change(fill_method=None).clip(-.5, 1.0); T, N = R.shape
    ew = R.mean(axis=1); dv = np.log((P["c"] * P["v"]).rolling(60, min_periods=20).mean().clip(lower=1))
    beta = R.rolling(120, min_periods=60).cov(ew).div(ew.rolling(120, min_periods=60).var(), axis=0)
    st = [beta, dv, R.rolling(60, min_periods=30).std(), A.shift(21) / A.shift(252) - 1, A / A.shift(20) - 1]
    st = np.stack([s.shift(1).values for s in st], 2); Rv = R.values; X = np.zeros((T, N, 5 + npc)); pc = np.zeros((N, npc))
    D = np.full((T, N), np.nan); E = np.full((T, N), np.nan)
    for t in range(1, T):
        for j in range(5): X[t, :, j] = _z(st[t, :, j])
        if t >= 80 and (t % 21 == 0 or t == 80):
            H = Rv[max(0, t - 250):t]; H = np.nan_to_num(H - np.nanmean(H, axis=1, keepdims=True)); sd = H.std(0); H = np.where(sd > 0, H / np.where(sd > 0, sd, 1), 0)
            u, s, vt = np.linalg.svd(H, full_matrices=False); pc = (vt[:npc] * np.sqrt(N)).T
        X[t, :, 5:] = pc; ok = np.isfinite(Rv[t]) & np.isfinite(st[t, :, 2]) & np.isfinite(st[t, :, 0])   # 60일 넘게 거래된 종목만(갓 상장한 종목은 살 수 없었다)
        if ok.sum() < 30: continue
        y = Rv[t, ok]; D[t, ok] = y - y.mean()
        F = np.column_stack([np.ones(ok.sum()), X[t, ok]]); y2 = np.clip(D[t, ok], *(np.array([-6, 6]) * (np.std(y) + 1e-9)))
        b = np.linalg.lstsq(F, y2, rcond=1e-6)[0]; e = D[t, ok] - F @ b; E[t, ok] = e - e.mean()
    return dict(dates=R.index, syms=list(R.columns), R=Rv, D=D, E=E, X=X)
def regimes(m):
    """지수 일수익 → (T,2): 추세 0 상승·1 하락·2 횡보, 변동성 0 높음·1 낮음. 모두 전날까지 자료"""
    m = pd.Series(np.asarray(m, float)); z = (m.rolling(60, min_periods=40).mean() / (m.rolling(60, min_periods=40).std() + 1e-9) * np.sqrt(60)).shift(1).fillna(0).values
    v = m.rolling(20, min_periods=15).std(); hi = (v > v.rolling(252, min_periods=60).median()).shift(1).fillna(False).values.astype(bool)
    return np.column_stack([np.where(z > .5, 0, np.where(z < -.5, 1, 2)), np.where(hi, 0, 1)])
RG = [("상승장", 0, 0), ("하락장", 0, 1), ("횡보장", 0, 2), ("변동성 높음", 1, 0), ("변동성 낮음", 1, 1)]
FEATS = ["logn", "tz1", "tw1", "tz2", "tw2", "lv1", "lv2", "nw2", "tic", "hasic", "win2", "nhit", "nt", "top", "h1", "h2", "min3", "logE", "at", "tilt", "neff", "rup", "rdn", "rfl", "rhi", "rlo", "fup", "fdn", "fhi", "Q", "l20", "l60"]
def evalue(c, V):
    """정규 혼합(반정규) e-value 의 로그: 매일 봐도 성립하는 순차 검정"""
    lam = np.array([.03, .06, .1, .16]); x = lam * c[..., None] - lam ** 2 / 2 * V[..., None]; m = x.max(-1); return m + np.log(np.exp(x - m[..., None]).mean(-1))
class Acc:
    """계좌 B 개를 날짜 순으로 쌓는 증거 누적기. day(): 하루치, feats(): 지금까지의 특징"""
    def __init__(s, B, N): s.B, s.N = B, N; s.z1, s.z2, s.e1, s.e2, s.s1, s.s2, s.r, s.m = ([] for _ in range(8)); s.cn = np.zeros((B, N)); s.cv = np.zeros((B, N)); s.ic = np.zeros(B); s.nic = np.zeros(B); s.tl = np.zeros((B, 5)); s.nf = np.zeros(B); s.rg = []; s.g = []
    def day(s, W, D, E, r, m, X=None, rg=(2, 1)):
        """W (B,N) 전날 종가 비중(합=투자비중) · D/E 단면 초과/잔차(NaN→0) · r 계좌 순수익 · m 지수 수익"""
        ok = np.isfinite(D); n = ok.sum(); d = np.where(ok, D, 0); e = np.where(ok, E, 0); g = W.sum(1); g = np.where(g > 1e-9, g, 1); w = W / g[:, None]
        hhi = (w * w).sum(1); c = np.sqrt(np.maximum(hhi - 1 / n, 1e-6) * n / (n - 1)); sd, se = d[ok].std(), e[ok].std()
        a, b = w @ d, w @ e; act = W.sum(1) > 1e-9; a, b = a * act, b * act
        s.z1.append(a / (sd * c)); s.z2.append(b / (se * c)); s.e1.append(a); s.e2.append(b); s.s1.append(sd * c); s.s2.append(se * c); s.rg.append(rg); s.g.append(W.sum(1)); s.r.append(r); s.m.append(np.broadcast_to(m, r.shape))
        s.cn += W * (e / se); s.cv += W * W; s.nf += 1 / hhi
        if X is not None: s.tl += w @ X[:, :5]
    def addic(s, ic, n, has=1.0): s.ic += np.where(has, ic * np.sqrt(n - 1), 0); s.nic += has
    def feats(s, n=None, cols=None):
        n = n or len(s.z1); st = lambda q: np.asarray(q[:n]); z1, z2, e1, e2, s1, s2, r, m = map(st, (s.z1, s.z2, s.e1, s.e2, s.s1, s.s2, s.r, s.m)); q = np.sqrt(n); o = {}
        g = st(s.g); g = g * np.sqrt(n / np.maximum((g * g).sum(0), 1e-12)); z1 = z1 * g; z2 = z2 * g   # 돈 가중: 많이 투자한 날이 더 크게 센다(투자비중이 일정하면 종전과 같다)
        o["logn"] = np.full(s.B, np.log(n)); o["tz1"] = z1.sum(0) / q; o["tz2"] = z2.sum(0) / q
        o["tw1"] = (e1 / s1 ** 2).sum(0) / np.sqrt((1 / s1 ** 2).sum(0)); o["tw2"] = (e2 / s2 ** 2).sum(0) / np.sqrt((1 / s2 ** 2).sum(0))
        v2 = (z2 ** 2).mean(0) + 1e-6; o["lv1"] = np.log((z1 ** 2).mean(0) + 1e-6); o["lv2"] = np.log(v2)
        c = z2 - z2.mean(0); g0 = (c * c).mean(0)
        for l in range(1, 5): g0 = g0 + 2 * (1 - l / 5) * (c[l:] * c[:-l]).sum(0) / n
        o["nw2"] = z2.mean(0) / np.sqrt(np.maximum(g0, .3 * v2) / n)
        o["tic"] = np.where(s.nic > 0, s.ic / np.sqrt(np.maximum(s.nic, 1)), 0); o["hasic"] = (s.nic > 0) * 1.0
        o["win2"] = ((z2 > 0).mean(0) - .5) * 2 * q; h = s.cv > 0; k = np.maximum(h.sum(1), 1); y = np.where(h, s.cn / np.sqrt(np.where(h, s.cv, 1)), 0)
        o["nhit"] = ((y > 0).sum(1) / k - .5) * 2 * np.sqrt(k); o["nt"] = y.sum(1) / np.sqrt(k); a = np.abs(s.cn); o["top"] = a.max(1) / (a.sum(1) + 1e-9) * np.sqrt(k)
        a, b = n // 2, n // 3; o["h1"] = z2[:a].sum(0) / np.sqrt(a); o["h2"] = z2[a:].sum(0) / np.sqrt(n - a)
        o["min3"] = np.min([z2[i * b:(i + 1) * b].sum(0) / np.sqrt(b) for i in range(3)], 0)
        o["logE"] = evalue(z2.sum(0), n * np.maximum(v2, 1)); o["at"] = alpha_t(r, m); o["tilt"] = np.sqrt(((s.tl / n) ** 2).mean(1)); o["neff"] = np.log(s.nf / n)
        rg = st(s.rg); mu = z2.mean(0); Q = 0
        for k, (_, c, v) in zip(("rup", "rdn", "rfl", "rhi", "rlo"), RG):
            h = rg[:, c] == v; nh = h.sum(); o[k] = z2[h].sum(0) / np.sqrt(nh) if nh >= 5 else np.zeros(s.B)
            if c == 0 and nh >= 5: Q = Q + nh * (z2[h].mean(0) - mu) ** 2
            if k in ("rup", "rdn", "rhi"): o["f" + k[1:]] = np.full(s.B, nh / n)
        o["Q"] = np.sqrt(Q + np.zeros(s.B)); o["l20"] = z2[-20:].sum(0) / np.sqrt(min(n, 20)); o["l60"] = z2[-60:].sum(0) / np.sqrt(min(n, 60))
        return np.column_stack([o[f] for f in FEATS])
    def sig_ann(s): return np.sqrt((np.asarray(s.s1) ** 2).mean(0) * 252)
def alpha_t(r, m):
    n = len(r); mc = m - m.mean(0); sx = (mc ** 2).sum(0) + 1e-12; b = (mc * (r - r.mean(0))).sum(0) / sx; a = r.mean(0) - b * m.mean(0); u = r - a - b * m
    return a / np.sqrt((u ** 2).sum(0) / max(1, n - 2) * (1 / n + m.mean(0) ** 2 / sx) + 1e-16)
def ncdf(x):
    from math import erf
    return .5 * (1 + erf(float(x) / 2 ** .5))
def clean(F): return np.clip(np.nan_to_num(F), -12, 12)
def softmax(x): x = x - x.max(1, keepdims=True); e = np.exp(x); return e / e.sum(1, keepdims=True)
def nn_like(M, F):
    """앙상블 평균 → 학습 비율로 나눈 우도(구간별). 사전은 밖에서 곱한다."""
    x = (clean(F) - np.array(M["mu"])) / np.array(M["sd"]); p = 0
    for net in M["nets"]:
        h = x
        for i, (W, b) in enumerate(net):
            h = h @ np.asarray(W) + np.asarray(b)
            if i < len(net) - 1: h = np.tanh(h)
        p = p + softmax(h * M.get("temp", 1.0))
    return (p / len(M["nets"]) + 1e-7) / np.array(M["train_prior"])
def post(L, pi, M):
    """L 구간별 우도, pi = 실력 사전확률 → 사후(구간별)"""
    pr = np.array(M["prior_shape"]); pr = np.concatenate([pr[:2] / pr[:2].sum() * (1 - pi), pr[2:] / pr[2:].sum() * pi]); q = L * pr; return q / q.sum(1, keepdims=True)
