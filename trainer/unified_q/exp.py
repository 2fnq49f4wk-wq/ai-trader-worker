"""umodel3 실험 하네스 — df.pkl(캐시) 위에서 연 단위 퍼지 전진(임베고 25) 변형을 씨앗별로 돌려 OOS 예측을 preds/<name>/s<seed>_<Y>.pkl 에 저장.
사용: UQ_THREADS=2 python3 exp.py NAME[,NAME2] --groups us,kr --seeds 7,11,23 --years 2019-2026"""
import os, sys, time, pickle, warnings
warnings.filterwarnings("ignore")
import numpy as np, pandas as pd, lightgbm as lgb
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import train_unified as tu

SLOW = dict(learning_rate=0.02, num_leaves=15, min_data_in_leaf=2000, feature_fraction=0.5, lambda_l2=30.0)
SLOW2 = dict(learning_rate=0.02, num_leaves=7, min_data_in_leaf=4000, feature_fraction=0.4, lambda_l2=50.0)
SLOW3 = dict(learning_rate=0.02, num_leaves=4, min_data_in_leaf=8000, feature_fraction=0.3, lambda_l2=100.0)
SPECS = {
    "pool_slow2_yb": dict(mode="pool", y="yb", params=SLOW2, rounds=900), "sep_slow2_y5": dict(mode="sep", y="y5", params=SLOW2, rounds=900),
    "sep_slow2_y20": dict(mode="sep", y="y20", params=SLOW2, rounds=900),
    "pool_slow3_y5": dict(mode="pool", y="y5", params=SLOW3, rounds=1200), "pool_slow3_y20": dict(mode="pool", y="y20", params=SLOW3, rounds=1200),
    "pool_slow3_y60": dict(mode="pool", y="y60", params=SLOW3, rounds=1200),
    "pool_slow2_y5": dict(mode="pool", y="y5", params=SLOW2, rounds=900), "pool_slow_yb": dict(mode="pool", y="yb", params=SLOW, rounds=700),
    "pool_slow2_y20": dict(mode="pool", y="y20", params=SLOW2, rounds=900), "pool_slow2_y60": dict(mode="pool", y="y60", params=SLOW2, rounds=900),
    "pool_y5": dict(mode="pool", y="y5"), "pool_yb": dict(mode="pool", y="yb"), "pool_y20": dict(mode="pool", y="y20"), "pool_y60": dict(mode="pool", y="y60"), "sep_y60": dict(mode="sep", y="y60"),
    "sep_y5": dict(mode="sep", y="y5"), "sep_yb": dict(mode="sep", y="yb"), "sep_y20": dict(mode="sep", y="y20"),
    "sep_lr_y5": dict(mode="sep", y="y5", obj="lambdarank"), "sep_xe_y5": dict(mode="sep", y="y5", obj="rank_xendcg"),
    "sep_slow_y5": dict(mode="sep", y="y5", params=SLOW, rounds=700), "sep_slow_yb": dict(mode="sep", y="yb", params=SLOW, rounds=700),
    "sep_big_y5": dict(mode="sep", y="y5", params=dict(num_leaves=255, min_data_in_leaf=200, learning_rate=0.03), rounds=400),
    "sep_cl_y5": dict(mode="sep", y="yc5", clus=True), "sep_clf_y5": dict(mode="sep", y="y5", clus=True),
    "pool_cl_y5": dict(mode="pool", y="yc5", clus=True),
    "pool_slow_y5": dict(mode="pool", y="y5", params=SLOW, rounds=700), "pool_slow_y20": dict(mode="pool", y="y20", params=SLOW, rounds=700),
    "pool_slow_y60": dict(mode="pool", y="y60", params=SLOW, rounds=700), "sep_slow_y20": dict(mode="sep", y="y20", params=SLOW, rounds=700),
    "sep_slow_y60": dict(mode="sep", y="y60", params=SLOW, rounds=700),
}


def clusters(df, groups):
    """연도별 상관 군집(직전 252거래일 일간 수익 상관 · 계층 군집) — 시점 안전(그 해 1월 1일 이전 자료만). 반환: (grp,year,sym)->cid"""
    from scipy.cluster.hierarchy import linkage, fcluster
    from scipy.spatial.distance import squareform
    import fetch_data as fd
    u = fd.universe(); u["alt"] = fd.alt_syms()
    out = []
    for g in groups:
        cal = tu.load_bars(tu.CAL[g]).index
        A = tu.wide(u[g], cal)["a"].ffill(limit=3)
        R = A.pct_change(fill_method=None).clip(-0.3, 0.3)
        for Y in range(2017, 2027):
            w = R[R.index < pd.Timestamp("%d-01-01" % Y)].iloc[-252:]
            w = w.loc[:, w.notna().sum() > 150]
            if w.shape[1] < 6:
                continue
            C = w.corr().fillna(0).values
            D = np.clip(1 - C, 0, 2); np.fill_diagonal(D, 0)
            k = 2 if g == "alt" else max(4, w.shape[1] // 15)
            lab = fcluster(linkage(squareform(D, checks=False), "average"), k, "maxclust")
            out.append(pd.DataFrame({"grp": g, "yr": Y, "sym": w.columns, "cid": lab}))
    return pd.concat(out, ignore_index=True)


def add_clus(df, groups):
    cp = os.path.join(HERE, "clus.pkl")
    cl = pd.read_pickle(cp) if os.path.exists(cp) else clusters(df, tu.GROUPS)
    cl.to_pickle(cp)
    df["yr"] = df["date"].dt.year
    df = df.merge(cl, on=["grp", "yr", "sym"], how="left")
    df["cid"] = df["cid"].fillna(0).astype(int)
    key = [df["grp"], df["date"], df["cid"]]
    new = []
    for c in ("ret5", "ret20", "ret60", "mom12_1", "vol20", "ma200", "hi252"):
        m = df.groupby(key)["rk_" + c].transform("mean")
        df["cm_" + c] = m.astype(np.float32); df["cr_" + c] = (df["rk_" + c] - m).astype(np.float32)
        new += ["cm_" + c, "cr_" + c]
    df["csize"] = df.groupby(key)["sym"].transform("size").astype(np.float32); new.append("csize")
    fm = df.groupby(key)["f5"].transform("mean")
    df["yc5"] = (df["f5"] - fm).groupby([df["grp"], df["date"]]).rank(pct=True)
    return df, new


def fit(X, y, spec, seed, qgrp=None, extra=None):
    p = dict(tu.PARAMS, seed=seed, bagging_seed=seed, feature_fraction_seed=seed)
    p.update(spec.get("params") or {}); p.update(extra or {})
    if spec.get("obj"):
        p.update(objective=spec["obj"], lambdarank_truncation_level=30)
        y = np.clip(np.floor(y * 5), 0, 4).astype(int)
        ds = lgb.Dataset(X, y, group=qgrp)
    else:
        ds = lgb.Dataset(X, y)
    return lgb.train(p, ds, spec.get("rounds", 300))


DROP = ["cid", "yr", "yc5", "f60", "y60"]


def run(name, df, groups, seeds, years, newcols):
    spec = SPECS[name]
    od = os.path.join(HERE, "preds", name); os.makedirs(od, exist_ok=True)
    alld = np.array(sorted(df["date"].unique())); trd = set(alld[::2])
    for Y in years:
        ys, ye = pd.Timestamp("%d-01-01" % Y), pd.Timestamp("%d-01-01" % (Y + 1))
        cut = alld[alld < ys]; cut_d = cut[-(65 if spec["y"] == "y60" else tu.EMBARGO)]   # 60일 머리는 라벨 길이(61일)보다 긴 임베고
        trm = (df["date"] < cut_d) & df["date"].isin(trd) & df[spec["y"]].notna()
        tem = (df["date"] >= ys) & (df["date"] < ye)
        for sd in seeds:
            fp = os.path.join(od, "s%d_%d.pkl" % (sd, Y))
            if os.path.exists(fp):
                continue
            t0 = time.time(); parts = []
            if spec["mode"] == "pool":
                cols = [c for c in tu.feat_cols(df, True, False) if c not in DROP + newcols] + (newcols if spec.get("clus") else [])
                tr = df[trm]
                b = fit(tr[cols].values, tr[spec["y"]].values, spec, sd)
                for g in groups:
                    te = df[tem & (df["grp"] == g)]
                    parts.append(te[["date", "sym", "grp", "f5", "f20"] + (["f60"] if "f60" in te else [])].assign(p=b.predict(te[cols].values)))
            else:
                for g in groups:
                    cols = [c for c in tu.feat_cols(df, False, False, grp=g) if c not in DROP + newcols] + (newcols if spec.get("clus") else [])
                    tr = df[trm & (df["grp"] == g)].sort_values("date", kind="mergesort")
                    q = tr.groupby("date", sort=True).size().values if spec.get("obj") else None
                    ex = {"min_data_in_leaf": 100} if g == "alt" and not spec.get("params") else ({"min_data_in_leaf": 300} if g == "alt" else None)
                    b = fit(tr[cols].values, tr[spec["y"]].values, spec, sd, q, ex)
                    te = df[tem & (df["grp"] == g)]
                    parts.append(te[["date", "sym", "grp", "f5", "f20"] + (["f60"] if "f60" in te else [])].assign(p=b.predict(te[cols].values)))
            pd.concat(parts).to_pickle(fp)
            print("%s Y%d s%d %.0fs" % (name, Y, sd, time.time() - t0), flush=True)


def main():
    a = sys.argv[1:]
    names = a[0].split(",")
    opt = {a[i]: a[i + 1] for i in range(1, len(a) - 1, 2)}
    groups = opt.get("--groups", ",".join(tu.GROUPS)).split(",")
    seeds = [int(s) for s in opt.get("--seeds", "7").split(",")]
    y0, y1 = [int(x) for x in opt.get("--years", "2019-2026").split("-")]
    df = pd.read_pickle(os.path.join(HERE, "df.pkl"))
    meta = pickle.load(open(os.path.join(HERE, "df_meta.pkl"), "rb"))
    tu.V2_FEATS.update(meta["V2"])
    df = df.sort_values(["date", "grp", "sym"], kind="mergesort").reset_index(drop=True)
    newcols = []
    if any(SPECS[n].get("clus") for n in names):
        df, newcols = add_clus(df, groups)
    if any(SPECS[n]["mode"] == "sep" for n in names):
        df = df[df["grp"].isin(groups) | np.zeros(len(df), bool)] if all(SPECS[n]["mode"] == "sep" for n in names) else df
    for n in names:
        run(n, df, groups, seeds, list(range(y0, y1 + 1)), newcols)


if __name__ == "__main__":
    main()
