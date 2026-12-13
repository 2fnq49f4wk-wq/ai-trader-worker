"""시드 평균 관문: python3 ana3.py VAR[,VAR] [--groups ..] [--h 5|20|60] [--y0 2020]  · VAR 에 a+b 는 순위 평균 앙상블."""
import os, sys, math, glob, json, warnings
warnings.filterwarnings("ignore")
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import train_unified as tu
LAB = None
SEEDS = None
FC = {5: "f5", 20: "f20", 60: "f60"}


def labels():
    global LAB
    if LAB is None:
        LAB = pd.read_pickle(os.path.join(HERE, "labels.pkl"))
    return LAB


def load(name, seeds=None, y0=2020):
    fs = sorted(glob.glob(os.path.join(HERE, "preds", name, "s*_*.pkl")))
    by = {}
    for f in fs:
        s, y = os.path.basename(f)[1:-4].split("_")
        if int(y) < y0 or (seeds and int(s) not in seeds):
            continue
        by.setdefault(int(s), []).append(pd.read_pickle(f)[["date", "sym", "grp", "p"]])
    out = {}
    for s, L in by.items():
        d = pd.concat(L, ignore_index=True)
        d["r"] = d["p"]
        d["p"] = d.groupby(["grp", "date"])["p"].rank(pct=True)
        out[s] = d
    return out


def smooth(d, k):
    """점수 평활: 종목별 최근 k 거래일(그 날 포함) 날짜 내 순위의 평균 — 시점 안전(과거만)."""
    d = d.sort_values(["grp", "sym", "date"]).copy()
    d["p"] = d.groupby(["grp", "date"])["p"].rank(pct=True)
    d["p"] = d.groupby(["grp", "sym"])["p"].transform(lambda z: z.rolling(k, min_periods=1).mean())
    return d


def combo(spec, seeds=None, y0=2020):
    if "~" in spec:
        base, k = spec.rsplit("~", 1)
        return {s: smooth(v, int(k)) for s, v in combo(base, seeds, y0).items()}
    """spec: 'a' 또는 'a+b'(순위 평균). 반환 {seed: df}, 'avg' 포함."""
    parts = [load(n, seeds, y0) for n in spec.split("+")]
    ss = sorted(set.intersection(*[set(p) for p in parts]))
    res = {}
    for s in ss:
        d = parts[0][s][["date", "sym", "grp", "p"]].copy()
        for p in parts[1:]:
            d = d.merge(p[s][["date", "sym", "grp", "p"]].rename(columns={"p": "p2"}), on=["date", "sym", "grp"], how="inner")
            d["p"] = d["p"] + d.pop("p2")
        res[s] = d
    if ss:   # score_only 와 같은 방식: 구성원마다 씨앗 원예측 합 → 날짜 내 순위 → 구성원 순위 합
        a = None
        for p in parts:
            m = p[ss[0]][["date", "sym", "grp"]].copy(); m["r"] = 0.0
            for s in ss:
                m = m.merge(p[s][["date", "sym", "grp", "r"]].rename(columns={"r": "q"}), on=["date", "sym", "grp"]); m["r"] += m.pop("q")
            m["p"] = m.groupby(["grp", "date"])["r"].rank(pct=True); m = m.drop(columns="r")
            a = m if a is None else a.merge(m.rename(columns={"p": "p2"}), on=["date", "sym", "grp"]).assign(p=lambda z: z["p"] + z["p2"]).drop(columns="p2")
        res["avg"] = a
    return res


def hit_of(d, g, h):
    fc = FC[h]
    o = d[d["grp"] == g].merge(labels(), on=["date", "sym", "grp"]).dropna(subset=["p", fc])
    hs = [float((x.nlargest(max(1, int(round(len(x) * tu.Q[g]))), "p")[fc] > x[fc].median()).mean()) for _, x in o.groupby("date") if len(x) >= 8]
    return float(np.mean(hs)) if hs else 0.5


def select(cands, g, h, y0=2020):
    """시점 안전 선택: 시험 연도 Y 의 변형은 Y 이전 OOS(2019~Y-1, 라벨이 Y 로 넘어가는 마지막 h+1 거래일 제외)의 상위 승률이 가장 높은 것."""
    R = {c: combo(c, SEEDS, 2019) for c in cands}
    ss = sorted(set.intersection(*[set(k for k in r if k != "avg") for r in R.values()]))
    out = {}
    for s in ss + ["avg"]:
        parts, pick = [], []
        for Y in range(y0, 2027):
            best, bv = None, -1
            for c in cands:
                d = R[c][s]; d = d[d["grp"] == g]
                past = d[d["date"] < pd.Timestamp("%d-01-01" % Y)]
                dd = np.sort(past["date"].unique())
                if len(dd) > h + 1:
                    past = past[past["date"] < dd[-(h + 1)]]
                v = hit_of(past, g, h)
                if v > bv:
                    best, bv = c, v
            d = R[best][s]
            parts.append(d[(d["grp"] == g) & (d["date"].dt.year == Y)]); pick.append(best)
        out[s] = pd.concat(parts, ignore_index=True)
    return out, pick


def gate(d, g, h):
    fc = FC[h]
    o = d[d["grp"] == g].merge(labels(), on=["date", "sym", "grp"]).dropna(subset=["p", fc])
    o = o.rename(columns={"p": "score"})
    hs = []
    for _, x in o.groupby("date"):
        if len(x) < 8:
            continue
        k = max(1, int(round(len(x) * tu.Q[g])))
        hs.append(float((x.nlargest(k, "score")[fc] > x[fc].median()).mean()))
    hs = np.array(hs)
    se = hs.std() / math.sqrt(len(hs) / h); se1 = hs.std(ddof=1) / math.sqrt(len(hs))
    yrs = [tu.metrics(s_, "score", fc, h, g)["band_net_ex_ann_%"] for _, s_ in o.groupby(o["date"].dt.year)]
    pos = sum(1 for v in yrs if v is not None and v > 0)
    m = tu.metrics(o, "score", fc, h, g)
    lb = hs.mean() - 1.96 * se
    return {"hit": round(float(hs.mean()), 4), "lb": round(float(lb), 4), "lb1": round(float(hs.mean() - 1.96 * se1), 4),
            "yrsPos": pos, "yrs": len(yrs), "ic": round(m["ic"], 4), "ic_t": round(m["ic_t"], 2), "band": round(m["band_net_ex_ann_%"], 2),
            "yb": [round(v, 1) if v is not None else None for v in yrs],
            "g1": bool(lb > 0.5), "g2": bool(pos >= 0.75 * len(yrs)), "speak": bool(lb > 0.5 and pos >= 0.75 * len(yrs))}


def main():
    a = sys.argv[1:]
    specs = a[0].split(",")
    opt = {a[i]: a[i + 1] for i in range(1, len(a) - 1, 2)}
    groups = opt.get("--groups", ",".join(tu.GROUPS)).split(",")
    h = int(opt.get("--h", "5")); y0 = int(opt.get("--y0", "2020"))
    global SEEDS
    SEEDS = [int(x) for x in opt["--seeds"].split(",")] if "--seeds" in opt else None
    allres = {}
    for sp in specs:
        R = combo(sp, SEEDS, y0) if not sp.startswith("sel:") else None
        for g in groups:
            if sp.startswith("sel:"):
                R, pick = select(sp[4:].split("|"), g, h, y0)
                print("   sel picks", g, pick)
            if not R or g not in set(R["avg"]["grp"].unique()):
                continue
            per = {s: gate(R[s], g, h) for s in R}
            av = per["avg"]; sd = [per[s] for s in per if s != "avg"]
            lbs = [x["lb"] for x in sd]; ys = [x["yrsPos"] for x in sd]
            allres["%s|%s|%d" % (g, sp, h)] = dict(av, seed_lb=lbs, seed_yrs=ys)
            print("%-3s h%-2d %-22s hit %.4f lb %.4f (seeds %s) lb1 %.4f yrs %d/%d (seeds %s) ic %.4f t %.2f band %6.2f %s yb=%s" % (
                g, h, sp, av["hit"], av["lb"], "/".join("%.3f" % v for v in lbs), av["lb1"], av["yrsPos"], av["yrs"], "/".join(map(str, ys)),
                av["ic"], av["ic_t"], av["band"], "PASS" if av["speak"] else ("g1" if av["g1"] else "") + ("g2" if av["g2"] else ""), av["yb"]), flush=True)
    fp = os.path.join(HERE, "ana_results.json")
    old = json.load(open(fp)) if os.path.exists(fp) else {}
    old.update(allres); json.dump(old, open(fp, "w"), indent=0)


if __name__ == "__main__":
    main()
