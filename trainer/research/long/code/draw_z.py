"""봉인 종목 Z 뽑기 (PLAN 1절). python3 draw_z.py <저장소> <작업폴더>  · 2019년 일봉만 요청한다 · 이미 sealed.json 이 있으면 거부."""
import csv, glob, hashlib, io, json, os, re, subprocess, sys, time, urllib.parse, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pandas as pd
REPO, W = sys.argv[1], sys.argv[2]; SEED = 20261228; TARGET = 300; MK = ("us", "kr", "jp", "cn")
TURN = {"us": 1e7, "kr": 2e9, "jp": 2e8, "cn": 5e7}; MIN_DAYS = 225
P1, P2 = 1546300800, 1577836800   # 2019-01-01 ~ 2020-01-01 UTC
UA = {"User-Agent": "Mozilla/5.0"}
def get(u, t=40): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t).read()
def pop_us():
    ok = re.compile(r"common stock|common share|ordinary share|class [abc]\b", re.I)
    no = re.compile(r"deposit[ao]ry|preferred|preference|warrant|\bunits?\b|\brights?\b|\bfund\b|\betn\b|notes|acquisition|blank check|%|\bspac\b|debenture", re.I); out = set()
    for f, sy in (("nasdaqlisted", "Symbol"), ("otherlisted", "ACT Symbol")):
        d = pd.read_csv(io.BytesIO(get("https://www.nasdaqtrader.com/dynamic/SymDir/%s.txt" % f)), sep="|", dtype=str, keep_default_na=False)
        for _, r in d.iterrows():
            n = r["Security Name"]
            if r["Test Issue"] == "N" and r["ETF"] != "Y" and re.fullmatch(r"[A-Z]{1,5}", r[sy]) and ok.search(n) and not no.search(n): out.add(r[sy])
    return out
def pop_kr():
    out = set()
    for m, sx in (("KOSPI", ".KS"), ("KOSDAQ", ".KQ")):
        for p in range(1, 60):
            d = json.loads(get("https://m.stock.naver.com/api/stocks/marketValue/%s?page=%d&pageSize=100" % (m, p))); time.sleep(.3)
            for r in d["stocks"]:
                if r["stockEndType"] == "stock" and re.fullmatch(r"\d{5}0", r["itemCode"]) and "스팩" not in r["stockName"]: out.add(r["itemCode"] + sx)
            if p * 100 >= d["totalCount"]: break
    return out
def pop_jp():
    d = pd.read_excel(io.BytesIO(get("https://www.jpx.co.jp/markets/statistics-equities/misc/tvdivq0000001vg2-att/data_j.xlsx")), dtype=str)
    seg = d["市場・商品区分"].fillna(""); d = d[seg.str.contains("内国株式") & seg.str.contains("プライム|スタンダード|グロース")]
    return {c.strip() + ".T" for c in d["コード"] if re.fullmatch(r"[0-9][0-9A-Z]{3}", c.strip())}
def pop_cn():
    out = set()
    for p in range(1, 60):
        t = get("https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?page=%d&num=100&sort=symbol&asc=1&node=sh_a" % p).decode("gbk", "ignore"); time.sleep(.6)
        d = json.loads(t) if t.strip() not in ("", "null") else []
        if not d: break
        out |= {r["code"] + ".SS" for r in d if re.fullmatch(r"6\d{5}", r["code"])}
    return out
def seen(cands_us):
    u = json.load(open(REPO + "/trainer/unified_q/universe.json")); S = set(sum(u.values(), [])); A = re.compile(rb"(?<![0-9A-Za-z])(\d{6}\.(?:KS|KQ|SS|SZ)|[0-9][0-9A-Z]{3}\.T)(?![0-9A-Za-z])"); Q = re.compile(rb"[\"']([A-Z]{1,5})[\"']"); q = set()
    blobs = [open(os.path.join(REPO, f), "rb").read() for f in subprocess.run(["git", "-C", REPO, "ls-files"], capture_output=True, text=True).stdout.split("\n") if os.path.isfile(os.path.join(REPO, f))]
    blobs.append(subprocess.run(["git", "-C", REPO, "log", "-p", "--all", "--no-color"], capture_output=True).stdout)
    for b in blobs: S |= {m.decode() for m in A.findall(b)}; q |= {m.decode() for m in Q.findall(b)}
    x = os.path.join(W, "data", "_asia_seen.json")   # 대화 기록에서 뽑은 티커(있으면)
    if os.path.exists(x): S |= set(json.load(open(x)))
    code = {s[:6] for s in S if s.endswith((".KS", ".KQ"))}   # 거래소 이전(.KQ→.KS) 종목도 같은 회사
    return S | (q & cands_us) | {c + x for c in code for x in (".KS", ".KQ")}
STOP = [0]
def bars19(s):
    if STOP[0] >= 5: raise SystemExit("야후 막힘 — 멈춤")
    u = "https://query2.finance.yahoo.com/v8/finance/chart/%s?period1=%d&period2=%d&interval=1d" % (urllib.parse.quote(s), P1, P2)
    for a in range(3):
        try:
            r = json.loads(get(u, 30))["chart"]["result"][0]; STOP[0] = 0; time.sleep(.35); q = r["indicators"]["quote"][0]; t = r.get("timestamp") or []
            c = np.array([x or np.nan for x in q.get("close", [])], float); v = np.array([x or np.nan for x in q.get("volume", [])], float); d = c * v
            first = r["meta"].get("firstTradeDate"); n = int(np.isfinite(d).sum()); return n, float(np.nanmedian(d)) if n else 0.0, first
        except urllib.error.HTTPError as e:
            if e.code in (400, 404, 422): time.sleep(.35); return 0, 0.0, None   # 400 = 그 기간 자료 없음(상장 전)
            if e.code in (401, 403, 429): STOP[0] += 1
            time.sleep(5 * (a + 1))
        except (KeyError, TypeError, IndexError): return 0, 0.0, None
        except Exception: time.sleep(3 * (a + 1))
    return -1, 0.0, None
def main():
    out = os.path.join(W, "sealed.json")
    if os.path.exists(out): raise SystemExit("sealed.json 이 이미 있다 — 다시 뽑지 않는다")
    P = {"us": pop_us(), "kr": pop_kr(), "jp": pop_jp(), "cn": pop_cn()}; S = seen(P["us"]); Z = {}; info = {}; rows = []
    for i, g in enumerate(MK):
        c = sorted(P[g] - S); o = [c[j] for j in np.random.default_rng(SEED + i).permutation(len(c))]; z = []; why = {}
        with ThreadPoolExecutor(3) as ex:
            for b in range(0, len(o), 30):
                for s, (n, t, f) in zip(o[b:b + 30], ex.map(bars19, o[b:b + 30])):
                    if len(z) >= TARGET: break
                    r = "요청 실패" if n < 0 else "자료 없음" if n == 0 else "2019 거래일 부족" if n < MIN_DAYS else "2018-12 이후 상장" if not f or f > 1543622400 else "거래대금 부족" if t < TURN[g] else "통과"
                    why[r] = why.get(r, 0) + 1; rows.append((g, s, n, round(t), r))
                    if r == "통과": z.append(s)
                if len(z) >= TARGET: break
        Z[g] = z; info[g] = dict(population=len(P[g]), excluded_seen=len(P[g] & S), candidates=len(c), candidates_sha256=hashlib.sha256("\n".join(c).encode()).hexdigest(), checked=sum(why.values()), result=why, drawn=len(z)); print(g, info[g], flush=True)
    with open(os.path.join(W, "z_walk.csv"), "w", newline="") as f: w = csv.writer(f); w.writerow(("market", "symbol", "days2019", "median_turnover_2019", "result")); w.writerows(rows)
    json.dump(dict(note="봉인 종목 Z — 채점 전에 2020년 이후 값을 보지 말 것 · 바꾸거나 채워 넣지 말 것", seed=SEED, drawn_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), rule=dict(turnover_median_2019=TURN, min_days_2019=MIN_DAYS, listed_before="2018-12-01"), info=info, Z=Z), open(out, "w"), ensure_ascii=False, indent=1)
main()
