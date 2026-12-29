"""UNIFIED-Q — 미·한·일·중 주식 + 채권·원자재 통합 LightGBM 순위 모델(로컬/GHA 학습 · Cloudflare 미사용).

데이터: Yahoo chart API 일봉 10년(fetch_data.py 캐시) + 뉴스 기반 지수(지정학 위험 GPR 일간 · 미 정책불확실성 EPU 일간).
라벨: 같은 날·같은 그룹(us/kr/jp/cn/alt) 안의 미래 5일(·20일) 수익 순위(다음날 종가 진입, omni_q 와 동일 정의) — 통화 혼합 없음.
평가: 연 단위 퍼지 전진(임베고 25거래일) · 그룹별 IC / 상위10% 초과 / 승률 / 비용 뺀 회전 포트 / MDD.
비교: (a) 그룹별 단독 LightGBM (b) 12-1 모멘텀 (c) 통합+그룹 미세조정.
사용: python3 train_unified.py [--eval] [--no-fetch]   → model_unified.txt · scores_latest.json · metrics.json
"""
import json, os, sys, time, math, re
import numpy as np, pandas as pd, lightgbm as lgb

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fetch_data as fd

GROUPS = ("us", "kr", "jp", "cn", "alt")
INDEX = {"us": "^GSPC", "kr": "^KS11", "jp": "^N225", "cn": "000001.SS", "alt": "^GSPC"}
FX = {"us": "DX-Y.NYB", "kr": "KRW=X", "jp": "JPY=X", "cn": "CNY=X", "alt": "DX-Y.NYB"}
CAL = {"us": "^GSPC", "kr": "^KS11", "jp": "^N225", "cn": "000001.SS", "alt": "^GSPC"}
ASIA = {"kr", "jp", "cn"}
US_MACRO = ["^GSPC", "^VIX", "^TNX", "^IRX", "DX-Y.NYB", "CL=F", "GC=F", "HG=F", "HYG", "LQD", "^SOX", "EEM"]
COST_1W = {"us": 0.0005, "kr": 0.0025, "jp": 0.001, "cn": 0.001, "alt": 0.0005}
Q = {"us": 0.10, "kr": 0.10, "jp": 0.10, "cn": 0.10, "alt": 0.20}
NEWS_LAG = 5          # 뉴스 지수는 발표 지연·수정 대비 5영업일 늦춰 쓴다
EMBARGO = 25
BAND = 0.25
TAG = os.environ.get("UQ_TAG", "v1")
LOG = print


def load_bars(sym):
    fp = os.path.join(fd.RAW, sym.replace("^", "_").replace("=", "-") + ".json")
    if not os.path.exists(fp):
        return None
    d = json.load(open(fp))
    tz = d.get("tz") or "America/New_York"
    idx = pd.to_datetime(d["t"], unit="s", utc=True).tz_convert(tz).tz_localize(None).normalize()
    df = pd.DataFrame({k: d[k] for k in ("o", "h", "l", "c", "v")}, index=idx, dtype="float64")
    df["a"] = d["a"] if d.get("a") else df["c"]
    df = df[~df.index.duplicated(keep="last")].dropna(subset=["c"])
    df = df[df["c"] > 0]
    df["a"] = df["a"].fillna(df["c"])
    return df


def wide(syms, cal):
    P = {k: {} for k in "ohlcva"}
    for s in syms:
        df = load_bars(s)
        if df is None or len(df) < fd.MIN_BARS:
            continue
        df = df.reindex(cal)
        for k in "ohlcva":
            P[k][s] = df[k]
    return {k: pd.DataFrame(v, index=cal) for k, v in P.items()}


def series(sym, cal, lag=0):
    df = load_bars(sym)
    if df is None:
        return None
    s = df["a"].copy()
    s.index = s.index + pd.Timedelta(days=lag)
    return s.reindex(s.index.union(cal)).ffill().reindex(cal)


def news_series(cal):
    """뉴스 기반 지정학·정책 불확실성(발표 지연 감안 NEWS_LAG 영업일 늦춤)."""
    out = {}
    try:
        g = pd.read_excel(os.path.join(HERE, "raw_news", "gpr_daily.xls"), engine="xlrd")
        g.index = pd.to_datetime(g["DAY"].astype(str), format="%Y%m%d")
        for c in ("GPRD", "GPRD_ACT", "GPRD_THREAT"):
            s = np.log1p(g[c].astype(float)).rolling(7, min_periods=3).mean()
            out[c.lower()] = s
    except Exception as e:
        LOG("gpr fail", e)
    try:
        e = pd.read_csv(os.path.join(HERE, "raw_news", "epu_daily.csv"))
        e.index = pd.to_datetime(dict(year=e.year, month=e.month, day=e.day))
        out["epu"] = np.log1p(e["daily_policy_index"].astype(float)).rolling(7, min_periods=3).mean()
    except Exception as ex:
        LOG("epu fail", ex)
    res = {}
    for k, s in out.items():
        s = s[~s.index.duplicated()].shift(NEWS_LAG, freq="B")
        s = s[~s.index.duplicated(keep="last")]
        s = s.reindex(s.index.union(cal)).ffill().reindex(cal)
        res[k] = s
        res[k + "_z"] = (s - s.rolling(250, min_periods=60).mean()) / s.rolling(250, min_periods=60).std()
        res[k + "_d20"] = s - s.shift(20)
    return res


def rsi(c, n):
    d = c.diff()
    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()
    return up / (up + dn + 1e-12)


def asset_feats(P, idx_ret):
    """종목 피처(omni_q 동물원의 핵심 계열: 모멘텀·반전·변동성·거래량·추세·위치) — 그룹·날짜 내 순위로 바뀐다."""
    a, c, o, h, l, v = P["a"].ffill(limit=3), P["c"].ffill(limit=3), P["o"], P["h"], P["l"], P["v"]
    r = a.pct_change(fill_method=None).clip(-0.5, 0.5)
    F = {}
    for n in (1, 5, 10, 20, 60, 120):
        F["ret%d" % n] = a / a.shift(n) - 1
    F["mom12_1"] = a.shift(21) / a.shift(252) - 1
    F["mom6_1"] = a.shift(21) / a.shift(126) - 1
    for n in (20, 60):
        F["vol%d" % n] = r.rolling(n, min_periods=n // 2).std()
    F["dvol20"] = r.clip(upper=0).rolling(20, min_periods=10).std()
    F["skew60"] = r.rolling(60, min_periods=30).skew()
    F["max5"] = r.rolling(20, min_periods=10).max()
    for n in (20, 50, 200):
        F["ma%d" % n] = a / a.rolling(n, min_periods=n // 2).mean() - 1
    F["hi252"] = a / a.rolling(252, min_periods=120).max() - 1
    F["lo252"] = a / a.rolling(252, min_periods=120).min() - 1
    F["rsi14"] = rsi(a, 14)
    F["rsi2"] = rsi(a, 2)
    m20, s20 = a.rolling(20, min_periods=10).mean(), a.rolling(20, min_periods=10).std()
    F["bbz"] = (a - m20) / s20
    dv = (c * v).replace(0, np.nan)
    F["ldv60"] = np.log(dv.rolling(60, min_periods=20).mean())
    F["vratio"] = v.rolling(5, min_periods=3).mean() / v.rolling(60, min_periods=20).mean()
    F["amihud"] = (r.abs() / dv).rolling(20, min_periods=10).mean()
    F["gap"] = o / c.shift(1) - 1
    F["range20"] = ((h - l) / c).rolling(20, min_periods=10).mean()
    F["clv"] = (((c - l) - (h - c)) / (h - l).replace(0, np.nan)).rolling(5, min_periods=3).mean()
    # 시장 상대(자기 지수 대비) · 베타 · 고유변동성
    ir = idx_ret.reindex(r.index)
    for n in (5, 20, 60):
        F["xs%d" % n] = F["ret%d" % n].sub((1 + ir).rolling(n).apply(np.prod, raw=True) - 1, axis=0)
    cov = r.rolling(120, min_periods=60).cov(ir) if False else None
    mi = ir.rolling(120, min_periods=60).mean()
    vi = ir.rolling(120, min_periods=60).var()
    mr = r.rolling(120, min_periods=60).mean()
    mxy = r.mul(ir, axis=0).rolling(120, min_periods=60).mean()
    beta = (mxy.sub(mr.mul(mi, axis=0))).div(vi, axis=0)
    F["beta120"] = beta
    F["ivol60"] = (r - beta.mul(ir, axis=0)).rolling(60, min_periods=30).std()
    if FEAT2:
        F.update(asset_feats2(a, c, o, h, l, v, r, ir, beta, F))
    if FEATPB:
        F.update(asset_feats_pb(P))
    return F


FEATPB = os.environ.get("UQ_FEATPB", "1") == "1"


def _days_since(S, cap=20):
    """신호(bool 넓은 표)가 마지막으로 뜬 뒤 지난 거래일(최대 cap)."""
    n = np.arange(len(S), dtype=float)[:, None]
    last = pd.DataFrame(np.where(S.values, n, np.nan), index=S.index, columns=S.columns).ffill()
    return (pd.DataFrame(n - last.values, index=S.index, columns=S.columns)).clip(upper=cap).fillna(cap)


def asset_feats_pb(P):
    """[umodel2] ★매매법 AI 지식 흡수★ — strategy_catalog(매매법 도감 31종, omni_q._pb_feats 와 같은 원천)의 신호를 피처로:
    매매법별 최근 5일 발생 수(pb5_*) · 계열별 오늘 발생 수(pbf_*) · 계열별 마지막 발생 후 경과일(pbd_*). 수정주가 기준."""
    md = os.path.join(HERE, "..", "modal")   # 저장소에서는 trainer/modal/strategy_catalog.py 를 그대로 쓴다(사본 금지)
    if os.path.isdir(md) and md not in sys.path:
        sys.path.append(md)
    import strategy_catalog as CAT
    k = (P["a"] / P["c"]).ffill(limit=3)
    sig = CAT.signals({"open": P["o"] * k, "high": P["h"] * k, "low": P["l"] * k, "close": P["a"].ffill(limit=3), "volume": P["v"]})
    fam = {d["id"]: d["family"] for d in CAT.describe()}
    live = P["a"].notna()
    F, byfam = {}, {}
    for pid, S in sig.items():
        S = S.fillna(False).astype(bool)
        F["pb5_" + pid] = S.astype(float).rolling(5, min_periods=1).sum().where(live)
        byfam.setdefault(fam.get(pid, "x"), []).append(S)
    for fm, L in byfam.items():
        cnt = sum(x.astype(float) for x in L)
        F["pbf_" + fm] = cnt.where(live)
        F["pbd_" + fm] = _days_since(cnt > 0).where(live)
    return F


FEAT2 = os.environ.get("UQ_FEAT2", "1") == "1"
V1_FEATS = {"ret1", "ret5", "ret10", "ret20", "ret60", "ret120", "mom12_1", "mom6_1", "vol20", "vol60", "dvol20", "skew60", "max5", "ma20", "ma50",
            "ma200", "hi252", "lo252", "rsi14", "rsi2", "bbz", "ldv60", "vratio", "amihud", "gap", "range20", "clv", "xs5", "xs20", "xs60", "beta120", "ivol60"}


def asset_feats2(a, c, o, h, l, v, r, ir, beta, F0):
    """[umodel2] 일봉 OHLCV 만으로 만드는 추가 계열(omni_q 동물원·학술 팩터에서 고름):
    다지평 반전 · 변동성의 변동성 · 왜도/첨도 · 비유동성 · 복권(최대/최소 수익) · 상승/하락 거래량 비 · 갭/장중 분해 ·
    여러 창의 고점/저점 거리 · 잔차 모멘텀 · 같은 달 계절성 · alpha101_040/044(고가-거래량 상관) · 추세 적합도."""
    F = {}
    lo = np.log(a)
    for n in (2, 3):
        F["ret%d" % n] = a / a.shift(n) - 1
    F["rev21_5"] = a.shift(5) / a.shift(21) - 1                  # 1개월 반전(최근 1주 제외)
    F["mom3_1"] = a.shift(21) / a.shift(63) - 1
    F["ret250"] = a / a.shift(250) - 1
    vol20 = F0["vol20"]
    F["vov60"] = vol20.rolling(60, min_periods=30).std() / vol20.rolling(60, min_periods=30).mean()
    F["vol_ratio"] = r.rolling(5, min_periods=3).std() / F0["vol60"]
    F["skew20"] = r.rolling(20, min_periods=15).skew()
    F["skew250"] = r.rolling(250, min_periods=120).skew()
    F["kurt60"] = r.rolling(60, min_periods=30).kurt()
    dv = (c * v).replace(0, np.nan)
    F["amihud120"] = np.log((r.abs() / dv).rolling(120, min_periods=60).mean() + 1e-15)
    F["min20"] = r.rolling(20, min_periods=10).min()
    F["max60"] = r.rolling(60, min_periods=30).max()
    upv = v.where(r > 0, 0.0).rolling(20, min_periods=10).sum()
    dnv = v.where(r < 0, 0.0).rolling(20, min_periods=10).sum()
    F["udvol20"] = np.log((upv + 1) / (dnv + 1))
    ov = (o / c.shift(1) - 1).clip(-0.5, 0.5)
    intra = (c / o - 1).clip(-0.5, 0.5)
    F["gap_m20"] = ov.rolling(20, min_periods=10).mean()
    F["gap_sd20"] = ov.rolling(20, min_periods=10).std()
    F["intra_m20"] = intra.rolling(20, min_periods=10).mean()
    F["intra_m5"] = intra.rolling(5, min_periods=3).mean()
    F["gapmax60"] = ov.abs().rolling(60, min_periods=30).max()
    for n in (20, 60):
        hh = h.rolling(n, min_periods=n // 2).max()
        ll = l.rolling(n, min_periods=n // 2).min()
        F["hi%d" % n] = c / hh - 1
        F["lo%d" % n] = c / ll - 1
        F["stoch%d" % n] = (c - ll) / (hh - ll).replace(0, np.nan)
    F["range_ratio"] = ((h - l) / c).rolling(5, min_periods=3).mean() / ((h - l) / c).rolling(60, min_periods=30).mean()
    F["ma5_20"] = a.rolling(5, min_periods=3).mean() / a.rolling(20, min_periods=10).mean() - 1
    F["vtrend"] = v.rolling(20, min_periods=10).mean() / v.rolling(120, min_periods=60).mean()
    res = (r - beta.mul(ir, axis=0)).clip(-0.5, 0.5)
    rs = res.shift(21).rolling(231, min_periods=120)
    F["resmom"] = rs.mean() / rs.std()                            # 잔차(베타 뺀) 12-1 모멘텀 / 잔차 변동성
    F["resrev5"] = res.rolling(5, min_periods=3).sum()
    seas = [a.shift(252 * k - 21) / a.shift(252 * k) - 1 for k in (1, 2, 3, 4)]
    F["seas21"] = sum(x.fillna(0) for x in seas) / sum(x.notna().astype(float) for x in seas).replace(0, np.nan)
    F["a040"] = -h.rolling(10, min_periods=8).std().rank(axis=1, pct=True) * h.rolling(10, min_periods=8).corr(v)
    F["a044"] = -h.rolling(5, min_periods=5).corr(v.rank(axis=1, pct=True))
    F["pvcorr20"] = r.rolling(20, min_periods=10).corr(v.pct_change(fill_method=None).clip(-5, 5))
    t = pd.Series(np.arange(len(a), dtype=float), index=a.index)
    F["trend60"] = lo.apply(lambda col: col.rolling(60, min_periods=30).corr(t))
    for k in list(F):
        F[k] = F[k].replace([np.inf, -np.inf], np.nan)
    return F


def regime_feats(g, cal, macro, news):
    """날짜 단위(그룹 공통) 국면·거시·교차자산·뉴스 피처. 아시아 그룹은 미국 데이터를 하루 늦춘다(같은 날 미국 종가는 아시아 장 마감 뒤)."""
    lag = 1 if g in ASIA else 0
    def ms(sym):
        return macro[sym].shift(lag) if sym in US_MACRO or sym in ("DX-Y.NYB",) else macro[sym]
    R = {}
    ix = macro[INDEX[g]]
    if g in ASIA:
        ix = macro[INDEX[g]]   # 자기 지수는 같은 날 종가(이미 마감)
    ixr = ix.pct_change(fill_method=None)
    R["ix_r5"], R["ix_r20"], R["ix_r60"] = ix / ix.shift(5) - 1, ix / ix.shift(20) - 1, ix / ix.shift(60) - 1
    R["ix_vol20"] = ixr.rolling(20, min_periods=10).std() * math.sqrt(252)
    R["ix_ma200"] = ix / ix.rolling(200, min_periods=100).mean() - 1
    R["ix_dd"] = ix / ix.rolling(252, min_periods=60).max() - 1
    vix = ms("^VIX")
    R["vix"], R["vix_d5"] = vix, vix - vix.shift(5)
    R["vix_z"] = (vix - vix.rolling(250, min_periods=60).mean()) / vix.rolling(250, min_periods=60).std()
    tnx, irx = ms("^TNX"), ms("^IRX")
    R["tnx"], R["tnx_d20"], R["curve"] = tnx, tnx - tnx.shift(20), tnx - irx
    for k, s in (("dxy", "DX-Y.NYB"), ("oil", "CL=F"), ("gold", "GC=F"), ("copper", "HG=F"), ("sox", "^SOX"), ("eem", "EEM")):
        x = ms(s)
        R[k + "_r20"] = x / x.shift(20) - 1
    R["credit_r20"] = (ms("HYG") / ms("LQD")).pct_change(20, fill_method=None)
    R["spx_r5"] = ms("^GSPC") / ms("^GSPC").shift(5) - 1
    fx = macro[FX[g]] if g in ASIA else ms(FX[g])
    R["fx_r5"], R["fx_r20"] = fx / fx.shift(5) - 1, fx / fx.shift(20) - 1
    if g in ASIA:   # 아시아 주변 지수(같은 날 이미 마감된 것)
        for k, s in (("n225", "^N225"), ("ks11", "^KS11"), ("sse", "000001.SS"), ("hsi", "^HSI")):
            x = macro[s]
            R["asia_" + k + "_r5"] = x / x.shift(5) - 1
    for k, s in news.items():
        R["news_" + k] = s
    return {k: v.reindex(cal) for k, v in R.items()}


def build(fetch=True):
    t0 = time.time()
    u = fd.universe()
    uni = dict(u)
    uni["alt"] = fd.alt_syms()
    if fetch:
        syms = [s for k in uni for s in uni[k]] + fd.MACRO
        for s in syms:
            fd.fetch(s)
        fd.fetch_news()
    rows = []
    meta = {}
    for g in GROUPS:
        cal = load_bars(CAL[g]).index
        # [V33.989] 지수 봉이 끝날을 빠뜨려도(야후 간헐 · 12-24 kr/jp 지수에 12-24 없음 → 그 날 전 종목 탈락) 최근 10일 중 종목 과반이 봉을 가진 날은 달력에 넣는다
        try:
            _cnt = {}
            for _s in uni[g][:60]:
                _b = load_bars(_s)
                if _b is None: continue
                for _d in _b.index[_b.index > cal.max() - pd.Timedelta(days=14)]: _cnt[_d] = _cnt.get(_d, 0) + 1
            _n = max(1, min(60, len(uni[g])))
            _add = [d for d, c in _cnt.items() if c >= 0.5 * _n and d > cal.max() - pd.Timedelta(days=14) and d not in cal]
            if _add: cal = cal.union(pd.DatetimeIndex(_add)); LOG("  %s: 지수에 없는 날 달력 보충 %s" % (g, [str(d.date()) for d in sorted(_add)]))
        except Exception as _e:
            LOG("  달력 보충 실패 %s" % _e)
        cal = cal[cal >= cal.max() - pd.Timedelta(days=int(365 * fd.YEARS))]
        macro = {s: series(s, cal) for s in set(fd.MACRO + ["CL=F", "GC=F", "HG=F"])}
        _miss = [k for k, v in macro.items() if v is None]
        if _miss:
            raise SystemExit("국면 원천을 못 받음(빈 학습 방지): %s" % ",".join(sorted(_miss)))
        news = news_series(cal)
        P = wide(uni[g], cal)
        A = P["a"]
        idx_ret = macro[INDEX[g]].pct_change(fill_method=None)
        F = asset_feats(P, idx_ret)
        R = regime_feats(g, cal, macro, news)
        a = A.ffill(limit=3)
        f5 = (a.shift(-6) / a.shift(-1) - 1)
        f20 = (a.shift(-21) / a.shift(-1) - 1)
        f60 = (a.shift(-61) / a.shift(-1) - 1)   # [uq3] 60일 머리
        ok = A.notna() & (A.ffill().notna())
        stk = pd.DataFrame({"date": np.repeat(cal.values, A.shape[1]), "sym": np.tile(A.columns.values, len(cal))})
        for k, df in F.items():
            stk[k] = df.values.astype(np.float32).ravel()
        stk["f5"], stk["f20"], stk["f60"] = f5.values.ravel(), f20.values.ravel(), f60.values.ravel()
        stk["live"] = ok.values.ravel()
        stk["grp"] = g
        stk = stk[stk["live"] & stk["ret20"].notna()].drop(columns="live")
        if g == "alt":
            stk["is_bond"] = stk["sym"].isin(fd.alt_bonds()).astype(np.float32)
        else:
            stk["is_bond"] = np.float32(0)
        Rdf = pd.DataFrame({k: v.values for k, v in R.items()}, index=cal).astype(np.float32)
        Rdf["date"] = cal.values
        stk = stk.merge(Rdf, on="date", how="left")
        rows.append(stk)
        meta[g] = {"n_sym": int(A.shape[1]), "start": str(cal.min().date()), "end": str(cal.max().date())}
        LOG("  %s: %d종목 %d일 · %d행 (%.0fs)" % (g, A.shape[1], len(cal), len(stk), time.time() - t0))
    df = pd.concat(rows, ignore_index=True)
    stock_cols = list(F.keys())
    V2_FEATS.update(k for k in stock_cols if k not in V1_FEATS)
    reg_cols = sorted(set(c for c in df.columns if c not in stock_cols + ["date", "sym", "grp", "f5", "f20", "f60", "is_bond"]))
    # 그룹·날짜 내 순위(횡단면) — 원값 대신 순위로 시장 간 척도 차이를 없앤다. 몇 개는 원값도 둔다(국면과 상호작용).
    gb = df.groupby(["grp", "date"], sort=False)
    rk = gb[stock_cols].rank(pct=True).astype(np.float32)
    rk.columns = ["rk_" + c for c in stock_cols]
    raw_keep = ["vol20", "ret20", "ret5", "beta120", "ma200", "hi252"]
    df = pd.concat([df[["date", "sym", "grp", "f5", "f20", "f60", "is_bond"] + reg_cols], rk, df[raw_keep].add_prefix("raw_").clip(-5, 5)], axis=1)
    df["n_cs"] = gb["sym"].transform("size").values
    df["y5"] = gb["f5"].rank(pct=True).values
    df["y20"] = gb["f20"].rank(pct=True).values
    df["y60"] = gb["f60"].rank(pct=True).values
    df["yb"] = (df["y5"] + df["y20"]) / 2   # 5·20일 순위 평균 라벨(omni_q Y5_BLEND 와 같은 생각)
    for g in GROUPS:
        df["g_" + g] = (df["grp"] == g).astype(np.float32)
    LOG("데이터 %d행 · 종목피처 %d · 국면피처 %d (%.0fs)" % (len(df), len(stock_cols), len(reg_cols), time.time() - t0))
    return df, meta


V1_ONLY = set(os.environ.get("UQ_V1_ONLY", "kr").split(",")) - {""}   # [umodel2] 단독 모델이 새 피처로 띠 수익을 잃은 그룹(kr)은 v1 피처만
V2_FEATS = set()


def feat_cols(df, pooled=True, news=True, grp=None):
    cols = [c for c in df.columns if c.startswith(("rk_", "raw_")) or c in ("is_bond",)]
    if grp in V1_ONLY:
        cols = [c for c in cols if c[3:] not in V2_FEATS]
    reg = [c for c in df.columns if not c.startswith(("rk_", "raw_", "g_")) and c not in ("is_bond", "date", "sym", "grp", "f5", "f20", "f60", "y5", "y20", "y60", "yb", "n_cs")]
    if not news:
        reg = [c for c in reg if not c.startswith("news_")]
    cols += reg
    if pooled:
        cols += ["g_" + g for g in GROUPS]
    return cols


PARAMS = dict(objective="regression", learning_rate=0.05, num_leaves=63, min_data_in_leaf=500, feature_fraction=0.7,
              bagging_fraction=0.7, bagging_freq=1, lambda_l2=10.0, verbose=-1, num_threads=int(os.environ.get("UQ_THREADS", "2")), seed=7)


SEEDS = [int(x) for x in os.environ.get("UQ_SEEDS", "7,11,23").split(",")]   # [uq3] 관문 판정은 씨앗 3개 평균(같은 자료로도 씨앗마다 lb ±0.02·띠 연도 ±3이 흔들렸다)


def fit(X, y, rounds=300, init=None, params=None, names=None, seed=7):
    p = dict(PARAMS, seed=seed, bagging_seed=seed, feature_fraction_seed=seed, **(params or {}))
    return lgb.train(p, lgb.Dataset(X, y, free_raw_data=True, feature_name=list(names) if names is not None else "auto"), rounds, init_model=init)


# ───────── 평가 ─────────
def metrics(sub, score_col, fcol, h, g):
    """sub: 한 그룹의 시험 구간 행(date, sym, score, f). 날짜 IC · 상위 q 초과 · 승률 · 비용 뺀 H일 회전 포트 · MDD."""
    q = Q[g]
    s = sub[["date", "sym", score_col, fcol]].dropna()
    s = s.assign(f=s[fcol].clip(-0.6, 1.0))
    ics, xs, hits, hitn = [], [], 0, 0
    for d, x in s.groupby("date", sort=True):
        if len(x) < 8:
            continue
        ics.append(x[score_col].rank().corr(x["f"].rank()))
        k = max(1, int(round(len(x) * q)))
        top = x.nlargest(k, score_col)
        med = x["f"].median()
        xs.append(top["f"].mean() - med)
        hits += int((top["f"] > med).sum()); hitn += k
    ics = np.array(ics); xs = np.array(xs)
    # 비중복 H일 회전 포트(동일비중 상위 q · 유니버스 동일비중 대비 초과 · 회전 비용)
    dates = sorted(s["date"].unique())[::h]
    prev, eq, ex_eq, nets, exs = set(), [1.0], [1.0], [], []
    for d in dates:
        x = s[s["date"] == d]
        if len(x) < 8:
            continue
        k = max(1, int(round(len(x) * q)))
        top = set(x.nlargest(k, score_col)["sym"])
        turn = 1.0 if not prev else len(top - prev) / k
        cost = 2 * COST_1W[g] * turn
        pr = x[x["sym"].isin(top)]["f"].mean() - cost
        ex = pr - x["f"].mean()
        nets.append(pr); exs.append(ex)
        eq.append(eq[-1] * (1 + pr)); ex_eq.append(ex_eq[-1] * (1 + ex))
        prev = top
    # 보유 띠(omni_q BAND 와 같은 생각): 상위 q 로 들어가 상위 BAND 밖으로 밀려야 교체 — 회전 비용 억제
    prev, bexs, beq = set(), [], [1.0]
    for d in dates:
        x = s[s["date"] == d]
        if len(x) < 8:
            continue
        k = max(1, int(round(len(x) * q)))
        kb = max(k, int(round(len(x) * BAND)))
        order = list(x.sort_values(score_col, ascending=False)["sym"])
        keep = [z for z in order[:kb] if z in prev]
        new = keep + [z for z in order if z not in keep][: max(0, k - len(keep))]
        top = set(new[:max(k, len(keep))])
        turn = 1.0 if not prev else len(top - prev) / max(1, len(top))
        pr = x[x["sym"].isin(top)]["f"].mean() - 2 * COST_1W[g] * turn
        bexs.append(pr - x["f"].mean()); beq.append(beq[-1] * (1 + pr))
        prev = top
    eq, ex_eq = np.array(eq), np.array(ex_eq)
    per_yr = 252.0 / h
    n = len(nets)
    return {"ic": float(np.nanmean(ics)), "ic_t": float(np.nanmean(ics) / (np.nanstd(ics) + 1e-12) * math.sqrt(len(ics) / h)),
            "top_x_med_%": float(np.mean(xs) * 100), "hit": float(hits / max(1, hitn)),
            "net_ex_ann_%": float((np.prod(1 + np.array(exs)) ** (per_yr / max(1, n)) - 1) * 100) if n else None,
            "net_abs_ann_%": float((eq[-1] ** (per_yr / max(1, n)) - 1) * 100) if n else None,
            "mdd_abs_%": float((eq / np.maximum.accumulate(eq) - 1).min() * 100),
            "mdd_ex_%": float((ex_eq / np.maximum.accumulate(ex_eq) - 1).min() * 100), "n_days": int(len(ics)),
            "band_net_ex_ann_%": float((np.prod(1 + np.array(bexs)) ** (per_yr / max(1, len(bexs))) - 1) * 100) if bexs else None,
            "band_mdd_abs_%": float((np.array(beq) / np.maximum.accumulate(beq) - 1).min() * 100)}


def walk_forward(df, years, variants, sample_every=2):
    """연 단위 퍼지 전진: 시험 연도 Y 직전까지(임베고 EMBARGO 거래일) 학습 → Y 채점."""
    df = df.sort_values(["date", "grp", "sym"], kind="mergesort").reset_index(drop=True)   # [umodel2] 안정 정렬 — 알트 구성 변화가 다른 그룹 학습 행 순서(배깅 표본)를 흔들지 않게
    alld = np.array(sorted(df["date"].unique()))
    tr_days = set(alld[::sample_every])
    oos = []
    for Y in years:
        t0 = time.time()
        ck = os.path.join(HERE, "oos_%s_%d.pkl" % (TAG, Y))
        if os.path.exists(ck) and os.environ.get("UQ_RESUME", "1") == "1":
            oos.append(pd.read_pickle(ck)); continue
        ys, ye = pd.Timestamp("%d-01-01" % Y), pd.Timestamp("%d-01-01" % (Y + 1))
        cut = alld[alld < ys]
        if len(cut) < 400:
            continue
        te = df[(df["date"] >= ys) & (df["date"] < ye)].copy()
        for name, spec in variants.items():
            ycol = spec["y"]
            cut_d = cut[-(65 if ycol == "y60" else EMBARGO)]   # [uq3] 60일 라벨(61거래일)은 임베고 65
            trm = (df["date"] < cut_d) & df["date"].isin(tr_days)
            cols = feat_cols(df, pooled=spec["pooled"], news=spec.get("news", True))
            if spec["pooled"]:
                tr = df[trm & df[ycol].notna()]
                bst = fit_bag(tr[cols].values, tr[ycol].values, spec.get("rounds", 300))
                te[name] = predict_bag(bst, te[cols].values)
            else:
                te[name] = np.nan
                for g in GROUPS:
                    cg = feat_cols(df, pooled=False, news=spec.get("news", True), grp=g)
                    tr = df[trm & (df["grp"] == g) & df[ycol].notna()]
                    mp = {"min_data_in_leaf": 100} if g == "alt" else {}
                    b = fit_bag(tr[cg].values, tr[ycol].values, spec.get("rounds", 300), params=mp)
                    m = te["grp"] == g
                    te.loc[m, name] = predict_bag(b, te.loc[m, cg].values)
        te["mom"] = te["rk_mom12_1"]
        te["rev5"] = 1 - te["rk_ret5"]
        te = te[["date", "sym", "grp", "f5", "f20", "f60"] + list(variants) + ["mom", "rev5"]]
        te.to_pickle(ck)
        oos.append(te)
        LOG("  fold %d: train<%s %d행 · test %d행 (%.0fs)" % (Y, str(pd.Timestamp(cut_d).date()), int(trm.sum()), len(te), time.time() - t0))
    return pd.concat(oos, ignore_index=True)


def report(oos, names):
    res = {}
    for g in GROUPS:
        sub = oos[oos["grp"] == g]
        res[g] = {}
        for nm in names:
            for h, fcol in ((5, "f5"), (20, "f20")):
                if nm.endswith("20") and h == 5 or nm.endswith("5") and h == 20:
                    continue
                res[g]["%s@%d" % (nm, h)] = metrics(sub, nm, fcol, h, g)
    return res


# ★운영 처방(퍼지 전진 v2 결과로 정함 — REPORT.md)★ 5일 머리: 시장마다 통합/단독/평균 · 20일 머리: 전 시장 통합.
#   뉴스 지수(GPR·EPU)는 표본 밖에서 일관되게 돕지 못해 기본 제외(UQ_NEWS=1 로 다시 켠다).
RECIPE5 = {"us": ("pool", "y5"), "kr": ("sep", "yb"), "jp": ("pool", "yb"), "cn": ("sep", "y5"), "alt": ("pool", "y5")}   # [umodel2] jp ens/yb→pool/yb
USE_NEWS = os.environ.get("UQ_NEWS", "0") == "1"


def fit_bag(X, y, rounds=300, params=None, names=None):
    return [fit(X, y, rounds, params=params, names=names, seed=sd) for sd in SEEDS]


def predict_bag(bs, X):
    """씨앗 모델 원예측 합(순위로만 쓰므로 평균과 같다) — score_only.py 와 같은 규칙."""
    return sum(b.predict(X) for b in bs)


def gate_stats(o, g, col, h=5, fcol="f5"):
    """관문 ①(상위 q 동료 중앙값 승률 · 겹침 보정 95% 하한) · ②(연도별 띠 비용후 초과 > 0 비율 ≥ 75%)."""
    sub = o[o["grp"] == g].dropna(subset=[col, fcol])
    hs = []
    for _, x in sub.groupby("date"):
        if len(x) < 8:
            continue
        k = max(1, int(round(len(x) * Q[g])))
        hs.append(float((x.nlargest(k, col)[fcol] > x[fcol].median()).mean()))
    hs = np.array(hs)
    se = hs.std() / math.sqrt(len(hs) / h)
    yrs = [metrics(s_, col, fcol, h, g)["band_net_ex_ann_%"] for _, s_ in sub.groupby(sub["date"].dt.year)]
    pos = sum(1 for v in yrs if v and v > 0)
    lb = hs.mean() - 1.96 * se
    return {"hit": round(float(hs.mean()), 4), "lb": round(float(lb), 4), "t": round(float((hs.mean() - 0.5) / se), 2),
            "yrsPos": pos, "yrs": len(yrs), "g1": bool(lb > 0.5), "g2": bool(pos >= 0.75 * len(yrs)),
            "speak": bool(lb > 0.5 and pos >= 0.75 * len(yrs))}


def _rank(v):
    return pd.Series(v).rank(pct=True).values


def final_models(df):
    cols_p, cols_s = feat_cols(df, True, USE_NEWS), feat_cols(df, False, USE_NEWS)
    M = {"cols_pool": cols_p, "cols_sep": cols_s}
    for g in GROUPS:
        M["cols_sep_" + g] = feat_cols(df, False, USE_NEWS, grp=g)
    for y in ("y5", "yb", "y20"):
        tr = df[df[y].notna()]
        M["pool_" + y] = fit(tr[cols_p].values, tr[y].values, names=cols_p)
    for g in GROUPS:
        kind, y = RECIPE5[g]
        if kind in ("sep", "ens"):
            tr = df[(df["grp"] == g) & df[y].notna()]
            M["sep_%s_%s" % (g, y)] = fit(tr[M["cols_sep_" + g]].values, tr[y].values, params={"min_data_in_leaf": 100} if g == "alt" else None, names=M["cols_sep_" + g])
    return M


def predict5(M, g, x):
    kind, y = RECIPE5[g]
    pp = M["pool_" + y].predict(x[M["cols_pool"]].values) if kind in ("pool", "ens") else None
    ps = M["sep_%s_%s" % (g, y)].predict(x[M["cols_sep_" + g]].values) if kind in ("sep", "ens") else None
    if kind == "pool":
        return pp
    if kind == "sep":
        return ps
    return _rank(pp) + _rank(ps)


def latest_scores(df, M, gates):
    """오늘(그룹별 마지막 날) 점수 — omni_q 업로드 모양(mkt·day·h·q·scores·top·heads.r20·top20·gate)."""
    out = {}
    for g in GROUPS:
        sub = df[df["grp"] == g]
        last = sub["date"].max()
        x = sub[sub["date"] == last]
        r5 = pd.Series(predict5(M, g, x), index=x["sym"].values).rank(pct=True).round(4)
        r20 = pd.Series(M["pool_y20"].predict(x[M["cols_pool"]].values), index=x["sym"].values).rank(pct=True).round(4)
        k = max(1, int(round(len(r5) * Q[g])))
        out[g] = {"mkt": g, "day": str(pd.Timestamp(last).date()), "h": 5, "q": Q[g], "model": "unified-q", "recipe5": "%s/%s" % RECIPE5[g],
                  "n": int(len(r5)), "scores": r5.to_dict(), "top": list(r5.sort_values(ascending=False).index[:k]),
                  "bottom": list(r5.sort_values().index[:k]), "heads": {"r20": r20.to_dict()},
                  "top20": list(r20.sort_values(ascending=False).index[:k]), "gate": gates.get(g, {"speak": False})}
    return out


def _fgroup(n):
    if re.match(r"^(rk_|raw_)?(pb5_|pbf_|pbd_)", n):
        return "매매법 신호"
    return ("종목 순위" if n.startswith("rk_") else "종목 원값" if n.startswith(("raw_", "is_bond")) else "시장" if n.startswith("g_")
            else "매매법 신호" if n.startswith(("pb5_", "pbf_", "pbd_")) else "뉴스" if n.startswith("news_") else "국면")


def model_struct(b, max_trees=240, max_splits=8, names=None):
    """[V33.964] 화면(두뇌관측 구체)용 구조 — /api/omniq-struct 와 같은 모양(feat·gain·split·trees[분기 피처 번호]·nTrees·leaves) + 묶음·상위 피처."""
    names = list(names or b.feature_name())
    gain = b.feature_importance("gain").astype(float)
    split = b.feature_importance("split").astype(int)
    tot = float(gain.sum()) or 1.0
    trees = []
    for t in b.dump_model().get("tree_info", [])[:max_trees]:
        out, st = [], [t.get("tree_structure") or {}]
        while st and len(out) < max_splits:
            nd = st.pop(0)
            if "split_feature" in nd:
                out.append(int(nd["split_feature"]))
                st += [nd.get("left_child") or {}, nd.get("right_child") or {}]
        trees.append(out)
    groups = {}
    for n in names:
        groups[_fgroup(n)] = groups.get(_fgroup(n), 0) + 1
    order = sorted(range(len(names)), key=lambda i: -gain[i])
    return {"feat": names, "gain": [round(float(g / tot), 5) for g in gain], "split": [int(x) for x in split], "trees": trees,
            "nTrees": int(b.num_trees()), "leaves": int(PARAMS["num_leaves"]), "featGroups": groups,
            "featTop": [{"name": names[i], "share": round(float(100 * gain[i] / tot), 2)} for i in order[:20]]}


def main():
    args = sys.argv[1:]
    df, meta = build(fetch="--no-fetch" not in args)
    gates = {}
    gp = os.path.join(HERE, os.environ.get("UQ_GATES", "gates.json"))
    if "--eval" in args:
        global TAG
        TAG = os.environ.get("UQ_TAG", "prod")
        variants = {"pnn5": {"pooled": True, "y": "y5", "news": USE_NEWS}, "snn5": {"pooled": False, "y": "y5", "news": USE_NEWS},
                    "pnnb5": {"pooled": True, "y": "yb", "news": USE_NEWS}, "snnb5": {"pooled": False, "y": "yb", "news": USE_NEWS}}
        o = walk_forward(df, list(range(2020, 2027)), variants)
        for g in GROUPS:
            kind, y = RECIPE5[g]
            a_, b_ = ("pnn5", "snn5") if y == "y5" else ("pnnb5", "snnb5")
            if kind == "ens":
                gg = o.groupby(["grp", "date"])
                o["ens_" + g] = gg[a_].rank(pct=True) + gg[b_].rank(pct=True)
                col = "ens_" + g
            else:
                col = a_ if kind == "pool" else b_
            gates[g] = gate_stats(o, g, col)
        json.dump(gates, open(gp, "w"), indent=1)
        if "--eval-only" in args:
            return
    elif os.path.exists(gp):
        gates = json.load(open(gp))
    M = final_models(df)
    lgb_files = {}
    for k, b in M.items():
        if k.startswith(("pool_", "sep_")):
            fn = "model_%s.txt" % k
            b.save_model(os.path.join(HERE, fn)); lgb_files[k] = fn
    sc = latest_scores(df, M, gates)
    imp = sorted(zip(M["cols_pool"], M["pool_y5"].feature_importance("gain")), key=lambda t: -t[1])[:25]
    struct = model_struct(M["pool_y5"], names=M["cols_pool"])
    json.dump({"trainedAt": int(time.time() * 1000), "recipe5": RECIPE5, "news": USE_NEWS, "models": lgb_files, "struct": struct,
               "featTop": [[n, round(float(v), 1)] for n, v in imp], "markets": sc},
              open(os.path.join(HERE, "scores_latest.json"), "w"), ensure_ascii=False)
    LOG("저장: %s · scores_latest.json · gates=%s" % (", ".join(lgb_files.values()), {g: v.get("speak") for g, v in gates.items()}))


if __name__ == "__main__":
    main()
