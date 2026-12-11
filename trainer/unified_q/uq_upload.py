"""[V33.962] UNIFIED-Q 업로드 — train_unified.py 가 만든 scores_latest.json 을 워커 POST /api/unified-q 로 보낸다(학습키).
워커는 저장(R2 MODELS uq/all.json · 화면 요약 PUB pub/f/uq.js)만 하고 학습·채점은 하지 않는다(Cloudflare CPU 0)."""
import json, os, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
j = json.load(open(os.path.join(HERE, "scores_latest.json")))
body = {"trainedAt": j.get("trainedAt"), "recipe5": j.get("recipe5"), "news": j.get("news"), "featTop": (j.get("featTop") or [])[:25], "markets": j.get("markets") or {}}
for g, m in body["markets"].items():
    print("  ·", g, m.get("day"), "n=%s" % m.get("n"), "speak=%s" % (m.get("gate") or {}).get("speak"), "top:", ",".join((m.get("top") or [])[:5]))
req = urllib.request.Request(os.environ["BASE_URL"].rstrip("/") + "/api/unified-q", data=json.dumps(body).encode(), method="POST",
                             headers={"content-type": "application/json", "x-train-key": os.environ["TRAIN_KEY"]})
r = urllib.request.urlopen(req, timeout=60)
print("업로드:", r.status, r.read()[:300].decode("utf-8", "replace"))
sys.exit(0 if r.status == 200 else 1)
