"""UNIFIED-Q v3 채점 전용(GitHub Actions 매일 · 학습 없음 · Cloudflare CPU 0).
최신 일봉 받기(fetch_data) → train_unified.build 와 같은 피처 → 동결 모델(models/*.txt.gz, uq3_recipe.json) → scores_latest.json(uq_upload.py 가 그대로 올리는 모양).
머리: h5(5일) · h20(20일) · h60(60일). 각 머리 점수 = 구성원별(씨앗 합) 예측의 날짜 내 순위 평균. 관문은 머리별로 recipe 에 동결된 값을 싣는다.
사용: python3 score_only.py [--no-fetch]"""
import gzip, json, os, sys, time
import numpy as np, pandas as pd, lightgbm as lgb
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import train_unified as tu



# [V33.987] 장 중 봉 제외 — GHA 예약이 7~10시간 늦게 돌아(08:35Z 예약 → 15:56~18:07Z 실행) 미국 장 중 미완성 봉을 '채점일' 로 썼다(12-23 15:56Z us 12-23).
#   시장 현지 마감(+15분) 전이면 오늘 날짜 행을 뺀다. 날짜는 load_bars 가 거래소 현지 날짜로 맞춘 값.
_CLOSE = {"us": ("America/New_York", 16, 15), "alt": ("America/New_York", 16, 15), "kr": ("Asia/Seoul", 15, 45), "jp": ("Asia/Tokyo", 15, 45), "cn": ("Asia/Shanghai", 15, 15)}
def closed_only(sub, g):
    import datetime as _dt
    from zoneinfo import ZoneInfo as _Z
    tz, h, m = _CLOSE.get(g, ("UTC", 23, 59)); now = _dt.datetime.now(_Z(tz))
    if (now.hour, now.minute) < (h, m): sub = sub[sub["date"] < pd.Timestamp(now.date())]
    return sub
def coverage_note(sub):
    c = sub.groupby("date").size().tail(4)
    return " ".join("%s:%d" % (str(d)[5:10], n) for d, n in c.items())

def load_booster(fn):
    with gzip.open(os.path.join(HERE, fn), "rt") as f:
        return lgb.Booster(model_str=f.read())


def main():
    rec = json.load(open(os.path.join(HERE, "uq3_recipe.json")))
    df, meta = tu.build(fetch="--no-fetch" not in sys.argv[1:])
    B = {mb: [load_booster(f) for f in fs] for mb, fs in rec["members"].items()}
    for mb, c in rec["cols"].items():
        miss = [x for x in c if x not in df.columns]
        if miss:
            raise SystemExit("피처 불일치(%s): %s — 학습기와 train_unified.py 판이 다르다" % (mb, miss[:8]))
    out = {}; NB = tu.fd.no_buy(tu.load_bars)
    for g, heads in rec["heads"].items():
        sub = closed_only(df[df["grp"] == g], g); print("  [채점일]", g, coverage_note(sub), flush=True)
        cnt = sub.groupby("date").size(); good = cnt[cnt >= 0.8 * cnt.tail(60).median()].index   # [V33.980] 끝날이 비면(야후 null 봉) 그 날 빼고 채점
        sub = sub[sub["date"] <= good.max()]
        days = np.sort(sub["date"].unique())
        last = days[-1]
        x = sub[sub["date"] == last]
        q = rec["q"][g]; k = max(1, int(round(len(x) * q)))
        R = {}
        for h, spec in heads.items():
            if not spec["members"]:
                continue
            sm = int(spec.get("smooth", 1))
            xs = sub[sub["date"].isin(days[-sm:])]
            acc = pd.Series(0.0, index=xs.index)
            for mb in spec["members"]:
                p = pd.Series(sum(b.predict(xs[rec["cols"][mb]].values) for b in B[mb]), index=xs.index)
                acc += p.groupby(xs["date"]).rank(pct=True)          # 날짜 내 순위(씨앗 합 → 순위 · 구성원 순위 합)
            r = acc.groupby(xs["date"]).rank(pct=True)
            r = r.groupby(xs["sym"]).mean()                           # 최근 sm 거래일 평균(평활) — 오늘 살아 있는 종목만
            R[h] = r.reindex(x["sym"].values).rank(pct=True).round(4)
        r5 = R.get("h5")
        if r5 is None:
            continue
        gates = {h: heads[h]["gate"] for h in heads}
        m = {"mkt": g, "day": str(pd.Timestamp(last).date()), "h": 5, "q": q, "model": "unified-q3",
             "recipe5": "+".join(heads["h5"]["members"]), "n": int(len(r5)), "scores": r5.to_dict(),
             "top": [s for s in r5.sort_values(ascending=False).index if s not in NB][:k], "bottom": list(r5.sort_values().index[:k]),
             "heads": {("r" + h[1:]): R[h].to_dict() for h in R if h != "h5"},
             "gate": gates["h5"], "gates": gates}
        for h in R:
            if h != "h5":
                m["top" + h[1:]] = [s for s in R[h].sort_values(ascending=False).index if s not in NB][:k]
        out[g] = m
    first = rec["members"][rec["heads"]["us"]["h5"]["members"][0]][0]
    b0 = load_booster(first)
    mb0 = rec["heads"]["us"]["h5"]["members"][0]
    struct = tu.model_struct(b0, names=rec["cols"][mb0])
    struct["leaves"] = int(b0.dump_model()["tree_info"][0].get("num_leaves", struct["leaves"]))   # 동결 모델의 실제 잎 수(tu.PARAMS 63 아님)
    imp = sorted(zip(rec["cols"][mb0], b0.feature_importance("gain")), key=lambda t: -t[1])[:25]
    json.dump({"trainedAt": rec["trainedAt"], "scoredAt": int(time.time() * 1000), "recipe5": {g: out[g]["recipe5"] for g in out},
               "news": False, "models": rec["members"], "struct": struct, "featTop": [[n, round(float(v), 1)] for n, v in imp], "markets": out},
              open(os.path.join(HERE, "scores_latest.json"), "w"), ensure_ascii=False)
    print("채점: %s" % {g: (out[g]["day"], out[g]["n"], {h: v.get("speak") for h, v in out[g]["gates"].items()}) for g in out})


if __name__ == "__main__":
    main()
