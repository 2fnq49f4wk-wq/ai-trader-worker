"""[V33.994] 채점할 때가 됐나 — GitHub 예약은 7~10시간 밀리고, 야후는 현지 자정 무렵(15~18Z) 한국·일본 끝 봉을 비워 준다.
그래서 3시간마다 깨어나, 마감한 지난 거래일 채점이 아직 없는 시장이 있을 때만 채점한다(없으면 몇 초 만에 끝 · 워커엔 CDN 사본 1회 읽기).
휴장일은 건너뛴다(표 = public/lux-topbar.js luxCal · 표에 없는 임시 휴장은 마감 20시간 뒤 그만둔다). 출력: due=1|0 (GITHUB_OUTPUT)."""
import datetime as dt, json, os, re, sys, urllib.request
from zoneinfo import ZoneInfo
CLOSE = {"us": ("America/New_York", 16, 20), "kr": ("Asia/Seoul", 15, 50), "jp": ("Asia/Tokyo", 15, 50), "cn": ("Asia/Shanghai", 15, 20)}
GAP_H, GIVEUP_H = 2.5, 20
def holidays():   # [V33.1047] 12-31 한국·일본 휴장을 '밀린 채점' 으로 보고 전체 채점을 헛돌렸다
    try:
        s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/lux-topbar.js"), encoding="utf8").read(); s = s[s.index("var H={"):s.index("};", s.index("var H={"))]
        return {g: set(re.search(r"\b%s:'([^']*)'" % g, s).group(1).split()) for g in CLOSE}
    except Exception: return {g: set() for g in CLOSE}
HOL = holidays()
def last_close(g, now):
    tz, h, m = CLOSE[g]; x = now.astimezone(ZoneInfo(tz)).replace(hour=h, minute=m, second=0, microsecond=0)
    if x > now: x -= dt.timedelta(days=1)
    while x.weekday() >= 5 or str(x.date()) in HOL[g]: x -= dt.timedelta(days=1)
    return x
def due(j, now):
    at = dt.datetime.fromtimestamp((j.get("scoredAt") or 0) / 1000, dt.timezone.utc); why = []
    for g in CLOSE:
        c = last_close(g, now); day = ((j.get("markets") or {}).get(g) or {}).get("day") or ""
        if day >= str(c.date()): continue
        if at < c: why.append("%s %s<%s" % (g, day, c.date()))                       # 마감 뒤 아직 한 번도 안 함
        elif (now - at).total_seconds() > GAP_H * 3600 and (now - c).total_seconds() < GIVEUP_H * 3600: why.append("%s 재시도 %s<%s" % (g, day, c.date()))   # 했는데 원천이 비었다
    return why
if __name__ == "__main__":
    try:
        r = urllib.request.Request("https://data.lux-inv.com/pub/f/uq_comp.js", headers={"User-Agent": "Mozilla/5.0"}); why = due(json.load(urllib.request.urlopen(r, timeout=20)), dt.datetime.now(dt.timezone.utc))
    except Exception as e: why = ["상태 못 읽음 " + repr(e)[:80]]   # 모르면 채점한다(옛 날짜로 덮지는 않는다)
    print("채점 필요:" if why else "최신 — 건너뜀", " · ".join(why))
    if os.environ.get("GITHUB_OUTPUT"): open(os.environ["GITHUB_OUTPUT"], "a").write("due=%d\n" % bool(why))
