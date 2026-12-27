"""[V33.976] 종합 판단 AI 업로드 — score_composite.py 가 만든 composite_latest.json 을 워커 POST /api/uq-composite 로 보낸다(학습키).
워커는 저장(R2 MODELS uq/composite.json · 화면 요약 PUB)만 하고 채점은 하지 않는다(Cloudflare CPU 0)."""
import json, os, sys
import requests
HERE = os.path.dirname(os.path.abspath(__file__))
j = json.load(open(os.path.join(HERE, "composite_latest.json")))
rec = json.load(open(os.path.join(HERE, "composite_recipe.json")))
body = {"model": j.get("model"), "scoredAt": j.get("scoredAt"), "markets": j.get("markets") or {}, "pb": rec.get("pb_stats"), "shadow": j.get("shadow")}
for g, m in body["markets"].items():
    print("  ·", g, m.get("day"), m.get("policy"), "x%s" % m.get("exposure"), "top:", ",".join(b["s"] for b in (m.get("buy") or [])[:5]))
r = requests.post(os.environ["BASE_URL"].rstrip("/") + "/api/uq-composite", json=body, headers={"x-train-key": os.environ["TRAIN_KEY"]}, timeout=60)
print("업로드:", r.status_code, r.text[:300])
sys.exit(0 if r.status_code == 200 else 1)
