"""[V33.970] 뉴스 감성 결과 업로드 — news_sentiment.py 출력(sent_today.json) → POST /api/uq-news (kind=sent) → R2 uqsent/<날짜>.json.
감성은 지금 매매에 쓰지 않는다(한국 다음날 IC t 0.96 · 신호 없음) — 날마다 쌓아 1년 뒤 표본 밖 시험 · 화면에 종목별 오늘 감성으로 보인다."""
import json, os, sys, time
import requests
HERE = os.path.dirname(os.path.abspath(__file__))
j = json.load(open(os.path.join(HERE, "sent_today.json")))
day = time.strftime("%Y-%m-%d", time.gmtime())
r = requests.post(os.environ["BASE_URL"].rstrip("/") + "/api/uq-news", json={"kind": "sent", "day": day, "at": int(time.time() * 1000), "sent": j.get("sent") or {}, "model": j.get("model")},
                  headers={"x-train-key": os.environ["TRAIN_KEY"]}, timeout=60)
print("감성 업로드:", r.status_code, r.text[:200])
