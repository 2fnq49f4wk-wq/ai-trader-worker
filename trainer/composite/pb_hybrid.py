"""AI 순위 + 눌림 매매법 4종 결합 (hyb66 최종안) — 채점 GitHub Actions 용. 서버는 결과 JSON 만 읽는다.
하루 한 번, 장 마감 뒤 시장마다:
  fires = today_fires(D, ranks, K)                      # 오늘 종가로 뜬 신호
  st    = step(st, g, day, R, live)                     # 어제 결정한 그림자 책 2벌(기준·결합)을 오늘 종가까지 굴림
  st["y"] = make_y(q, buy, vol, risk_b, fires, st)      # 오늘 종가의 결정 재료(내일 쓰임)
  out   = payload(st, g, fires, rules)                  # 매수 목록에 실을 것
D: 수정주가 일봉 표(open high low close volume · 날짜×종목 · 300행 이상). ranks: 살 수 있는 종목의 AI 순위(1=최고) Series.
q: AI 백분위 Series · buy: 살 수 있나 · vol: 20일 변동성 · risk_b: compMult 의 b(일본은 None) · R: 오늘 수익률 · live: 오늘 거래됨."""
import json, math
import numpy as np, pandas as pd
K = dict(us=15, kr=12, jp=12, cn=12); COST = dict(us=.0005, kr=.0025, jp=.001, cn=.001)
HOLD = dict(P1=40, P5=40, P6=20, IBS_LOW=10); B = 13; POOL = 2; RECENT = 3; TILT = .25; STOP = .15
def signals(D):
    """네 매매법의 마지막 날 신호 {이름: bool Series}. 모두 마지막 행 종가까지의 자료만"""
    c, h, l, v = D["close"], D["high"], D["low"], D["volume"]; ma = lambda n: c.rolling(n).mean(); m50, m200 = ma(50), ma(200)
    d = c.diff(); k = dict(alpha=.5, adjust=False, min_periods=2); u = d.clip(lower=0).ewm(**k).mean(); w = (-d.clip(upper=0)).ewm(**k).mean(); rsi = 100 * u / (u + w).replace(0, np.nan)
    dd = c / h.rolling(20, min_periods=16).max() - 1; pc = lambda n: c.pct_change(n, fill_method=None); r5 = pc(5); r5x = r5.sub(r5.mean(axis=1), axis=0); dry = v.rolling(5).mean() / v.rolling(60, min_periods=40).mean(); r60 = pc(60)
    S = dict(P1=(c > m200) & (rsi <= 30) & (dd <= -.04) & (dd >= -.15) & (c > m50) & (m50 > m200), P5=(r5 <= 0) & (r5 >= -.08) & (dry <= .9) & (c > m50) & (r60 >= .2), P6=r5x <= -.08, IBS_LOW=IBS(D))
    return {n: s.iloc[-1].fillna(False).astype(bool) for n, s in S.items()}
def IBS(D):
    """저장소 strategy_catalog 의 IBS_LOW 를 그대로 부른다"""
    import strategy_catalog as CAT
    return [s for s in CAT.CATALOG if s["id"] == "IBS_LOW"][0]["entry"](dict(D)).fillna(False).astype(bool)
def today_fires(D, ranks, k, on=None):
    """{종목: [보유일, [매매법…]]} — AI 상위 3K 안에서 뜬 것만. on = {매매법: 켬} (SW1)"""
    o = {}
    for n, s in signals(D).items():
        if on is not None and not on.get(n, True): continue
        for j in s.index[s.values]:
            if ranks.get(j, 1e9) <= 3 * k: x = o.setdefault(j, [0, []]); x[0] = max(x[0], HOLD[n]); x[1].append(n)
    return o
def weights(vol):
    n = len(vol); v = np.array([x if x is not None and np.isfinite(x) and x > 0 else np.nan for x in vol], float); med = np.nanmedian(v) if np.isfinite(v).any() else .02; v[np.isnan(v)] = med; v = np.maximum(v, .5 * med); z = np.arange(n, 0, -1) / v; return .5 / n + .5 * z / z.sum()
def new_state(): return dict(n=0, base=[dict(c=1., pk=1., h={}) for _ in range(B)], hyb=[dict(c=1., pk=1., h={}) for _ in range(B)], diff=[], fires=[], y=None)
def make_y(q, buy, vol, risk_b, fires, st):
    """fires 최근 3일치를 같이 들고 간다"""
    q = q.dropna(); st["fires"] = (st["fires"] + [fires])[-RECENT:]
    o = sorted(range(len(q)), key=lambda i: -q.values[i]); ks = [q.index[i] for i in o]; return dict(s=ks, q=[float(q[s]) for s in ks], buy=[int(bool(buy[s])) for s in ks], vol=[float(vol[s]) if np.isfinite(vol[s]) else None for s in ks], b=risk_b)
def _one(bk, i, n, g, Y, F, R, live, hyb):
    """책 한 권 하루. h = {종목: [금액, 원가비, 남은 보호일]}"""
    k, c = K[g], COST[g]; H = bk["h"]; v0 = bk["c"] + sum(x[0] for x in H.values()); bk["pk"] = max(bk["pk"], v0); dd = v0 / bk["pk"] - 1; q, rk, sg = Y["_q"], Y["_rk"], Y["_sg"]
    for s in list(H):
        x = H[s]; f = 1 + R.get(s, 0.); x[0] *= f; x[1] /= f
        if live.get(s) and x[1] > 1 / (1 - STOP): bk["c"] += x[0] * (1 - c); del H[s]
        else: x[2] = max(0, x[2] - 1)
    if hyb:
        for s, x in H.items():
            z = F[-1].get(s) if F else None
            if z and rk.get(s, 1e9) <= POOL * k and x[2] < z[0]: x[2] = z[0]
    if not (((n - i) % 13 in (0, 6) and n >= i) or n == 0): return v0
    eq = bk["c"] + sum(x[0] for x in H.values()); m = 1. if Y["b"] is None else 1 - .7 * Y["b"] * (.5 + .5 * min(1., max(0., (-dd - .075) / .15))); band = 1 - 2 * k / len(q)
    ix = Y["_ix"]; kp = sorted([s for s in H if q.get(s, -1) >= band or (hyb and H[s][2] > 0 and s in q)], key=lambda s: ix[s])
    if hyb and len(kp) > k: kp = [s for s in kp if H[s][2] > 0] + [s for s in kp if H[s][2] <= 0]
    sel = kp[:k]; fr = k - len(sel); got = set(H)
    if hyb:
        for s in Y["s"]:
            if fr <= 0: break
            if s in sg and s not in got and live.get(s): sel.append(s); got.add(s); fr -= 1
    for s in [s for s, b in zip(Y["s"], Y["buy"]) if b][:k]:
        if fr <= 0: break
        if s not in got and live.get(s): sel.append(s); got.add(s); fr -= 1
    nk = set(kp); sel = sorted(sel, key=lambda s: -q[s]); T = {}
    if sel:
        w = weights([Y["_v"][s] for s in sel])
        if hyb: w = w * np.array([1 + TILT if s in sg or (s in H and H[s][2] > 0) else 1. for s in sel]); w = w / w.sum()
        T = {s: float(a) * len(sel) / k * m * eq * (1 - 2 * c) for s, a in zip(sel, w)}
    for s in T:
        if s in H and abs(T[s] - H[s][0]) < .15 * T[s]: T[s] = H[s][0]
    ov = sum(T.values()) - eq * (1 - 2 * c)
    if ov > 0:
        inc = sum(max(0., T[s] - (H[s][0] if s in H else 0.)) for s in T); f = min(1., ov / max(inc, 1e-12))
        for s in T: a = H[s][0] if s in H else 0.; T[s] -= max(0., T[s] - a) * f
    tr = sum(abs(T.get(s, 0.) - (H[s][0] if s in H else 0.)) for s in set(T) | set(H)); N = {}
    for s, a in T.items():
        o = H.get(s); d = a - (o[0] if o else 0.); e = ((o[0] * o[1] if o else 0.) + d) / max(a, 1e-12) if d > 0 else o[1]; N[s] = [a, e, o[2] if o else (sg[s] if hyb and s in sg else 0)]
    bk["h"] = N; bk["c"] = eq - sum(T.values()) - tr * c; return v0
def step(st, g, day, R, live):
    """어제 재료(st['y'])로 오늘 종가에 매매. R·live = {종목: 값}"""
    Y = st["y"]
    if Y is None: return st
    Y = dict(Y); Y["_q"] = dict(zip(Y["s"], Y["q"])); Y["_v"] = dict(zip(Y["s"], Y["vol"])); Y["_ix"] = {s: i for i, s in enumerate(Y["s"])}; Y["_rk"] = {s: i + 1 for i, s in enumerate([s for s, b in zip(Y["s"], Y["buy"]) if b])}; sg = {}
    for F in st["fires"]:
        for s, z in F.items():
            if Y["_rk"].get(s, 1e9) <= POOL * K[g]: sg[s] = max(sg.get(s, 0), z[0])
    Y["_sg"] = sg; r = {}
    for nm in ("base", "hyb"): v = [_one(bk, i, st["n"], g, Y, st["fires"], R, live, nm == "hyb") for i, bk in enumerate(st[nm])]; r[nm] = float(np.mean([(bk["c"] + sum(x[0] for x in bk["h"].values())) / a - 1 for bk, a in zip(st[nm], v)]))
    st["diff"] = (st["diff"] + [round(r["hyb"] - r["base"], 10)])[-252:]; st["last"] = dict(day=str(day), **r); st["n"] += 1; return st
def is_on(st): return len(st["diff"]) >= 126 and sum(st["diff"]) > 0
def payload(st, g, rules):
    """매수 목록에 실을 것. on=False 면 서버는 아무것도 바꾸지 않는다.
    on=True: ① 교체 때 pick(최근 3일 신호 · AI 상위 2K)을 빈 자리에 먼저 ② 비중 ×1.25 뒤 합 맞춤 ③ 신호 뒤 hold 거래일 동안은 순위가 밀려도 안 판다(−15% 손절은 그대로)"""
    y = st["y"]; rk = {s: i + 1 for i, s in enumerate([s for s, b in zip(y["s"], y["buy"]) if b])}; o = {}
    for a, F in enumerate(reversed(st["fires"])):
        for s, z in F.items():
            if rk.get(s, 1e9) <= POOL * K[g]: x = o.setdefault(s, dict(pb=[], hold=0, ago=a, rank=rk[s])); x["hold"] = max(x["hold"], z[0]); x["pb"] = sorted(set(x["pb"]) | set(z[1]))
    return dict(on=is_on(st), edge=round(sum(st["diff"]) * 100, 2), days=len(st["diff"]), tilt=1 + TILT, pick=dict(sorted(o.items(), key=lambda t: t[1]["rank"])), names={k: [rules["rules"][k]["ko"], rules["rules"][k]["en"], HOLD[k]] for k in HOLD})
def replay(g, days, day_q, D, nobuy, risk):
    """[V33.1067] 씨앗(2026-12-11 까지의 그림자 책)에서 마지막 채점일까지 매번 다시 굴린다 — 저장할 상태가 없다.
    day_q(날짜) → (그날 피처 표, AI 백분위 Series) · D: 수정주가 표 · nobuy: 살 수 없는 종목 집합 · risk(표) → 시장 위험 b
    이어 굴리는 날이 120일을 넘으면 씨앗을 새로 만들 것(hyb/state_seed.json.gz — 채점 시간이 길어진다)."""
    import gzip, os, time
    t0 = time.time(); H = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hyb"); rules = json.load(open(os.path.join(H, "rules.json"))); on = rules["sw1_now"][g]
    st = json.load(gzip.open(os.path.join(H, "state_seed.json.gz"), "rt"))[g]; d0 = pd.Timestamp(st["last"]["day"]); todo = [d for d in days if pd.Timestamp(d) > d0]
    etf = set(json.load(open(os.path.join(os.environ.get("UQ_DIR", os.path.join(H, "..", "..", "unified_q")), "universe.json"))).get("etf_" + g, []))
    R = D["close"].pct_change(fill_method=None); L = D["volume"] > 0
    for d in todo:
        t = pd.Timestamp(d); r = R.loc[t]; st = step(st, g, t.date(), r[np.isfinite(r)].to_dict(), L.loc[t].to_dict())
        x, q = day_q(d); q = q[[s for s in q.index if s not in etf]]; buy = {s: s not in nobuy for s in q.index}; rk = q[[s for s in q.index if buy[s]]].rank(ascending=False, method="first")
        i = D["close"].index.get_loc(t); E = {k: D[k].iloc[max(0, i - 420):i + 1] for k in ("open", "high", "low", "close", "volume")}
        st["y"] = make_y(q, buy, dict(zip(x.sym.values, x["raw_vol20"].values)), risk(x), today_fires(E, rk, K[g], on), st)
    if not todo and pd.Timestamp(days[-1]) < d0: raise ValueError("씨앗보다 옛 채점일 %s" % days[-1])
    return dict(payload(st, g, rules), replayed=len(todo), sec=time.time() - t0)
