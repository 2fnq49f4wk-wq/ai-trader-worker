"""Download 10y daily bars from Yahoo chart API into raw/<sym>.json (cache, paced). No Cloudflare."""
import json, os, sys, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw"); os.makedirs(RAW, exist_ok=True)
N = {"us": 200, "kr": 150, "jp": 150, "cn": 150}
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
    return {k: u[k][:N[k]] for k in N}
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
