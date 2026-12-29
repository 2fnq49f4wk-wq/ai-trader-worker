"""Download 10y daily bars from Yahoo chart API into raw/<sym>.json (cache, paced). No Cloudflare."""
import json, os, sys, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw"); os.makedirs(RAW, exist_ok=True)
# [V33.1032] ★전 종목 채점★(사용자 12-29 "채점 상한 없애라 · 사이트 종목 수와 일치") — 종전: 시총 앞 200/150 만. universe.json = 사이트 명단(check-composite 가 대조).
#   YEARS: 채점은 6년이면 피처가 10년과 같다(가장 긴 피처 = 5년 계절성 · 4년이면 점수가 최대 0.13 달라졌다). 학습은 UQ_YEARS=10. MIN_BARS: ret20 이 생기는 21봉부터 채점.
MIN_BARS = int(os.environ.get("UQ_MIN_BARS", "21"))
YEARS = float(os.environ.get("UQ_YEARS", "6"))
LOT_CASH = {"jp": 10_000_000 / 12, "cn": 1_000_000 / 12}   # 100주 단위 시장: 한 종목 예산(시작 자본 ÷ 12)으로 100주를 못 사면(마오타이 등) 목록에서 빼고 다음 순위로 채운다 — 종전엔 그 자리가 현금으로 남았다
BUY_BARS = 120   # 사려면 상장 120거래일(약 6달). [V33.1033] 과거 검증: 60~119일 종목은 뽑힌 뒤 20일 초과 미국 −6.8%[−11.5, −2.1] · 한국 −3.2%[−7.2, +0.9]. 기준을 300일보다 낮춰 더 번다는 증거는 없다(사용자 요청으로 300 → 120)
ALT_CM = ["GC=F","SI=F","PL=F","HG=F","CL=F","BZ=F","NG=F","ALI=F","ZW=F","ZC=F","ZS=F","KC=F"]
ALT_BD = ["TLT","IEF","SHY","GOVT","148070.KS","114260.KS","152380.KS"]
# [umodel2] 원자재: 월물 교체 갭이 있는 연속선물(GC=F …) 대신 교체 갭 없는 ETF(8년 이상 상장) · 채권 ETF 확대.
ALT_CM_ETF = ["GLD","SLV","PPLT","PALL","CPER","DBB","USO","BNO","UNG","DBA","WEAT","CORN","SOYB","CANE"]
ALT_BD_X = ["TIP","LQD","HYG","EMB","BND","AGG","MUB","BNDX","JNK"]
ALT_MODE = os.environ.get("UQ_ALT", "etf")
def alt_bonds():
    return ALT_BD + (ALT_BD_X if ALT_MODE in ("etf", "fut_bx") else [])
def alt_syms():
    cm = ALT_CM_ETF if ALT_MODE in ("etf", "etf_nobx") else ALT_CM
    return cm + alt_bonds()
MACRO = ["^GSPC","^KS11","^N225","000001.SS","^VIX","^TNX","^IRX","^FVX","DX-Y.NYB","KRW=X","JPY=X","CNY=X","^KQ11","^HSI","^SOX","HYG","LQD","EEM","CL=F","GC=F","HG=F"]   # [V33.966] 유가·금·구리 선물은 국면 피처(학습기 build 의 macro) — ETF 모드에서도 받는다(첫 v2 GHA 회차가 None 으로 죽음)
def universe():
    u = json.load(open(os.path.join(HERE, "universe.json")))
    return {k: u[k] + u.get("etf_" + k, []) for k in ("us", "kr", "jp", "cn")}
def no_buy(bars):
    """점수는 내지만 사지 않는 종목 = ETF(주식으로 배운 모델 — 인버스 SPXU·SH 가 17·20위로 올라왔다) · 상장 120거래일 미만 · 100주를 못 사는 종목. bars(종목) → 일봉 표"""
    u = json.load(open(os.path.join(HERE, "universe.json"))); out = set(u.get("etf_us", []) + u.get("etf_kr", []))
    for g in ("us", "kr", "jp", "cn"):
        for s in u[g]:
            b = bars(s)
            if b is not None and (len(b) < BUY_BARS or (g in LOT_CASH and len(b) and float(b["c"].iloc[-1]) * 100 > LOT_CASH[g])): out.add(s)
    return out
def fetch(sym, rng="10y", max_age_h=20):
    fp = os.path.join(RAW, sym.replace("^", "_").replace("=", "-") + ".json")
    if os.path.exists(fp) and time.time() - os.path.getmtime(fp) < max_age_h * 3600:
        return fp
    url = "https://query2.finance.yahoo.com/v8/finance/chart/%s?range=%s&interval=1d" % (urllib.parse.quote(sym), rng)
    for a in range(4):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30)
            d = json.load(r)["chart"]["result"][0]
            q = d["indicators"]["quote"][0]
            adj = (d["indicators"].get("adjclose") or [{}])[0].get("adjclose")
            out = {"t": d["timestamp"], "o": q["open"], "h": q["high"], "l": q["low"], "c": q["close"], "v": q["volume"], "a": adj,
                   "tz": d["meta"].get("exchangeTimezoneName")}
            json.dump(out, open(fp, "w")); time.sleep(0.15); return fp
        except Exception as e:
            time.sleep(1.5 * (a + 1)); err = e
    print("fail", sym, repr(err)[:80], file=sys.stderr); return None
NEWS = {"gpr_daily.xls": "https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls",
        "epu_daily.csv": "https://www.policyuncertainty.com/media/All_Daily_Policy_Data.csv"}
def fetch_news():
    d = os.path.join(HERE, "raw_news"); os.makedirs(d, exist_ok=True)
    for fn, url in NEWS.items():
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read()
            open(os.path.join(d, fn), "wb").write(b)
        except Exception as e:
            print("news fail", fn, repr(e)[:80], file=sys.stderr)
if __name__ == "__main__":
    fetch_news()
    u = universe(); syms = [s for k in u for s in u[k]] + alt_syms() + MACRO
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(fetch, syms))
    print("ok", sum(r is not None for r in res), "/", len(syms))
