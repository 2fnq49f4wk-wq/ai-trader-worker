"""[V33.1005] 운/실력 매일 판정 — 채점(unified-q.yml) 뒤 GitHub Actions 에서 돈다(워커 CPU 는 결과 저장·전달뿐 · 과금 0).
① 워커에서 총자산·체결·지난 상태를 받고 ② 유니버스 밖 체결 종목의 일봉을 보태고 ③ judge.py ④ 결과·상태를 올린다. 실패해도 매매·채점에는 영향이 없다(continue-on-error)."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import requests
HERE = os.path.dirname(os.path.abspath(__file__)); UQ = os.path.join(HERE, "..", "unified_q"); sys.path.insert(0, UQ)
import fetch_data as F
B = os.environ["BASE_URL"].rstrip("/"); H = {"x-train-key": os.environ["TRAIN_KEY"]}; PUB = os.environ.get("PUB_URL", "https://data.lux-inv.com") + "/pub/f/"
p = lambda n: os.path.join(HERE, n)
def get(url, fn, **k):
    r = requests.get(url, timeout=60, **k); r.raise_for_status(); json.dump(r.json(), open(p(fn), "w")); return r.json()
get(B + "/api/ai-perf", "in_perf.json"); tr = get(B + "/api/trades?limit=5000", "in_trades.json")
for g in ("jp", "cn"): get(PUB + "ai_%s.js" % g, "in_%s.json" % g)
s = requests.get(B + "/api/uq-judge?state=1", headers=H, timeout=60); s.raise_for_status()   # 상태를 못 읽으면 덮어쓰지 않게 여기서 멈춘다
json.dump(s.json(), open(p("in_state.json"), "w")); n0 = {g: len(v) for g, v in (s.json().get("ic") or {}).items()}
ban = set(json.load(open(p("recipe.json")))["etf"])
need = sorted({x["symbol"] for x in tr if x["market"] in ("us", "kr")} - set(sum(F.universe().values(), [])) - ban)   # 채점 때 실제로 받은 명단(시장별 상위 N) 밖 — universe.json 전체로 빼면 옛 AI 체결 574건이 계산에서 빠졌다
with ThreadPoolExecutor(4) as ex: ok = sum(r is not None for r in ex.map(lambda s: F.fetch(s, "2y"), need))
for old, new in {"BK": "BNY"}.items():   # 종목코드 변경(BNY 멜론) — 옛 체결의 일봉은 새 코드로 받는다
    src = F.fetch(new, "2y") if old in need else None
    if src: open(os.path.join(os.path.dirname(src), old + ".json"), "w").write(open(src).read()); ok += 1
print("유니버스 밖 일봉", ok, "/", len(need), "· 지난 IC 기록", n0)
subprocess.run([sys.executable, p("judge.py"), "--raw", os.path.join(UQ, "raw"), "--universe", os.path.join(UQ, "universe.json"), "--perf", p("in_perf.json"), "--trades", p("in_trades.json"),
                "--asia", p("in_jp.json"), p("in_cn.json"), "--composite", os.path.join(HERE, "..", "composite", "composite_latest.json"), "--state", p("in_state.json"), "--out", p("out.json")], check=True, timeout=600)
out = json.load(open(p("out.json")))
if not any((m.get("live_all") or {}).get("curve") for m in out["markets"].values()): sys.exit("판정 결과가 비었다 — 올리지 않는다")
r = requests.post(B + "/api/uq-judge", json={"out": out, "state": json.load(open(p("in_state.json")))}, headers=H, timeout=60)
print("업로드:", r.status_code, r.text[:200]); sys.exit(0 if r.status_code == 200 else 1)
