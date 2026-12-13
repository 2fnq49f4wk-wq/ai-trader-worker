"""[V33.965] 종목 뉴스 헤드라인 일일 수집(NLP 학습용 이력 쌓기) — 사용자 "뉴스도 분석하게".
네이버(한국)·야후 RSS(미·일·중)는 과거를 1~2년치만 줘서 표본 밖 시험을 할 수 없다 → 오늘부터 날마다 그날 헤드라인을 쌓는다.
워커 POST /api/uq-news → R2 MODELS uqnews/<날짜>.json(하루 1행). 1년쯤 쌓이면 감성 점수 피처를 시점 정합으로 시험한다.
GitHub Actions 에서만 돈다(워커 CPU 0)."""
import json, os, sys, time, re, html, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import requests
HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "Mozilla/5.0"}
N = {"us": 200, "kr": 150, "jp": 150, "cn": 150}


def kr(sym):
    code = sym.split(".")[0]
    try:
        j = requests.get("https://m.stock.naver.com/api/news/stock/%s?pageSize=20&page=1" % code, headers=UA, timeout=15).json()
        out = []
        for grp in j or []:
            for it in grp.get("items") or []:
                out.append({"t": it.get("datetime"), "h": html.unescape(it.get("title") or "")[:200], "src": it.get("officeName") or ""})
        return out
    except Exception:
        return []


def rss(sym):
    try:
        x = requests.get("https://feeds.finance.yahoo.com/rss/2.0/headline?s=%s&region=US&lang=en-US" % urllib.parse.quote(sym), headers=UA, timeout=15).text
        out = []
        for it in re.findall(r"<item>(.*?)</item>", x, re.S)[:20]:
            t = re.search(r"<title>(.*?)</title>", it, re.S); d = re.search(r"<pubDate>(.*?)</pubDate>", it, re.S)
            if t:
                out.append({"t": d.group(1).strip() if d else "", "h": html.unescape(re.sub(r"<!\[CDATA\[|\]\]>", "", t.group(1))).strip()[:200]})
        return out
    except Exception:
        return []


def main():
    u = json.load(open(os.path.join(HERE, "universe.json")))
    jobs = [(g, s) for g in N for s in u[g][:N[g]]]
    res = {}
    def one(gs):
        g, s = gs
        time.sleep(0.2)
        return g, s, (kr(s) if g == "kr" else rss(s))
    with ThreadPoolExecutor(6) as ex:
        for g, s, items in ex.map(one, jobs):
            if items:
                res.setdefault(g, {})[s] = items
    day = time.strftime("%Y-%m-%d", time.gmtime())
    n = sum(len(v) for g in res for v in res[g].values())
    print("헤드라인 %d건 · 종목 %d" % (n, sum(len(res[g]) for g in res)), {g: len(res[g]) for g in res})
    json.dump({"day": day, "news": res}, open(os.path.join(HERE, "news_today.json"), "w"), ensure_ascii=False)   # [V33.970] 감성 단계 입력
    r = requests.post(os.environ["BASE_URL"].rstrip("/") + "/api/uq-news", json={"day": day, "at": int(time.time() * 1000), "news": res},
                      headers={"x-train-key": os.environ["TRAIN_KEY"]}, timeout=60)
    print("업로드:", r.status_code, r.text[:200])


if __name__ == "__main__":
    main()
