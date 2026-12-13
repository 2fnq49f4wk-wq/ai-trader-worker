"""UNIFIED-Q 뉴스 감성 채점기(GitHub Actions CPU · Cloudflare CPU 0).
입력: news_collect 가 R2(uqnews/<날짜>.json)에 쌓는 모양 {"news":{"kr":{"005930.KS":[{"t":"202612121102","h":"..","src":".."}]},"us":{"AAPL":[{"t":"Fri, 11 Dec 2026 23:00:00 +0000","h":".."}]},"jp":..,"cn":..}}
출력: {"model":{..},"at":ms,"sent":{grp:{sym:{day:{"m":평균,"n":건수,"pos":[점수,제목],"neg":[점수,제목]}}}}}
점수 = P(긍정) − P(부정) ∈ [−1, 1]. 같은 제목은 한 번만 채점(야후는 시장 뉴스를 여러 종목에 똑같이 붙인다).
모델: 한국어 snunlp/KR-FinBert-SC · 영어 ProsusAI/finbert · 영어도 한국어도 아닌 제목(일·중 원문) lxyuan/distilbert-base-multilingual-cased-sentiments-student.
날짜: 각 시장 현지 달력일(kr Asia/Seoul · us America/New_York · jp Asia/Tokyo · cn Asia/Shanghai). --cutoff HH 를 주면 그 시각 이후 기사는 다음 날로 넘긴다(장 마감 뒤 기사).
사용: python3 news_sentiment.py IN.json OUT.json [--threads 2] [--cutoff 15] [--int8]"""
import json, os, re, sys, time
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo

MODELS = {"ko": "snunlp/KR-FinBert-SC", "en": "ProsusAI/finbert", "xx": "lxyuan/distilbert-base-multilingual-cased-sentiments-student"}
TZ = {"kr": "Asia/Seoul", "us": "America/New_York", "jp": "Asia/Tokyo", "cn": "Asia/Shanghai"}
HANGUL = re.compile(r"[가-힣]")
CJK = re.compile(r"[぀-ヿ一-鿿]")


def lang(h):
    if HANGUL.search(h):
        return "ko"
    if len(CJK.findall(h)) >= 3:
        return "xx"
    return "en"


def clean(h):
    h = re.sub(r"^\s*[\[【(][^\]】)]{1,12}[\]】)]\s*", "", h)   # [속보]·[그래픽] 같은 머리표
    return re.sub(r"\s+", " ", h).strip()


def local_dt(t, grp):
    tz = ZoneInfo(TZ.get(grp, "UTC"))
    try:
        if re.fullmatch(r"\d{12}", t or ""):          # 네이버: KST 'YYYYMMDDHHMM'
            return datetime.strptime(t, "%Y%m%d%H%M").replace(tzinfo=ZoneInfo("Asia/Seoul")).astimezone(tz)
        return parsedate_to_datetime(t).astimezone(tz)  # RSS RFC-822
    except Exception:
        return None


class Scorer:
    def __init__(self, threads=2, int8=False, maxlen=64, bs=64):
        import torch
        from transformers import AutoTokenizer, AutoModelForSequenceClassification
        torch.set_num_threads(threads)
        self.torch, self.maxlen, self.bs, self.m = torch, maxlen, bs, {}
        self._load = (AutoTokenizer, AutoModelForSequenceClassification, int8)

    def model(self, key):
        if key not in self.m:
            T, M, int8 = self._load
            tok = T.from_pretrained(MODELS[key]); mod = M.from_pretrained(MODELS[key]).eval()
            if int8:
                mod = self.torch.quantization.quantize_dynamic(mod, {self.torch.nn.Linear}, dtype=self.torch.qint8)
            lab = {i: str(v).lower() for i, v in mod.config.id2label.items()}
            pi = [i for i, v in lab.items() if v.startswith("pos")]; ni = [i for i, v in lab.items() if v.startswith("neg")]
            if not pi or not ni:   # 라벨 이름이 LABEL_0.. 인 경우(KR-FinBert-SC: 0 부정 · 1 중립 · 2 긍정)
                ni, pi = [0], [len(lab) - 1]
            self.m[key] = (tok, mod, pi[0], ni[0])
        return self.m[key]

    def score(self, texts, key):
        tok, mod, pi, ni = self.model(key)
        out = []
        with self.torch.inference_mode():
            for i in range(0, len(texts), self.bs):
                b = tok(texts[i:i + self.bs], padding=True, truncation=True, max_length=self.maxlen, return_tensors="pt")
                p = self.torch.softmax(mod(**b).logits, -1)
                out += (p[:, pi] - p[:, ni]).tolist()
        return out


def run(inp, threads=2, int8=False, cutoff=None):
    news = inp.get("news", inp)
    uniq = {}
    for g, d in news.items():
        for s, items in (d or {}).items():
            for it in items or []:
                h = clean(it.get("h") or "")
                if h:
                    uniq.setdefault(h, lang(h))
    sc = Scorer(threads, int8)
    val, t0 = {}, time.time()
    for key in ("ko", "en", "xx"):
        L = [h for h, k in uniq.items() if k == key]
        if L:
            for h, v in zip(L, sc.score(L, key)):
                val[h] = round(float(v), 4)
    secs = time.time() - t0
    out = {}
    for g, d in news.items():
        for s, items in (d or {}).items():
            seen = set()
            for it in items or []:
                h = clean(it.get("h") or "")
                dt = local_dt(it.get("t"), g)
                if not h or dt is None or h in seen:
                    continue
                seen.add(h)
                if cutoff is not None and dt.hour >= cutoff:
                    dt = dt + timedelta(days=1)
                day = dt.strftime("%Y-%m-%d")
                c = out.setdefault(g, {}).setdefault(s, {}).setdefault(day, {"_v": []})
                c["_v"].append((val[h], h))
    for g in out:
        for s in out[g]:
            for day, c in out[g][s].items():
                v = c.pop("_v")
                c["m"] = round(sum(x for x, _ in v) / len(v), 4); c["n"] = len(v)
                hi, lo = max(v), min(v)
                c["pos"] = [hi[0], hi[1][:120]] if hi[0] > 0 else None
                c["neg"] = [lo[0], lo[1][:120]] if lo[0] < 0 else None
    meta = {"models": MODELS, "uniq": len(uniq), "byLang": {k: sum(1 for v in uniq.values() if v == k) for k in ("ko", "en", "xx")},
            "secs": round(secs, 1), "threads": threads, "int8": int8}
    return {"model": meta, "at": int(time.time() * 1000), "sent": out}


def main():
    a = sys.argv[1:]
    if len(a) < 2:
        raise SystemExit(__doc__)
    opt = {a[i]: (a[i + 1] if i + 1 < len(a) and not a[i + 1].startswith("--") else True) for i in range(2, len(a)) if a[i].startswith("--")}
    res = run(json.load(open(a[0])), int(opt.get("--threads", 2)), bool(opt.get("--int8")),
              int(opt["--cutoff"]) if "--cutoff" in opt else None)
    json.dump(res, open(a[1], "w"), ensure_ascii=False)
    print("감성 채점: 제목 %d건(고유) %.1f초 · %s" % (res["model"]["uniq"], res["model"]["secs"], res["model"]["byLang"]))


if __name__ == "__main__":
    main()
