"""공용: 경로·상수·자료 받기·피처(저장소 build 재사용). 환경변수 LUX_REPO(저장소) · LONG_W(작업 폴더)."""
import os, sys, json, time, urllib.parse, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.environ.get("LONG_W", os.path.dirname(HERE)); REPO = os.environ.get("LUX_REPO", os.path.abspath(os.path.join(HERE, "..", "..", "..", "..")))
UQ = REPO + "/trainer/unified_q"; CP = REPO + "/trainer/composite"
os.environ["UQ_DIR"] = UQ; os.environ.setdefault("UQ_THREADS", "4")
for p in (REPO + "/trainer/modal", UQ, CP): sys.path.insert(0, p)
import numpy as np, pandas as pd
import fetch_data as fd, train_unified as tu
END = "2026-12-11"                        # 자료 끝(V1 학습 자료 끝과 같음)
MK = ("us", "kr", "jp", "cn"); YEARS = range(2020, 2027)
RC = json.load(open(CP + "/composite_recipe.json")); R1 = json.load(open(CP + "/c1/c1_recipe.json")); RU = json.load(open(UQ + "/uq3_recipe.json"))
K = {g: R1["K"][g] for g in MK}; COST = {g: tu.COST_1W[g] for g in MK}   # 편도 비용 미 .05 한 .25 일 .1 중 .1 %
LOT = dict(us=1, kr=1, jp=100, cn=100); CASH = dict(us=1e5, kr=1e8, jp=1e7, cn=1e6)
ETF = dict(us="SPY", kr="069500.KS", jp="1306.T", cn="510300.SS")
RAW = W + "/data/raw"; RAWZ = W + "/data/raw_z"
def fp_of(d, s): return os.path.join(d, s.replace("^", "_").replace("=", "-") + ".json")
def known(): return {k: list(v) for k, v in fd.universe().items()}
class Blocked(Exception): pass
_bad = [0]
def fetch(s, d, p1="2000-01-01"):
    """야후 일봉(출력 형식은 저장소 fetch 와 같음). 막힘(401·403·429)이 5번 이어지면 멈춘다 — 우회하지 않는다. 반환 ok|사유"""
    fp = fp_of(d, s)
    if os.path.exists(fp): return "ok"
    u = "https://query2.finance.yahoo.com/v8/finance/chart/%s?period1=%d&period2=%d&interval=1d" % (urllib.parse.quote(s), pd.Timestamp(p1).timestamp(), pd.Timestamp(END).timestamp() + 2 * 86400); why = "?"
    for a in range(4):
        if _bad[0] >= 5: raise Blocked("야후 막힘")
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=40))["chart"]["result"][0]; q = r["indicators"]["quote"][0]; _bad[0] = 0
            if not r.get("timestamp"): return "빈 자료"
            o = {"t": r["timestamp"], "o": q["open"], "h": q["high"], "l": q["low"], "c": q["close"], "v": q["volume"], "a": (r["indicators"].get("adjclose") or [{}])[0].get("adjclose"), "tz": r["meta"].get("exchangeTimezoneName")}
            json.dump(o, open(fp + ".tmp", "w")); os.replace(fp + ".tmp", fp); time.sleep(.4); return "ok"
        except urllib.error.HTTPError as e:
            why = "HTTP %d" % e.code
            if e.code == 404: return why
            if e.code in (401, 403, 429): _bad[0] += 1
            time.sleep(5 * (a + 1))
        except (KeyError, IndexError, TypeError): return "빈 자료"
        except Exception as e: why = repr(e)[:60]; time.sleep(3 * (a + 1))
    return why
def fetch_all(syms, d, p1="2000-01-01"):
    from concurrent.futures import ThreadPoolExecutor
    os.makedirs(d, exist_ok=True)
    with ThreadPoolExecutor(2) as ex: r = dict(zip(syms, ex.map(lambda s: fetch(s, d, p1), syms)))
    bad = {s: v for s, v in r.items() if v != "ok"}; print("받음 %d/%d · 못 받음 %s" % (len(r) - len(bad), len(r), bad), flush=True); return bad
_lb0 = tu.load_bars
def build(uni, raw, blocks=((None, END),)):
    """저장소 train_unified.build() 를 그대로 부른다. build 는 '자료 끝에서 10년' 창이므로, 긴 이력은 끝을 자른 창 여러 개를 이어 붙인다.
    blocks = [(이 날짜부터 쓴다, 창의 끝)]. 창의 앞 1년은 피처 준비용으로 버린다."""
    old = fd.RAW, fd.universe; out = []; fd.RAW = raw; fd.universe = lambda: uni; tu.HERE = W + "/data"
    try:
        for i, (a, e) in enumerate(blocks):
            tu.load_bars = lambda s, e=e: (lambda b: None if b is None else b[b.index <= e])(_lb0(s)); df, _ = tu.build(fetch=False)
            nx = blocks[i + 1][0] if i + 1 < len(blocks) else None; m = np.ones(len(df), bool)
            if a: m &= (df.date >= a).values
            if nx: m &= (df.date < nx).values
            out.append(df[m])
    finally: fd.RAW, fd.universe = old; tu.load_bars = _lb0
    return pd.concat(out, ignore_index=True) if len(out) > 1 else out[0]
def bars(s, raw):
    old = fd.RAW; fd.RAW = raw
    try: b = _lb0(s)
    finally: fd.RAW = old
    return None if b is None else b[b.index <= END]
def cal_of(g): c = bars(tu.CAL[g], RAW).index; return c
def wide(syms, g, raw, start="2015-01-01"):
    cal = cal_of(g); cal = cal[cal >= start]; B = {s: b for s in syms for b in [bars(s, raw)] if b is not None and len(b) >= 300}
    return {k: pd.DataFrame({s: b[k].reindex(cal) for s, b in B.items()}, index=cal) for k in "ohlcva"}
def pct(x): return x.rank(axis=1, pct=True)
