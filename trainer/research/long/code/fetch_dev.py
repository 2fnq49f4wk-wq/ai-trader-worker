"""개발 자료 받기: K · 대체자산(통합 학습에 들어감) · 국면 지표 · 비교 지수 · 뉴스 지수. Z 는 절대 받지 않는다."""
from base import *
u = known(); fetch_all(fd.MACRO + list(ETF.values()) + fd.alt_syms() + [s for g in MK for s in u[g]], RAW)
d = W + "/data/raw_news"; os.makedirs(d, exist_ok=True)
for fn, url in fd.NEWS.items():
    if not os.path.exists(d + "/" + fn): open(d + "/" + fn, "wb").write(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=90).read())
