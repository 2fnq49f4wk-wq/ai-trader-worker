"""UNIFIED-Q v3 — 동결 모델 만들기(로컬/에이전트 컨테이너에서만 · GHA 는 score_only.py 로 채점만).
처방(RECIPE)의 각 구성원(pool_<y> 또는 sep_<grp>_<y>)을 씨앗 3개로 전 기간 학습 → models/<구성원>_s<seed>.txt.gz
+ uq3_recipe.json(피처 열 순서·구성원·씨앗·머리별 관문). 관문 숫자는 ana3.py 의 시드 평균 퍼지 전진 결과(gates_uq3.json)를 그대로 싣는다.
사용: UQ_THREADS=2 python3 train_final.py [--df df.pkl]"""
import gzip, json, os, sys, time, pickle
import numpy as np, pandas as pd, lightgbm as lgb
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import train_unified as tu

SEEDS = [7, 11, 23]
# 머리별 처방 {grp:{h5|h20|h60:{"members":[..], "smooth":k}}}: 구성원 둘 이상이면 날짜 내 순위 평균 · smooth=k 는 최근 k 거래일 순위 평균.
RECIPE = json.load(open(os.path.join(HERE, "recipe_uq3.json")))
LABEL_COLS = ["f5", "f20", "f60", "y5", "y20", "y60", "yb", "yc5", "cid", "yr"]


def spec_of(member):
    """구성원 이름 = exp.SPECS 의 변형 이름(통합) 또는 '변형@그룹'(단독)."""
    import exp
    name, _, g = member.partition("@")
    return dict(exp.SPECS[name]), (g or None)


def cols_for(df, member):
    sp, g = spec_of(member)
    c = tu.feat_cols(df, sp["mode"] == "pool", False, grp=g)
    return [x for x in c if x not in LABEL_COLS]


def train_member(df, member, seed):
    sp, g = spec_of(member)
    y = sp["y"]
    cols = cols_for(df, member)
    alld = np.array(sorted(df["date"].unique())); trd = set(alld[::2])
    m = df["date"].isin(trd) & df[y].notna()
    p = dict(tu.PARAMS, seed=seed, bagging_seed=seed, feature_fraction_seed=seed)
    p.update(sp.get("params") or {})
    if g:
        m &= df["grp"] == g
        if g == "alt":
            p["min_data_in_leaf"] = 300 if sp.get("params") else 100
    tr = df[m]
    b = lgb.train(p, lgb.Dataset(tr[cols].values, tr[y].values), sp.get("rounds", 300))
    return b, cols


def main():
    a = sys.argv[1:]
    dfp = a[a.index("--df") + 1] if "--df" in a else os.path.join(HERE, "df.pkl")
    df = pd.read_pickle(dfp)
    meta = pickle.load(open(os.path.join(HERE, "df_meta.pkl"), "rb"))
    tu.V2_FEATS.update(meta["V2"])
    df = df.sort_values(["date", "grp", "sym"], kind="mergesort").reset_index(drop=True)
    gp = os.path.join(HERE, "gates_uq3.json")
    gates = json.load(open(gp)) if os.path.exists(gp) else {}
    os.makedirs(os.path.join(HERE, "models"), exist_ok=True)
    members = sorted({mb for g in RECIPE for h in RECIPE[g] for mb in RECIPE[g][h]["members"]})
    files, cols = {}, {}
    for mb in members:
        for sd in SEEDS:
            t0 = time.time()
            fn = "models/%s_s%d.txt.gz" % (mb.replace("@", "-"), sd)
            if os.path.exists(os.path.join(HERE, fn)) and "--retrain" not in a:
                c = cols_for(df, mb)
            else:
                b, c = train_member(df, mb, sd)
                with gzip.open(os.path.join(HERE, fn), "wt") as f:
                    f.write(b.model_to_string())
            files.setdefault(mb, []).append(fn); cols[mb] = c
            print("  %s s%d %.0fs %.1fMB" % (mb, sd, time.time() - t0, os.path.getsize(os.path.join(HERE, fn)) / 1e6), flush=True)
    rec = {"version": "uq3", "trainedAt": int(time.time() * 1000), "dataEnd": str(df["date"].max().date()), "seeds": SEEDS,
           "q": tu.Q, "params": {k: v for k, v in tu.PARAMS.items() if k != "num_threads"}, "members": files, "cols": cols,
           "heads": {g: {h: dict(RECIPE[g][h], gate=gates.get(g, {}).get(h, {"speak": False})) for h in RECIPE[g]} for g in RECIPE}}
    json.dump(rec, open(os.path.join(HERE, "uq3_recipe.json"), "w"), ensure_ascii=False)
    tot = sum(os.path.getsize(os.path.join(HERE, f)) for L in files.values() for f in L)
    print("저장: %d개 모델 %.1fMB · uq3_recipe.json" % (sum(len(L) for L in files.values()), tot / 1e6))


if __name__ == "__main__":
    main()
