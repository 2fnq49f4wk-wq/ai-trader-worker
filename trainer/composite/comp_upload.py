"""[V33.976] 종합 판단 AI 업로드 — score_composite.py 가 만든 composite_latest.json 을 워커 POST /api/uq-composite 로 보낸다(학습키).
워커는 저장(R2 MODELS uq/composite.json · 화면 요약 PUB)만 하고 채점은 하지 않는다(Cloudflare CPU 0)."""
import json, os, sys
import requests
HERE = os.path.dirname(os.path.abspath(__file__))
j = json.load(open(os.path.join(HERE, "composite_latest.json")))
rec = json.load(open(os.path.join(HERE, "composite_recipe.json")))
body = {"model": j.get("model"), "scoredAt": j.get("scoredAt"), "markets": j.get("markets") or {}, "pb": rec.get("pb_stats"), "shadow": j.get("shadow")}
try: body["markets"].update(json.load(open(os.path.join(HERE, "alt_latest.json"))))   # [V33.1056] 원자재 · [V33.1057] 채권 비중. 없으면 워커가 지난 채점을 이어 쓴다
except Exception as e: print("  원자재 채점 없음", repr(e)[:120])
for g, m in body["markets"].items():
    print("  ·", g, m.get("day"), m.get("policy"), "x%s" % m.get("exposure"), "top:", ",".join(b["s"] for b in (m.get("buy") or [])[:5]))
r = requests.post(os.environ["BASE_URL"].rstrip("/") + "/api/uq-composite", json=body, headers={"x-train-key": os.environ["TRAIN_KEY"]}, timeout=60)
print("업로드:", r.status_code, r.text[:300])
sys.exit(0 if r.status_code == 200 else 1)
