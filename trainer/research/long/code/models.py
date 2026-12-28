"""연도별 전진 재학습(K 만 학습) + 아무 종목 묶음의 점수 만들기.
python3 models.py train            → models/ (연도 자른 모델 전부, 있으면 건너뜀) + scores_K.pkl
채점용 함수 score_set(uni, raw, years) 는 score_z.py 가 부른다."""
import gc, gzip, pickle
from base import *
import lightgbm as lgb, omq_core
TH = int(os.environ["UQ_THREADS"]); MD = W + "/models"; os.makedirs(MD, exist_ok=True); GR = tu.GROUPS
BLOCKS = [(None, "2003-12-31"), ("2002-01-01", "2010-12-31"), ("2010-01-01", "2018-12-31"), ("2018-01-01", END)]
L1Y = range(2017, 2027)                    # 메타 학습용 표본 밖 예측은 2017년부터 (2020년 메타가 3년치로 배우게)
WIN = 10                                   # V1 학습 창 = 자르는 날 앞 10년(실전 처방의 '야후 10년'과 같음)
MB = {m: m.split("_")[-1] for m in RU["members"]}; EMB = dict(y5=25, yb=26, y20=26, y60=66)   # 예측기간+6일, 원래 공백 25일보다 짧으면 25일
SL = {k: RU["params"][k] for k in RU["params"]}; SL.update(learning_rate=.02, num_leaves=7, min_data_in_leaf=4000, feature_fraction=.4, lambda_l2=50.)
OP = dict(objective="regression", learning_rate=.03, num_leaves=7, min_data_in_leaf=3000, feature_fraction=.5, bagging_fraction=.7, bagging_freq=1, lambda_l2=30., seed=7, verbose=-1)
MP = dict(objective="regression", learning_rate=.03, num_leaves=7, min_data_in_leaf=3000, feature_fraction=.6, bagging_fraction=.7, bagging_freq=1, lambda_l2=50., verbose=-1)
HL = [int(h) for h in R1["heads"]]; MC = RC["cols"]
def log(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)
def save(b, n):
    with gzip.open(MD + "/%s.txt.gz" % n, "wt") as f: f.write(b.model_to_string())
def load(n):
    with gzip.open(MD + "/%s.txt.gz" % n, "rt") as f: return lgb.Booster(model_str=f.read())
def have(n): return os.path.exists(MD + "/%s.txt.gz" % n)
def fit(X, y, p, r): return lgb.train(dict(p, num_threads=TH), lgb.Dataset(X, y, free_raw_data=True), r)
def cutoff(alld, Y, emb): d = alld[alld < np.datetime64("%d-01-01" % Y)]; return d[-emb]   # 표본일 < 이 날
def long_labels(df, uni, raw):
    """장기 머리 라벨: 다음날 종가 진입, h 거래일 수익의 시장·날짜 안 백분위"""
    for h in HL: df["L%d" % h] = np.float32(np.nan)
    for g in GR:
        P = wide(uni[g] if g in uni else fd.alt_syms(), g, raw, "2000-01-01")["a"].ffill(limit=3); m = (df.grp == g).values
        i = P.index.get_indexer(df.date.values[m]); j = P.columns.get_indexer(df.sym.values[m]); ok = (i >= 0) & (j >= 0)
        for h in HL: v = (P.shift(-h - 1) / P.shift(-1) - 1).values; x = np.where(ok, v[i, j], np.nan).astype(np.float32); df.loc[m, "L%d" % h] = x
    gb = df.groupby(["grp", "date"], sort=False)
    for h in HL: df["L%d" % h] = gb["L%d" % h].rank(pct=True).astype(np.float32)
    return df
def zoo_panel(g, uni, raw, start):
    P = wide(uni[g] if g in uni else fd.alt_syms(), g, raw, start); D = omq_core.ohlcv(P); names = json.load(open(CP + "/models/omq_%s_cols.json" % g)); X, nm = omq_core.zoo(D, set(names)); miss = set(names) - set(nm)
    if miss: raise SystemExit("OMNI 대용 팩터 없음 %s" % sorted(miss)[:5])
    return X[:, :, [nm.index(n) for n in names]], D["close"], P["a"].notna().values
def smooth(p, d, s, k):
    """날짜 안 순위 → 종목별 최근 k 거래일 평균 → 다시 순위(실전 채점과 같은 식)"""
    r = pd.DataFrame({"d": d, "s": s, "p": p}); r["r"] = r.groupby("d")["p"].rank(pct=True); w = r.pivot(index="d", columns="s", values="r")
    m = w.rolling(k, min_periods=1).mean().where(w.notna()).rank(axis=1, pct=True); return m.values[m.index.get_indexer(d), m.columns.get_indexer(s)]
def l1_scores(df, years, groups):
    """연도 Y 모델로 Y 를 채점(평활용으로 직전 5거래일도 같은 모델로) → uq_h5·h20·h60"""
    out = pd.DataFrame(np.nan, index=df.index, columns=["uq_h5", "uq_h20", "uq_h60"], dtype=np.float32); alld = np.sort(df.date.unique())
    for Y in years:
        a = np.datetime64("%d-01-01" % Y); b = np.datetime64("%d-01-01" % (Y + 1)); pre = alld[alld < a][-5:]; lo = pre[0] if len(pre) else a
        x = df[(df.date >= lo) & (df.date < b) & df.grp.isin(groups)]; pr = {m: sum(load("uq_%s_s%d_%d" % (m, s, Y)).predict(x[RU["cols"][m]].values.astype(np.float32), num_threads=TH) for s in RU["seeds"]) for m in MB}
        for g in groups:
            m = (x.grp == g).values; xs = x[m]; now = (xs.date >= a).values
            for h, sp in RU["heads"][g].items():
                acc = 0
                for mb in sp["members"]: acc = acc + pd.Series(pr[mb][m]).groupby(xs.date.values).rank(pct=True).values
                out.loc[xs.index[now], "uq_" + h] = smooth(acc, xs.date.values, xs.sym.values, int(sp.get("smooth", 1)))[now].astype(np.float32)
        log("L1 채점", Y)
    return out
def omq_scores(df, uni, raw, years, groups, start, train=False):
    """OMNI 대용: 시장별 LightGBM(일봉 팩터 순위 → 5일 순위). train=True 면 K 로 연도별 학습도 한다"""
    out = pd.Series(np.nan, index=df.index, dtype=np.float32)
    for g in groups:
        t0 = time.time(); X, C, live = zoo_panel(g, uni, raw, start); cal = C.index.values; T, N, Fk = X.shape; log("OMNI 팩터", g, X.shape, "%.0fs" % (time.time() - t0))
        if train:
            y = (C.shift(-6) / C.shift(-1) - 1).where(live).rank(axis=1, pct=True).values; ok = np.isfinite(y)
            for Y in years:
                n = "omq_%s_%d" % (g, Y)
                if have(n): continue
                c = cutoff(cal, Y, 25); lo = np.datetime64("%d-01-01" % (Y - WIN)); t = np.where((cal < c) & (cal >= lo))[0][::2]; m = ok[t]; save(fit(X[t][m], y[t][m], OP, 300), n)
        m = (df.grp == g).values; i = np.searchsorted(cal, df.date.values[m]); j = C.columns.get_indexer(df.sym.values[m]); i = np.minimum(i, T - 1); v = np.full(m.sum(), np.nan); yr = df.date.dt.year.values[m]; good = (cal[i] == df.date.values[m]) & (j >= 0)
        for Y in years:
            q = good & (yr == Y)
            if q.any(): v[q] = load("omq_%s_%d" % (g, Y)).predict(X[i[q], j[q]], num_threads=TH)
        out.loc[df.index[m]] = pd.Series(v).groupby(df.date.values[m]).rank(pct=True).values.astype(np.float32); del X; gc.collect(); log("OMNI 채점", g, "%.0fs" % (time.time() - t0))
    return out.fillna(.5)
def meta_X(df):
    x = df.reindex(columns=[c for c in MC if c != "gc"]).copy(); x["gc"] = df.grp.map(RC["gc"]).values; return x[MC].values.astype(np.float32)
def v1_c1(df, years, groups):
    """→ 표(date·sym·grp·v1·c1): v1 = 메타 3씨앗 평균, c1 = 1:1(순위(V1)+순위(LONG)) — c1_score.py 와 같은 식"""
    out = []
    for Y in years:
        x = df[(df.date >= "%d-01-01" % Y) & (df.date < "%d-01-01" % (Y + 1)) & df.grp.isin(groups)]
        v = sum(load("meta_s%d_%d" % (s, Y)).predict(meta_X(x), num_threads=TH) for s in (7, 11, 23)) / 3; k = [x.grp.values, x.date.values]; L = 0; F = x.reindex(columns=R1["features"]).values.astype(np.float32)
        for h in HL: L = L + pd.Series(load("long_h%d_%d" % (h, Y)).predict(F, num_threads=TH)).groupby(k).rank(pct=True)
        r1 = pd.Series(v).groupby(k).rank(pct=True); c = R1["combine"]["w_v1"] * r1 + R1["combine"]["w_long"] * L.groupby(k).rank(pct=True)
        out.append(pd.DataFrame({"date": x.date.values, "sym": x.sym.values, "grp": x.grp.values, "v1": r1.values, "c1": c.groupby(k).rank(pct=True).values}))
    return pd.concat(out, ignore_index=True)
def train():
    u = known(); full = dict(u, alt=fd.alt_syms()); dp = W + "/data/df_K.pkl"
    if os.path.exists(dp): df = pd.read_pickle(dp)
    else:
        df = build(u, RAW, BLOCKS); df = long_labels(df, full, RAW).sort_values(["date", "grp", "sym"], kind="mergesort").reset_index(drop=True); df.to_pickle(dp)
    alld = np.sort(df.date.unique()); log("K 표", df.shape, len(alld), "일")
    s2 = np.isin(df.date.values, alld[::2]); s3 = np.isin(df.date.values, alld[::3]); dv = df.date.values
    # 표본 수 대조(실전 모델 파일의 뿌리 수 ÷ .7 과 비교할 수 있게)
    end10 = dv >= np.datetime64("2016-12-13"); log("표본 수: UQ y60", int((s2 & end10 & df.y60.notna().values).sum()), "· 장기 h60", int((s3 & df.L60.notna().values).sum()), "· h252", int((s3 & df.L252.notna().values).sum()))
    for Y in L1Y:                                              # 1층
        lo = np.datetime64("%d-01-01" % (Y - WIN))
        for m, y in MB.items():
            todo = [s for s in RU["seeds"] if not have("uq_%s_s%d_%d" % (m, s, Y))]
            if not todo: continue
            t0 = time.time(); q = s2 & (dv >= lo) & (dv < cutoff(alld, Y, EMB[y])) & df[y].notna().values; X = df.loc[q, RU["cols"][m]].values.astype(np.float32); yy = df.loc[q, y].values.astype(np.float32)
            for s in todo: save(fit(X, yy, dict(SL, seed=s, bagging_seed=s, feature_fraction_seed=s), 900), "uq_%s_s%d_%d" % (m, s, Y))
            log("UQ", m, Y, X.shape, "%.0fs" % (time.time() - t0)); del X
    for Y in YEARS:                                            # 장기 머리(C1) — 2000년부터의 K 전체
        for h in HL:
            n = "long_h%d_%d" % (h, Y)
            if have(n): continue
            t0 = time.time(); q = s3 & (dv < cutoff(alld, Y, h + 6)) & df["L%d" % h].notna().values; X = df.loc[q, R1["features"]].values.astype(np.float32); save(fit(X, df.loc[q, "L%d" % h].values, {k: v for k, v in R1["params"].items() if k != "num_threads"}, R1["rounds"]), n); log("장기", h, Y, X.shape, "%.0fs" % (time.time() - t0)); del X
    df["omq"] = omq_scores(df, full, RAW, L1Y, GR, "2005-01-01", True)
    df = pd.concat([df, l1_scores(df, L1Y, GR)], axis=1); fs = meta_X(df)
    for Y in YEARS:                                            # 2층 메타(표본 밖 1층 예측으로만)
        q = s3 & (dv >= np.datetime64("%d-01-01" % L1Y[0])) & (dv < cutoff(alld, Y, 25)) & df.y5.notna().values & df.uq_h5.notna().values
        for s in (7, 11, 23): save(fit(fs[q], df.y5.values[q].astype(np.float32), dict(MP, seed=s, bagging_seed=s, feature_fraction_seed=s), 250), "meta_s%d_%d" % (s, Y))
        log("메타", Y, int(q.sum()))
    v1_c1(df, YEARS, MK).to_pickle(W + "/scores_K.pkl"); log("K 점수 저장")
def score_set(uni, raw, years=YEARS):
    """새 종목 묶음을 K 로 학습한 연도별 모델로 채점(학습 없음). raw 폴더에 국면 지표·대체자산도 있어야 한다"""
    df = build(uni, raw).sort_values(["date", "grp", "sym"], kind="mergesort").reset_index(drop=True); df = df[df.grp.isin(MK) & (df.date >= "2019-12-01")].reset_index(drop=True)
    df["omq"] = omq_scores(df, uni, raw, years, MK, "2018-01-01"); df = pd.concat([df, l1_scores(df, years, MK)], axis=1); return v1_c1(df, years, MK)
if __name__ == "__main__": train()
