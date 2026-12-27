"""실력/운 일일 판정기 — 외부 과금 0 · numpy/pandas 만. 사용법은 README.md
python3 judge.py --raw <일봉 폴더> --universe universe.json --perf perf.json --trades trades.json --asia ai_jp.json ai_cn.json [--composite composite_latest.json] [--state judge_state.json] --out out.json"""
import os; os.environ.setdefault("OMP_NUM_THREADS", "1")
import sys, json, gzip, argparse, time, datetime, numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import judge_core as J
RC = json.load(open(HERE + "/recipe.json")); M = json.loads(gzip.open(HERE + "/judge_model.json.gz", "rt").read())
TZ = {"us": "America/New_York", "kr": "Asia/Seoul", "jp": "Asia/Tokyo", "cn": "Asia/Shanghai"}; IXS = {"us": "^GSPC", "kr": "^KS11", "jp": "^N225", "cn": "000001.SS"}
IXK = {k: 0 for k in IXS}; GRP = {"초과수익(가짜 AI 대비)": ["tz1", "tw1"], "요인 뺀 초과": ["tz2", "tw2", "nw2", "logE"], "순위 적중(IC)": ["tic", "hasic"], "일 승률": ["win2"], "종목별 일관성": ["nhit", "nt", "top"], "기간별 안정성": ["h1", "h2", "min3", "l20", "l60"], "국면별 비교": ["rup", "rdn", "rfl", "rhi", "rlo", "Q"], "지수 대비 α": ["at"]}
def day_of(ms, g): return pd.Timestamp(ms, unit="ms", tz="UTC").tz_convert(TZ[g]).tz_localize(None).normalize()
def ledger_weights(tr, g, dates, C, eq, back=None):
    """체결 → 날짜별 종가 보유 비중. back = 지금 보유(현재에서 거꾸로 되짚기 · 체결 이력이 잘린 아시아 계좌용)"""
    Q = pd.DataFrame(0.0, index=dates, columns=C.columns); skip = {}
    ev = sorted([(day_of(x["t"], g), x["s"], x["q"] * (1 if x["side"][0] == "B" else -1)) for x in tr], key=lambda x: x[0])
    if back is not None:
        net = {}; [net.__setitem__(s, net.get(s, 0) + q) for _, s, q in ev]
        for s in set(net) | set(back):
            q0 = back.get(s, 0) - net.get(s, 0)
            if abs(q0) > 1e-9 and s in Q: Q[s] += q0
    for d, s, q in ev:
        if s in Q: Q.loc[Q.index >= d, s] += q
        else: skip[s] = skip.get(s, 0) + 1
    e = pd.Series(eq).reindex(dates).ffill(); return (Q.clip(lower=0) * C.ffill()).div(e, axis=0).fillna(0), skip
def like(F): return J.nn_like(M, F)
def summary(L, sigma, sens=True):
    q = J.post(L, RC["prior"], M)[0]; p = float(q[2:].sum()); grid = np.linspace(-3.5, 3.5, 1401); dens = np.zeros_like(grid); ed = np.array([.1, .35, .7, 1.1, 1.6, 2.3, 3.5])
    for i in range(6): m = (grid >= ed[i]) & (grid < ed[i + 1]); dens[m] += q[2 + i] / m.sum()
    m = (grid <= -.1) & (grid > -2.5); dens[m] += q[0] / m.sum(); dens[np.argmin(abs(grid))] += q[1]; c = np.cumsum(dens) / dens.sum(); lo, md, hi = [float(grid[min(np.searchsorted(c, x), 1400)]) for x in (.05, .5, .95)]; mean = float((grid * dens).sum() / dens.sum())
    r = dict(p=round(p, 3), ir90=[round(lo, 2), round(hi, 2)], edge_pct=round(mean * sigma * 100, 1), ci90_pct=[round(lo * sigma * 100, 1) + 0.0, round(hi * sigma * 100, 1) + 0.0])
    if sens: r["p_prior"] = {str(int(a * 100)): round(float(J.post(L, a, M)[0][2:].sum()), 3) for a in (.1, .2, .3, .5)}
    return r
def verdict(n, p, hi): return "운과 구별 안 됨(기록 부족)" if n < RC["min_days"] else "실력" if p >= RC["cut"] else "실력 없음" if p <= .05 and hi < 1.0 else "운과 구별 안 됨"
def project(f, n):
    """지금 속도(표준화 초과의 하루 평균)가 이어질 때 '실력' 확정까지 남은 거래일"""
    if n < RC["min_days"] or f[J.FEATS.index("tz2")] <= .05: return None
    ix = {k: i for i, k in enumerate(J.FEATS)}; V = np.exp(f[ix["lv2"]])
    for n2 in [int(n * 1.03 ** i) + i for i in range(1, 90)]:
        if n2 > 2520: return None
        g = f.copy(); k = np.sqrt(min(n2, 503) / n)
        for c in ("tz1", "tw1", "tz2", "tw2", "nw2", "tic", "win2", "nt", "at", "nhit", "rup", "rdn", "rfl", "rhi", "rlo"): g[ix[c]] *= k
        av = f[ix["tz2"]] * k; g[ix["h1"]] = g[ix["h2"]] = av / 2 ** .5; g[ix["min3"]] = min(av / 3 ** .5, av / 3 ** .5 - .5); g[ix["logn"]] = np.log(min(n2, 503)); g[ix["logE"]] = J.evalue(np.array([av * np.sqrt(min(n2, 503))]), np.array([min(n2, 503) * max(V, 1)]))[0]
        L = like(g[None]); L = (L / L.max()) ** (max(n2, 503) / 503); 
        if J.post(L, RC["prior"], M)[0][2:].sum() >= RC["cut"]: return n2 - n
    return None
def placebo(W, D, n=10000, seed=1):
    """같은 날 같은 비중·교체로 종목만 무작위인 가짜 AI n 개의 누적 초과(종목 이름을 통째로 섞는다 → 회전·비용 동일)"""
    rng = np.random.default_rng(seed); N = D.shape[1]; live = np.where(np.isfinite(D).mean(0) > .5)[0]; Dz = np.nan_to_num(D)[:, live].astype(np.float32); used = np.where(W.sum(0) > 0)[0]; pi = np.argsort(rng.random((n, len(live)), dtype=np.float32), 1)[:, :len(used)] if len(used) <= len(live) else None
    if pi is None: return None
    out = np.zeros((len(W), n), np.float32)
    for t in range(len(W)): nz = np.where(W[t, used] > 0)[0]; out[t] = Dz[t][pi[:, nz]] @ W[t, used][nz].astype(np.float32)
    return out
def regime_table(e1, pl, rg, z1, infl):
    """국면별 AI − 가짜 AI. 다중 비교: 7칸 최댓값 분포로 보정한 p · 계층 베이즈(전체 실력 + 국면별 차이) 축소"""
    n = len(e1); C = [(nm, rg[:, c] == v) for nm, c, v in J.RG] + [("최근 20일", np.arange(n) >= n - 20), ("최근 60일", np.arange(n) >= n - 60)]; C = [(k, h) for k, h in C if h.sum() >= 5]
    S = np.stack([pl[h].sum(0) for _, h in C]); m, sd = np.median(S, 1, keepdims=True), S.std(1, keepdims=True) * np.sqrt(infl); mx = ((S - m) / S.std(1, keepdims=True)).max(0); out = []
    def shrink(hs):   # IR 단위: μ~N(0,.6²) · 국면 차이 δ~N(0,.5²)
        y = np.array([z1[h].mean() * np.sqrt(252) for h in hs]); V = np.array([252 * infl / h.sum() for h in hs]); G = np.eye(len(y)) * .25 + .36; A = G @ np.linalg.inv(G + np.diag(V)); return A @ y, np.sqrt(np.maximum(np.diag(G - A @ G), 0))
    sh = {}
    for ks in (("상승장", "하락장", "횡보장"), ("변동성 높음", "변동성 낮음"), ("최근 20일",), ("최근 60일",)):
        hs = [(k, h) for k, h in C if k in ks]
        if hs: a, b = shrink([h for _, h in hs]); sh.update({k: (x, y) for (k, _), x, y in zip(hs, a, b)})
    for i, (k, h) in enumerate(C):
        x = float(e1[h].sum()); z = float((x - m[i, 0]) / sd[i, 0]); a, b = sh[k]; sa = float(pl[h].std() * np.sqrt(252 * infl)) * 100; P = lambda q: float(np.clip(q, 0, 1))
        out.append(dict(k=k, days=int(h.sum()), excess_pct=round((x - float(m[i, 0])) * 100, 2), placebo_pct=round(float((m[i, 0] + (S[i] - m[i, 0]) * np.sqrt(infl) < x).mean() * 100), 1), p_adj=round(float((mx >= z).mean()), 3), shrunk_ann_pct=round(a * sa, 1), shrunk_se=round(b * sa, 1), p_pos=round(float(J.ncdf(a / b)), 2)))
    return out
def band(e1, pl, dates, infl, sr, npt=150):
    """날짜별 누적 초과(가짜 AI 중앙값 대비)와 가짜 AI 띠. 띠 폭은 쏠림 보정(infl) 포함. old = 지금 화면의 띠(1.645×지수 회귀 잔차×√일수)"""
    c = pl.cumsum(0); Q = np.quantile(c, [.05, .25, .5, .75, .95], axis=1).T; md = Q[:, 2:3]; Q = (Q - md) * np.sqrt(infl); y = e1.cumsum() - md[:, 0]; n = len(y); ix = np.unique(np.linspace(0, n - 1, min(n, npt)).round().astype(int)); R = lambda v: [round(float(x) * 100, 2) for x in v]
    return dict(d=[str(dates[i].date())[2:] for i in ix], ai=R(y[ix]), q05=R(Q[ix, 0]), q25=R(Q[ix, 1]), q50=[0] * len(ix), q75=R(Q[ix, 3]), q95=R(Q[ix, 4]), old95=R(1.645 * sr * np.sqrt(ix + 1.0)))
def judge(g, d, W, r, m, ic=None, chunk=252, mc=10000, curve=False):
    """W: (T,N) 전날 종가 비중 · 패널 행 idx 와 나란히 · r 계좌 일수익(None 이면 W×R) · m 지수"""
    idx = d["idx"]; gross = W.sum(1); keep = gross > .05; idx, W = idx[keep], W[keep]; n = len(idx)
    if n < 5: return dict(n=int(n), verdict="운과 구별 안 됨(기록 부족)", p=RC["prior"])
    r = np.asarray(r)[keep]; m = np.asarray(m)[keep]; parts = [(0, n)] if n <= 504 else [(int(a[0]), int(a[-1]) + 1) for a in np.array_split(np.arange(n), round(n / chunk))]; LL = 0; sg = []; Fs = []; Z1 = []
    for a, b in parts:
        A = J.Acc(1, W.shape[1])
        for i in range(a, b): A.day(W[i][None], d["D"][idx[i]], d["E"][idx[i]], r[i:i + 1], m[i], d["X"][idx[i]], d["rg"][idx[i]])
        for di, v, nn in (ic or []):
            if a <= np.searchsorted(idx, di) < b: A.addic(np.array([v]), nn)
        F = A.feats(); Fs.append(F[0]); LL = LL + np.log(like(F)); sg.append(A.sig_ann()[0]); gg = W[a:b].sum(1); Z1.append(np.concatenate(A.z1) * gg * np.sqrt((b - a) / (gg ** 2).sum()))
    L = np.exp(LL - LL.max()); gm = float(W.sum(1).mean()); s = summary(L, float(np.mean(sg)) * gm); f = Fs[0] if len(parts) == 1 else np.mean(Fs, 0)
    e1 = np.nansum(W * np.nan_to_num(d["D"][idx]), 1); e2 = np.nansum(W * np.nan_to_num(d["E"][idx]), 1); pl = placebo(W, d["D"][idx], mc); o = dict(n=int(n), **s)
    o["verdict"] = verdict(n, s["p"], s["ir90"][1]); o["excess_pct"] = round(float(e1.sum()) * 100, 2); o["excess_resid_pct"] = round(float(e2.sum()) * 100, 2); o["style_pct"] = round(float((e1 - e2).sum()) * 100, 2); o["invested"] = round(gm, 2)
    if pl is not None:
        v1 = float(np.mean([np.exp(x[J.FEATS.index("lv1")]) for x in Fs])); k0 = 40; g2 = W.sum(1) ** 2; ne = g2.sum() ** 2 / (g2 ** 2).sum(); infl = max(1.0, (v1 * ne + k0) / (ne + k0)) * RC["band_k"] ** 2; u = m - m.mean(); be = (u * (r - r.mean())).sum() / ((u ** 2).sum() + 1e-12); res = r - r.mean() - be * u; sr = np.sqrt((res ** 2).sum() / max(1, n - 2)); T0 = pl.sum(0); md = np.median(T0)
        o["placebo_pct"] = round(float((md + (T0 - md) * np.sqrt(infl) < e1.sum()).mean() * 100), 1); q = (np.quantile(T0, .95) - md) * np.sqrt(infl); o["band95"] = dict(placebo=round(q * 100, 2), old=round(1.645 * sr * np.sqrt(n) * 100, 2), narrower_pct=round(100 * (1 - q / (1.645 * sr * np.sqrt(n))), 0), infl=round(infl, 2)); z1 = np.concatenate([x for x in Z1]); o["regimes"] = regime_table(e1, pl, d["rg"][idx], z1, infl)
        if curve: o["curve"] = band(e1, pl, d["dates"][idx], infl, sr)
    T = lambda k: float(np.sum([x[J.FEATS.index(k)] for x in Fs]) / np.sqrt(len(Fs))); o["z"] = {k: round(T(k), 2) for k in ("tz1", "tz2", "tic", "win2", "nt", "at")}; o["e_value"] = round(float(np.exp(min(J.evalue(np.array([sum(x[J.FEATS.index("tz2")] * np.sqrt(b - a) for x, (a, b) in zip(Fs, parts))]), np.array([n * max(1, np.mean([np.exp(x[J.FEATS.index("lv2")]) for x in Fs]))]))[0], 20))), 2)
    if len(parts) == 1: o["days_to_confirm"] = 0 if o["verdict"] == "실력" else project(f, n)
    lo = lambda q: np.log(q[0, 2:].sum() / q[0, :2].sum()); base = lo(J.post(L, RC["prior"], M)); con = []
    val = {"초과수익(가짜 AI 대비)": "누적 %+.1f%%p, 무작위 AI 중 상위 %s%%" % (e1.sum() * 100, round(100 - o.get("placebo_pct", 50), 1)), "요인 뺀 초과": "%+.1f%%p (z %.2f)" % (e2.sum() * 100, T("tz2")), "순위 적중(IC)": "z %.2f" % T("tic"), "일 승률": "z %.2f" % T("win2"), "종목별 일관성": "z %.2f" % T("nt"), "기간별 안정성": "앞 %.1f · 뒤 %.1f" % (T("h1"), T("h2")), "지수 대비 α": "t %.2f" % T("at"), "국면별 비교": "z 상승 %.1f · 하락 %.1f · 횡보 %.1f" % (T("rup"), T("rdn"), T("rfl"))}
    for k, fs in GRP.items():
        if k.startswith("순위") and f[J.FEATS.index("hasic")] == 0: continue
        l2 = 0
        for x in Fs:
            y = x.copy(); y[[J.FEATS.index(c) for c in fs]] = [np.mean([J.evalue(np.zeros(1), np.array([float(n)]))[0]]) if c == "logE" else -.6 if c == "min3" else x[J.FEATS.index(c)] if c == "top" else 0 for c in fs]; l2 = l2 + np.log(like(y[None]))
        con.append((float(base - lo(J.post(np.exp(l2 - l2.max()), RC["prior"], M))), k))
    con.sort(key=lambda x: -abs(x[0])); o["why"] = [dict(k=k, v=val[k], push=("+" if c > 0 else "-"), w=round(abs(c), 2)) for c, k in con[:3]]
    for w in o["why"]:
        if w["k"].startswith("초과") and w["push"] == "-" and e1.sum() > 0: w["v"] += " — 초과의 대부분이 업종·스타일 쏠림 몫(%+.1f%%p)" % ((e1 - e2).sum() * 100)
    return o
def market(g, a, U, perf, trades, asia, state, comp):
    eq = {pd.Timestamp(x[0]): x[1] for x in perf["ai"].get(g, [])}
    if len(eq) < 3: return None
    nm = {"us": "us", "kr": "kr"}.get(g); back = None
    if nm: tr = [dict(t=x["ts"], s=x["symbol"], q=x["qty"], side=x["side"]) for x in trades if x["market"] == g]
    else: j = asia[g]; tr = j["hist"]; back = {p["s"]: p["q"] for p in j["pos"]}
    ban = set(RC["etf"]); ex = sorted({x["s"] for x in tr} - set(U) - ban); P = J.panel(a.raw, list(U) + ex, start=min(eq) - pd.Timedelta(days=460)); P = {k: v.loc[:max(eq)] for k, v in P.items()}
    if not len(P["c"]): return None
    d = J.build(P); dt = d["dates"]; ix = J.load_raw(os.path.join(a.raw, IXS[g].replace("^", "_") + ".json"))["c"].reindex(dt).ffill().pct_change().fillna(0).values; d["rg"] = J.regimes(ix)
    W, skip = ledger_weights(tr, g, dt, P["c"], eq, back); st = min(eq)
    if back is not None:   # 잘린 이력: 되짚을 수 있는 첫 날부터 + 저장해 둔 날짜별 보유
        st = max(st, day_of(min(x["t"] for x in tr), g))
        for dd, w in (state.get("w", {}).get(g, {}) or {}).items():
            dd = pd.Timestamp(dd)
            if dd in W.index and dd < st: W.loc[dd] = pd.Series(w).reindex(W.columns).fillna(0); st = min(st, dd)
    state.setdefault("w", {}).setdefault(g, {})[str(dt[-1].date())] = {k: round(float(v), 4) for k, v in W.iloc[-1].items() if v > 0}; state["w"][g] = dict(sorted(state["w"][g].items())[-520:])
    es = pd.Series(eq).reindex(dt).ffill(); r = es.pct_change().fillna(0).values; Wl = W.shift(1).fillna(0).values
    # 순위 적중: 저장된 점수 ↔ 그 뒤 5거래일 잔차(다음날 종가 체결 가정 → 이틀 뒤부터)
    sc = state.setdefault("scores", {}).setdefault(g, {}); ics = state.setdefault("ic", {}).setdefault(g, [])
    c = ((comp or {}).get("markets") or {}).get(g)
    if c and c.get("scores"): sc[c["day"]] = {k: round(float(v), 3) for k, v in c["scores"].items()}
    last = pd.Timestamp(ics[-1][0]) if ics else pd.Timestamp("2000-01-01")
    for ds in sorted(sc):
        i = dt.searchsorted(pd.Timestamp(ds)); j0 = dt.searchsorted(last)
        if i >= len(dt) or dt[i] != pd.Timestamp(ds) or (ics and i - j0 < 5) or i + 6 >= len(dt): continue
        y = d["E"][i + 2:i + 7]; ok = np.isfinite(y).all(0); s = pd.Series(sc[ds]).reindex(d["syms"]).values.astype(float); ok &= np.isfinite(s)
        if ok.sum() > 40: ics.append([ds, round(float((J._z(s[ok]) * J._z(y[:, ok].sum(0))).mean()), 4), int(ok.sum())]); last = pd.Timestamp(ds)
    state["scores"][g] = dict(sorted(sc.items())[-15:]); out = {}
    for kind, t0 in (("live_all", st), ("live_new", max(st, pd.Timestamp(RC["new_ai"])))):
        idx = np.where((dt > t0) if kind == "live_all" else (dt > t0))[0]; dd = dict(d, idx=idx)
        ic = [(dt.searchsorted(pd.Timestamp(x[0])), x[1], x[2]) for x in ics if pd.Timestamp(x[0]) >= t0] if kind == "live_new" and g != "jp" else None
        out[kind] = dict(since=str(t0.date()), to=str(dt[-1].date()), **judge(g, dd, Wl[idx], r[idx], ix[idx], ic, curve=(kind == "live_all")))
    out["ledger"] = dict(skipped=sum(skip.values()), etf_excluded=sorted(set(skip) & ban)[:12], fit=round(float(np.corrcoef(r[idx0], (Wl * np.nan_to_num(d["R"])).sum(1)[idx0])[0, 1]), 3)) if len(idx0 := np.where(dt > st)[0]) > 3 else {}
    return out
def main():
    p = argparse.ArgumentParser(); [p.add_argument("--" + k, default=None) for k in ("raw", "universe", "perf", "trades", "composite", "state", "out")]; p.add_argument("--asia", nargs="*", default=[]); a = p.parse_args(); t = time.time()
    rd = lambda f, z: json.load(open(f)) if f and os.path.exists(f) else z
    U = rd(a.universe, {}); nU = {"us": 200, "kr": 150, "jp": 150, "cn": 150}; asia = {j["g"]: j for j in map(lambda f: rd(f, {}), a.asia) if j.get("g")}; state = rd(a.state, {}); perf = rd(a.perf, {"ai": {}}); tr = rd(a.trades, []); comp = rd(a.composite, None); wf = rd(HERE + "/wf_static.json", {})
    out = dict(model=RC["name"], ts=int(time.time() * 1000), prior=RC["prior"], cut=RC["cut"], markets={})
    for g in nU:
        try: x = market(g, a, U[g][:nU[g]], perf, tr, asia, state, comp)
        except Exception as e: x = dict(error=repr(e)[:160]); print("  [판정 실패]", g, repr(e)[:200], file=sys.stderr)
        if x is not None: x["walkforward"] = wf.get(g); out["markets"][g] = x
    json.dump(out, open(a.out, "w"), ensure_ascii=False, separators=(",", ":"))
    if a.state: json.dump(state, open(a.state, "w"), separators=(",", ":"))
    print("판정 %.0fs" % (time.time() - t), {g: {k: (v.get(k) or {}).get("p") for k in ("live_all", "live_new")} for g, v in out["markets"].items()})
if __name__ == "__main__": main()
