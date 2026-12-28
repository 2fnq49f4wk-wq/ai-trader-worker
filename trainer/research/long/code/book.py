"""가격 오류 처리 · 5등분 책(하루씩 어긋난 5권의 합) · 비용·수량 단위 · 위험층. 시점: t 종가 점수 → t+1 종가 매매 → t+2 수익부터."""
from base import *
def jp_limit(p):
    """도쿄 표준 가격제한폭(엔) — 기준가별"""
    B = np.array([100, 200, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 10000, 15000, 20000, 30000, 50000, 70000, 100000, 150000, 200000, 300000, 500000, 700000, 1000000])
    L = np.array([30, 50, 80, 100, 150, 300, 400, 500, 700, 1000, 1500, 3000, 4000, 5000, 7000, 10000, 15000, 30000, 40000, 50000, 70000, 100000, 150000, 300000], float); return L[np.searchsorted(B, p, side="right")]
def price_errors(P, g):
    """가격제한폭을 넘는 하루 변화(True). 상장 뒤 첫 5거래일은 제한폭이 없으므로 보지 않는다. 미국은 2배 이상/절반 이하이면서 정수 분할비에 3% 안으로 붙고 시가부터 그런 변화"""
    a = P["a"].ffill(); r = (a / a.shift(1) - 1); q = 1 + r; c0 = P["c"].ffill().shift(1); d = np.asarray(a.index); tol = {"kr": .01, "cn": .02, "jp": .01, "us": 0}[g]
    if g == "kr": lim = pd.DataFrame(np.where((d >= np.datetime64("2015-06-15"))[:, None], .30, .15) * np.ones(a.shape), a.index, a.columns)
    elif g == "cn":
        w = np.array([s.startswith("688") for s in a.columns]); ch = np.array([s[:3] in ("300", "301") for s in a.columns]); lim = pd.DataFrame(np.where(w[None], .20, np.where(ch[None] & (d >= np.datetime64("2020-08-24"))[:, None], .20, .10)), a.index, a.columns)
    elif g == "jp": lim = pd.DataFrame(np.maximum(jp_limit(c0.fillna(1e9).values) / c0.values, .30), a.index, a.columns)   # 야후 값은 뒷날 분할이 소급돼 기준가(엔)가 실제보다 작다 → 500엔 이상 구간의 최대 비율 30% 를 바닥으로
    if g != "us": E = r.abs() > lim + tol
    else:
        op = P["o"] / c0; k = q.where(q >= 1, 1 / q); ko = op.where(op >= 1, 1 / op); n = k.round(); E = (k >= 1.9) & ((k / n - 1).abs() <= .03) & ((ko / n - 1).abs() <= .10) & ((q >= 1) == (op >= 1))
    age = P["a"].notna().cumsum(); return (E & (age > 5)).fillna(False)
def prices(syms, g, raw):
    P = wide(syms, g, raw, "2018-06-01"); E = price_errors(P, g); r = P["a"].ffill().pct_change(fill_method=None).fillna(0).where(~E, 0.0)
    ban = E.astype(float).rolling(253, min_periods=1).max() > 0          # 오류 난 날 + 이후 252거래일은 후보에서 제외
    return dict(R=r, C=P["c"].ffill(), live=P["a"].notna(), ban=ban, E=E)
def bench(g):
    s = wide([ETF[g]], g, RAW, "2018-06-01")["a"].iloc[:, 0].ffill(); r = s.pct_change(fill_method=None).fillna(0)
    if g == "jp": r = r.where(~(r < -.85), (1 + r) * 10 - 1).where(~(r > 5), (1 + r) / 10 - 1)      # 1306.T 가 이틀간 1/10 값을 준 오류
    return r
def bear_days(g):
    ix = wide([tu.INDEX[g]], g, RAW, "2018-06-01")["a"].iloc[:, 0].ffill(); return ix / ix.rolling(200, min_periods=100).mean() - 1 <= 0
def book5(S, px, g, start="2020-01-01", end=END, cost=1.0, eq0=None, slices=5):
    """S: 날짜×종목 점수(클수록 좋음, NaN=후보 아님). 책 5권이 하루씩 어긋나 5거래일마다 교체. 반환: 일수익·회전·현금 비중.
    유지 띠 = 순위 2K 안 · 상위 K 동일가중 · 이름 15% 상한 · 노출 미/한 지수 200일선 아래 .6 · 낙폭 브레이크(-15% → 절반, -7.5% 회복 시 해제) 미/한/중 · 일본 없음(c1_recipe 와 같음).
    계좌는 하나: 5권 목표 금액을 더한 뒤 매매 단위(일·중 100주)로 내림. 남은 돈은 현금(이자 0)."""
    cal = px["R"].index; syms = list(px["R"].columns); S = S.reindex(index=cal, columns=syms); S = S.where(px["live"] & ~px["ban"]); q = S.rank(axis=1, pct=True).values; s = S.values; N = np.isfinite(s).sum(1)
    R = px["R"].values; C = px["C"].values; k = K[g]; cap = RC["name_cap"]; bear = bear_days(g).reindex(cal).fillna(False).values if g in ("us", "kr") else np.zeros(len(cal), bool); brk = g in ("us", "kr", "cn")
    d0 = int(np.searchsorted(cal.values, np.datetime64(start))); d1 = int(np.searchsorted(cal.values, np.datetime64(end), side="right")); n = len(syms); V = np.zeros((slices, n)); A = np.zeros(n); cash = float(eq0 or CASH[g]); peak = cash; on = False; held = [np.zeros(0, int)] * slices; ret = []; turn = []; inv = []; pick = {}
    for t in range(d0, d1):
        e0 = cash + A.sum(); f = 1 + R[t]; A = A * f; V = V * f; tr = 0.0; i = (t - d0) % slices if slices > 1 else (0 if (t - d0) % 5 == 0 else -1)
        if i >= 0 and t >= 1 and N[t - 1] >= 2 * k:             # 어제(t-1) 종가 점수로 오늘 종가에 매매
            y = t - 1; eq = cash + A.sum(); keep = [j for j in held[i] if np.isfinite(q[y, j]) and q[y, j] >= 1 - 2 * k / N[y]]; keep = sorted(keep, key=lambda j: -q[y, j])[:k]; o = np.argsort(-np.nan_to_num(s[y], nan=-9), kind="stable"); new = [j for j in o[:3 * k] if np.isfinite(s[y, j]) and j not in keep][:k - len(keep)]; h = np.array(keep + new, int)
            x = (.6 if bear[y] else 1.0) * (.5 if on else 1.0); old = np.union1d(held[i], h).astype(int); w = np.zeros(n); w[h] = min(1 / k, cap) * x * eq / slices; V[i] = w; held[i] = h; pick[cal[y]] = h
            lot = LOT[g] * C[t, old]; tg = np.floor(V[:, old].sum(0) / lot + 1e-9) * lot; tg = np.where(np.isfinite(tg), tg, A[old]); d = tg - A[old]
            buy = d[d > 0].sum(); have = cash + (-d[d < 0]).sum() * (1 - COST[g] * cost)
            if buy * (1 + COST[g] * cost) > have and buy > 0: z = max(0.0, have / (buy * (1 + COST[g] * cost))); d = np.where(d > 0, np.floor(d * z / lot) * lot, d); d = np.where(np.isfinite(d), d, 0)
            tr = np.abs(d).sum(); A[old] = A[old] + d; cash += -d.sum() - tr * COST[g] * cost
        e1 = cash + A.sum(); peak = max(peak, e1); dd = e1 / peak - 1
        if brk: on = dd <= -.15 or (on and dd < -.075)
        ret.append(e1 / e0 - 1); turn.append(tr / e0); inv.append(A.sum() / e1)
    ix = cal[d0:d1]; return pd.DataFrame({"r": ret, "turn": turn, "inv": inv}, index=ix), pick
def score_wide(sc, g, col): x = sc[sc.grp == g]; return x.pivot(index="date", columns="sym", values=col)
def run(sc, raw, cost=1.0):
    """점수표 → {시장: 일수익 표(V1, C1, 지수, 동일가중)} · 진단"""
    out = {}; info = {}
    for g in MK:
        syms = sorted(sc[sc.grp == g].sym.unique()); px = prices(syms, g, raw); b = {}; tn = {}; pk = {}
        for m in ("v1", "c1"): o, pk[m] = book5(score_wide(sc, g, m), px, g, cost=cost); b[m] = o.r; tn[m] = round(float(o.turn.mean() * 252), 1); tn[m + "_inv"] = round(float(o.inv.mean()), 3)
        ix = b["v1"].index; L = px["live"] & ~px["ban"]; b["ew"] = px["R"].where(L.shift(1, fill_value=False)).mean(axis=1).reindex(ix).fillna(0); b["index"] = bench(g).reindex(ix).fillna(0); out[g] = pd.DataFrame(b)
        e = px["E"].loc["2020-01-01":]; info[g] = dict(n=len(syms), turnover=tn, price_errors=int(e.values.sum()), error_list=[(s, str(d.date())) for s in e.columns for d in e.index[e[s]]][:80])
    return out, info
