# -*- coding: utf-8 -*-
"""[월간 포트폴리오 · 섀도] ProPicks 식 월간 종목 바구니 — GitHub Actions(무료)에서만 계산한다.

규칙(가격만 · 학습 없음 · 매달 같은 규칙):
  점수 = z(12-1 모멘텀) + z(52주 고점 근접) + z(낮은 변동성)   (시장마다 따로 z)
  - 12-1 모멘텀 = 13개월 전 월말 → 1개월 전 월말 수익(최근 1달 제외)
  - 52주 고점 근접 = 지난 달 월말 종가 / 최근 13개 월말 종가 최고
  - 변동성 = 최근 12개월 월수익 표준편차(낮을수록 +)
  거름: ETF 제외 · 가격(미 $5 · 한 1,000원 이상) · 최근 3개월 평균 거래대금 상위 60%
  바구니: 미국 20 · 한국 15 · 같은 비중(최대 8%) · 기존 보유는 순위 2N 안이면 유지(회전 줄이기)

워커 쪽은 '섀도'(기록만 · 별도 가상 현금 · 실전 장부와 무관)로 다음 거래일 종가에 진입해 매일 평가한다.
같은 규칙으로 일봉 전 기간 월간 백테스트(비용 미 0.10% · 한 0.25% 편도)를 돌려 t·CAGR·최대낙폭을 같이 올린다.
유니버스는 ★지금★ 종목 목록이라 생존편향이 있다 — 결과에 경고 깃발(surv=True)을 단다.

환경: BASE_URL · TRAIN_KEY (omniq_gha.py 와 같다)
  PROPICKS_DRY=1   올리지 않고 결과만 출력(로컬 확인)
  PROPICKS_FORCE=1 같은 달(asof) 이 이미 있어도 다시 올린다
  PROPICKS_LOCAL=<dir>  워커 대신 로컬 야후 월봉 JSON(<dir>/mo/<sym>.json · <dir>/us.txt · kr.txt)으로 시험
  PROPICKS_OUT=<file>   결과 JSON 을 파일로도 남긴다
"""
import datetime as _dt
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

N_PICK = {"us": 20, "kr": 15}
CAP = 0.08
COST = {"us": 0.0010, "kr": 0.0025}          # 편도
MIN_PX = {"us": 5.0, "kr": 1000.0}
LIQ_KEEP = 0.60                               # 거래대금 상위 60%
BENCH = {"us": ("SPY", "^GSPC"), "kr": ("^KS11", "069500.KS")}
VER = 1
# [결합 모델] 같은 바구니 × 시장 노출(나머지 현금) — 지금 실전 AI 의 장점(하락장 현금)을 규칙으로 옮긴 것.
#   노출 e = min(1, 평소 변동성 / 최근 63일 지수 변동성) × (지수 > 200일선 ? 1 : 0.3)
#   평소 변동성 = 그 달까지 월말마다 잰 63일 변동성의 중앙값(앞날 자료 안 씀) · 미·한 같은 규칙(시장별로 맞추지 않음)
#   근거(2013~2026 월간 · 비용 포함 · 생존편향): 한 최대낙폭 −43% → −22% · 2026 7~11월 −43% → −10% · 샤프 0.48 → 0.57
#   (변수 90조합 중앙값도 100% 개선) — 대가: 상승장 덜 먹음(한 2025 +86% → +29% · CAGR 9.2 → 6.5%).
#   미국은 이득 없음(샤프 1.07 → 0.91 · 90조합 중 0%) — 비교용으로만 같이 기록한다.
EXPO = {"vl": 63, "k": 1.0, "floor": 0.3, "sma": 200}


def log(*a):
    print(*a, flush=True)


# ─────────────────────────── 자료 → 월말 종가 · 월 거래대금 ───────────────────────────
def monthly_from_daily(bd):
    """일봉 {t,c,v} → ({YYYYMM: 월말 종가}, {YYYYMM: 일평균 거래대금})"""
    t, c = bd.get("t") or [], bd.get("c") or []
    v = bd.get("v") or [None] * len(t)
    px, tv, nd = {}, {}, {}
    for i in range(min(len(t), len(c))):
        ci = c[i]
        if not ci or ci <= 0:
            continue
        d = _dt.datetime.fromtimestamp(t[i], _dt.timezone.utc)
        m = d.year * 100 + d.month
        px[m] = float(ci)
        vi = v[i] if i < len(v) else None
        if vi:
            tv[m] = tv.get(m, 0.0) + float(ci) * float(vi)
            nd[m] = nd.get(m, 0) + 1
    return px, {m: tv[m] / nd[m] for m in tv}


def daily_closes(bd):
    """일봉 {t,c} → [(YYYYMM, 종가)] (시간순)"""
    out = []
    for t, c in zip(bd.get("t") or [], bd.get("c") or []):
        if c and c > 0:
            d = _dt.datetime.fromtimestamp(t, _dt.timezone.utc)
            out.append((d.year * 100 + d.month, float(c)))
    return out


def expo_series(dly):
    """[결합 모델] 월말마다 시장 노출 e — 그 달 말까지의 지수 일봉만 쓴다(앞날 자료 없음).
    반환 {YYYYMM: {e, vt, up, rv, med}}"""
    out, rvh = {}, []
    vl, n = EXPO["vl"], len(dly)
    for i in range(n):
        if i + 1 < n and dly[i + 1][0] == dly[i][0]:
            continue                                       # 그 달 마지막 거래일만
        if i + 1 < max(260, EXPO["sma"] + 1):
            continue
        xs = [c for _, c in dly[i + 1 - 260:i + 1]]
        r = [xs[k] / xs[k - 1] - 1 for k in range(len(xs) - vl, len(xs))]
        rv = math.sqrt(sum(x * x for x in r) / len(r) * 252)
        if rv <= 0:
            continue
        rvh.append(rv)
        med = sorted(rvh)[len(rvh) // 2] if len(rvh) % 2 else sum(sorted(rvh)[len(rvh) // 2 - 1:len(rvh) // 2 + 1]) / 2
        vt = min(1.0, EXPO["k"] * med / rv)
        up = xs[-1] > sum(xs[-EXPO["sma"]:]) / EXPO["sma"]
        out[dly[i][0]] = {"e": round(vt * (1.0 if up else EXPO["floor"]), 4), "vt": round(vt, 4), "up": bool(up),
                          "rv": round(rv, 4), "med": round(med, 4)}
    return out


def load_worker(BASE, HDR):
    import requests
    import omni
    r = requests.get(BASE + "/api/omni-bars-index", headers=HDR, timeout=60)
    r.raise_for_status()
    j = r.json()
    ix = (j.get("index") or {}).get("s") or {}
    syms = sorted(set(ix) | set(j.get("universe") or []) | {s for b in BENCH.values() for s in b})
    mkt = {s: ((ix.get(s) or {}).get("m") or ("kr" if s.endswith((".KS", ".KQ")) or s.startswith("^KS") else "us")) for s in syms}
    etf = set(j.get("etf") or [])
    P, L, DLY = {}, {}, {}
    bset = {b for bb in BENCH.values() for b in bb}
    for got in omni._get_bars(BASE, HDR, syms, "1d", log):
        for s, bd in got.items():
            if isinstance(bd, dict):
                P[s], L[s] = monthly_from_daily(bd)
                if s in bset:
                    DLY[s] = daily_closes(bd)
    log("   · 일봉 %d종목 → 월말 종가 · ETF 표 %d · 기준지수 일봉 %s" % (len(P), len(etf), ",".join("%s:%d" % (k, len(v)) for k, v in DLY.items())))
    return P, L, mkt, etf, DLY


def load_local(d):
    P, L, mkt, DLY = {}, {}, {}, {}
    for mk in ("us", "kr"):
        fn = os.path.join(d, mk + ".txt")
        syms = open(fn).read().split() if os.path.exists(fn) else []
        for s in syms + list(BENCH[mk]):
            try:
                j = json.load(open(os.path.join(d, "mo", s + ".json")))["chart"]["result"][0]
                q = j["indicators"]["quote"][0]
                ad = (j["indicators"].get("adjclose") or [{}])[0].get("adjclose") or q["close"]
                bd = {"t": j["timestamp"], "c": ad, "v": [((vv or 0) / 21.0) for vv in (q.get("volume") or [])]}
                # 야후 월봉 타임스탬프는 그 달 첫날(현지 자정 → UTC 전날일 수 있다) — 9시간 밀어 달을 맞춘다
                bd["t"] = [x + 9 * 3600 for x in bd["t"]]
                P[s], L[s] = monthly_from_daily(bd)
                mkt[s] = mk
            except Exception:  # noqa: BLE001
                pass
        for s in BENCH[mk]:   # 기준지수 일봉(있으면): <dir>/d/<sym>.json (야후 1d)
            try:
                j = json.load(open(os.path.join(d, "d", s + ".json")))["chart"]["result"][0]
                q = j["indicators"]["quote"][0]
                ad = (j["indicators"].get("adjclose") or [{}])[0].get("adjclose") or q["close"]
                DLY[s] = daily_closes({"t": [x + 9 * 3600 for x in j["timestamp"]], "c": ad})
            except Exception:  # noqa: BLE001
                pass
    return P, L, mkt, set(), DLY


# ─────────────────────────── 점수 ───────────────────────────
def _z(xs):
    n = len(xs)
    m = sum(xs) / n
    s = math.sqrt(sum((x - m) ** 2 for x in xs) / n) or 1.0
    # 자르지 않는다(연구판과 같게) — ±3 절단을 시험했더니 미국 t 1.56 → 1.03 으로 약해졌다(큰 승자를 깎는다).
    return [(x - m) / s for x in xs]


def mshift(m, k):
    y, mo = divmod(m, 100)
    t = y * 12 + (mo - 1) + k
    return (t // 12) * 100 + (t % 12) + 1


def factors(px, m, mk):
    """월 m 말까지의 13개 월말 종가로 세 요인. 없으면 None."""
    ms = [mshift(m, -12 + k) for k in range(13)]
    if any(x not in px for x in ms):
        return None
    p = [px[x] for x in ms]
    if p[-1] < MIN_PX[mk]:
        return None
    r = [p[k] / p[k - 1] - 1 for k in range(1, 13)]
    mu = sum(r) / 12
    vol = math.sqrt(sum((x - mu) ** 2 for x in r) / 12)
    return {"mom": p[-2] / p[0] - 1, "hi": p[-1] / max(p), "vol": vol}


def rank_month(P, L, syms, m, mk):
    """월 m 말 기준 순위. 반환 (F, score, rank{sym:1..}, n_elig, n_all)"""
    F = {}
    for s in syms:
        f = factors(P[s], m, mk)
        if f:
            liq = [L[s].get(mshift(m, -k)) for k in range(3)]
            liq = [x for x in liq if x]
            f["liq"] = sum(liq) / len(liq) if liq else 0.0
            F[s] = f
    n_all = len(F)
    if not F:
        return {}, {}, {}, 0, 0
    has_liq = sum(1 for f in F.values() if f["liq"] > 0) > 0.5 * len(F)
    if has_liq:
        cut = sorted((f["liq"] for f in F.values()), reverse=True)[max(0, int(len(F) * LIQ_KEEP) - 1)]
        F = {s: f for s, f in F.items() if f["liq"] >= cut}
    ts = list(F)
    if len(ts) < 5:
        return F, {}, {}, len(ts), n_all
    zm, zh, zv = _z([F[s]["mom"] for s in ts]), _z([F[s]["hi"] for s in ts]), _z([-F[s]["vol"] for s in ts])
    sc = {}
    for i, s in enumerate(ts):
        F[s]["zm"], F[s]["zh"], F[s]["zv"] = zm[i], zh[i], zv[i]
        sc[s] = zm[i] + zh[i] + zv[i]
    order = sorted(ts, key=lambda s: -sc[s])
    return F, sc, {s: i + 1 for i, s in enumerate(order)}, len(ts), n_all


def choose(rank, prev, N):
    keep = sorted([s for s in prev if rank.get(s, 10 ** 9) <= 2 * N], key=lambda s: rank[s])[:N]
    add = [s for s in sorted(rank, key=lambda s: rank[s]) if s not in keep][:max(0, N - len(keep))]
    return keep + add, keep, add


# ─────────────────────────── 백테스트(같은 규칙) ───────────────────────────
def _stats(r, b):
    n = len(r)
    if n < 6:
        return None
    eq, pk, dd = 1.0, 1.0, 0.0
    for x in r:
        eq *= 1 + x
        pk = max(pk, eq)
        dd = min(dd, eq / pk - 1)
    beq = 1.0
    for x in b:
        beq *= 1 + x
    ex = [a - c for a, c in zip(r, b)]
    mu = sum(ex) / n
    sd = math.sqrt(sum((x - mu) ** 2 for x in ex) / max(1, n - 1)) or 1e-9
    return {"n": n, "cagr": round(100 * (eq ** (12.0 / n) - 1), 2), "bench": round(100 * (beq ** (12.0 / n) - 1), 2),
            "mdd": round(100 * dd, 2), "t": round(mu / (sd / math.sqrt(n)), 2), "hit": round(100.0 * sum(1 for e in ex if e > 0) / n, 1),
            "exMo": round(100 * mu, 3)}


def backtest(P, L, syms, mk, bench_px, last_m, ex=None):
    N = N_PICK[mk]
    months = sorted({m for s in syms for m in P[s]} & set(bench_px))
    months = [m for m in months if m <= last_m]
    hold, R, B, D = [], [], [], []
    for i in range(12, len(months) - 1):
        m, nx = months[i], months[i + 1]
        if mshift(m, 1) != nx:
            continue
        F, sc, rank, ne, _ = rank_month(P, L, syms, m, mk)
        if ne < 3 * N:
            continue
        picks, _, _ = choose(rank, hold, N)
        if not picks:
            continue
        rets = []
        for s in picks:
            a, b = P[s].get(m), P[s].get(nx)
            rets.append(b / a - 1 if a and b else 0.0)   # 다음 달 값이 없으면 0(자료 공백 · 보수적이지도 낙관적이지도 않게)
        w = min(CAP, 1.0 / N)
        gross = sum(rets) * w
        turn = len(set(picks) - set(hold)) / float(N) if hold else 1.0
        R.append(gross - 2 * COST[mk] * turn)
        B.append(bench_px[nx] / bench_px[m] - 1)
        D.append(nx)
        hold = picks
    if len(R) < 24:
        return {"ok": False, "n": len(R), "surv": True}
    cmb = _combined_bt(R, B, D, mk, ex) if ex else None
    half = len(R) // 2
    yrs = {}
    for d, r, b in zip(D, R, B):
        y = d // 100
        a = yrs.setdefault(y, [1.0, 1.0])
        a[0] *= 1 + r
        a[1] *= 1 + b
    return {"ok": True, "surv": True, "from": "%d-%02d" % divmod(D[0], 100), "to": "%d-%02d" % divmod(D[-1], 100),
            "all": _stats(R, B), "h1": _stats(R[:half], B[:half]), "h2": _stats(R[half:], B[half:]),
            "last36": _stats(R[-36:], B[-36:]), "last12": _stats(R[-12:], B[-12:]),
            "years": [[y, round(100 * (a[0] - 1), 1), round(100 * (a[1] - 1), 1)] for y, a in sorted(yrs.items())][-12:],
            "cost": COST[mk], "N": N, "rule": "top%d band%d eq cap%d%%" % (N, 2 * N, int(CAP * 100)), "cmb": cmb}


def _win(r, D, a, b):
    xs = [x for x, d in zip(r, D) if a <= d <= b]
    return round(100 * (math.prod(1 + x for x in xs) - 1), 1) if xs else None


def _sharpe(r):
    n = len(r)
    mu = sum(r) / n
    sd = math.sqrt(sum((x - mu) ** 2 for x in r) / max(1, n - 1)) or 1e-9
    return round(mu / sd * math.sqrt(12), 2)


def _combined_bt(R, B, D, mk, ex):
    """[결합 모델] 같은 바구니 월수익 × 전달 말 노출 e − 노출 바꾼 만큼 비용. 바구니 단독과 나란히."""
    C, E, pe = [], [], None
    for r, d in zip(R, D):
        e = (ex.get(mshift(d, -1)) or {}).get("e", 1.0)   # 결정 = 전달 말(앞날 자료 없음)
        C.append(e * r - COST[mk] * abs(e - (pe if pe is not None else e)))
        E.append(e)
        pe = e
    half = len(C) // 2
    yrs = {}
    for d, c, r, b in zip(D, C, R, B):
        a = yrs.setdefault(d // 100, [1.0, 1.0, 1.0])
        a[0] *= 1 + c
        a[1] *= 1 + r
        a[2] *= 1 + b
    lastY = D[-1] // 100
    return {"all": _stats(C, B), "h1": _stats(C[:half], B[:half]), "h2": _stats(C[half:], B[half:]), "last12": _stats(C[-12:], B[-12:]),
            "sh": _sharpe(C), "shPP": _sharpe(R), "shB": _sharpe(B), "avgE": round(sum(E) / len(E), 3),
            "recent": {"from": "%d-07" % lastY, "cmb": _win(C, D, lastY * 100 + 7, lastY * 100 + 11),
                       "pp": _win(R, D, lastY * 100 + 7, lastY * 100 + 11), "bench": _win(B, D, lastY * 100 + 7, lastY * 100 + 11)},
            "years": [[y, round(100 * (a[0] - 1), 1), round(100 * (a[1] - 1), 1), round(100 * (a[2] - 1), 1)] for y, a in sorted(yrs.items())][-8:],
            "rule": "e=min(1,med/rv%d)x(sma%d?1:%.1f)" % (EXPO["vl"], EXPO["sma"], EXPO["floor"])}


# ─────────────────────────── 실행 ───────────────────────────
def run():
    BASE = (os.environ.get("BASE_URL") or "").rstrip("/")
    KEY = os.environ.get("TRAIN_KEY") or ""
    HDR = {"x-train-key": KEY}
    DRY = os.environ.get("PROPICKS_DRY") == "1" or not KEY
    FORCE = os.environ.get("PROPICKS_FORCE") == "1"
    LOCAL = os.environ.get("PROPICKS_LOCAL")
    today = _dt.datetime.now(_dt.timezone.utc).date()
    asof = "%d-%02d" % (today.year, today.month)
    form_m = mshift(today.year * 100 + today.month, -1)       # 지난 달 말이 기준(이번 달은 아직 안 끝났다)

    cur = {}
    if BASE:
        try:
            import requests
            g = requests.get(BASE + "/api/propicks", timeout=30)
            if g.ok:
                cur = (g.json() or {}).get("markets") or {}
        except Exception as e:  # noqa: BLE001
            log("   ⚠️ 지금 바구니 못 읽음(처음이면 정상): %s" % e)

    if LOCAL:
        P, L, mkt, etf, DLY = load_local(LOCAL)
    else:
        P, L, mkt, etf, DLY = load_worker(BASE, HDR)

    out = {}
    for mk in ("us", "kr"):
        c0 = cur.get(mk) or {}
        if c0.get("asof") == asof and not FORCE:
            log("   · [%s] %s 바구니가 이미 있다 — 건너뜀(PROPICKS_FORCE=1 이면 다시)" % (mk, asof))
            continue
        bsym = next((b for b in BENCH[mk] if b in P), None)
        syms = [s for s in P if mkt.get(s) == mk and s not in etf and not s.startswith("^") and s not in BENCH[mk]]
        N = N_PICK[mk]
        F, sc, rank, ne, n_all = rank_month(P, L, syms, form_m, mk)
        if ne < 3 * N:
            log("   ⚠️ [%s] 거름 뒤 %d종목 — %d 미만이라 바구니를 만들지 않는다" % (mk, ne, 3 * N))
            continue
        prev = [p.get("s") for p in (c0.get("picks") or []) if p.get("s")]
        picks, keep, add = choose(rank, prev, N)
        w = round(min(CAP, 1.0 / N), 4)
        dsym = next((b for b in BENCH[mk] if len(DLY.get(b) or []) >= 260), None)
        ex = expo_series(DLY[dsym]) if dsym else {}
        bt = backtest(P, L, syms, mk, P.get(bsym) or {}, form_m, ex) if bsym else {"ok": False, "surv": True, "why": "기준지수 없음"}
        cbt = bt.pop("cmb", None) if isinstance(bt, dict) else None
        e_now = ex.get(form_m)
        pay = {
            "ver": VER, "mkt": mk, "asof": asof, "day": today.isoformat(), "formEnd": "%d-%02d" % divmod(form_m, 100),
            "N": N, "band": 2 * N, "cost": COST[mk], "bench": bsym, "nUni": n_all, "nElig": ne,
            "kept": keep, "added": add, "removed": [s for s in prev if s not in picks],
            "turnover": round(len(add) / float(N), 3) if prev else 1.0,
            "picks": [{"s": s, "w": w, "rank": rank[s], "score": round(sc[s], 3),
                       "mom": round(F[s]["mom"], 4), "hi": round(F[s]["hi"], 4), "vol": round(F[s]["vol"], 4),
                       "zm": round(F[s]["zm"], 2), "zh": round(F[s]["zh"], 2), "zv": round(F[s]["zv"], 2)} for s in picks],
            "bt": bt, "surv": True, "force": FORCE,
        }
        if e_now:   # [결합 모델] 지난 달 말 기준 노출 — 지수 일봉이 없으면 결합은 이번 달 쉰다(바구니는 그대로)
            pay["cmb"] = dict(e_now, ver=1, idx=dsym, floor=EXPO["floor"], vl=EXPO["vl"], sma=EXPO["sma"], bt=cbt)
            log("   · [%s] 결합 노출 %.0f%% (변동성 몫 %.0f%% · 200일선 %s · 63일 변동성 %.1f%% / 평소 %.1f%%)" % (
                mk, 100 * e_now["e"], 100 * e_now["vt"], "위" if e_now["up"] else "아래", 100 * e_now["rv"], 100 * e_now["med"]))
            if cbt:
                ca = cbt.get("all") or {}
                log("     결합 백테스트 CAGR %s%% MDD %s%% 샤프 %s (바구니 %s · 지수 %s) · 평균 노출 %s · %s~11월 결합 %s%% / 바구니 %s%% / 지수 %s%%" % (
                    ca.get("cagr"), ca.get("mdd"), cbt["sh"], cbt["shPP"], cbt["shB"], cbt["avgE"], cbt["recent"]["from"],
                    cbt["recent"]["cmb"], cbt["recent"]["pp"], cbt["recent"]["bench"]))
        else:
            log("   ⚠️ [%s] 기준지수 일봉 부족 — 결합 노출 없음(바구니만 올린다)" % mk)
        a = bt.get("all") or {}
        log("   · [%s] %s 바구니 %d (유지 %d · 신규 %d) · 거름 %d/%d · 백테스트 %s~%s CAGR %s%% 기준 %s%% MDD %s%% t %s" % (
            mk, asof, len(picks), len(keep), len(add), ne, n_all, bt.get("from"), bt.get("to"),
            a.get("cagr"), a.get("bench"), a.get("mdd"), a.get("t")))
        log("     상위: " + ", ".join("%s(%d)" % (p["s"], p["rank"]) for p in pay["picks"][:10]))
        out[mk] = pay
        if not DRY and BASE:
            import requests
            r = requests.post(BASE + "/api/propicks", headers=dict(HDR, **{"content-type": "application/json"}),
                              data=json.dumps(pay), timeout=60)
            log("     업로드 %s %s" % (r.status_code, r.text[:200]))
            r.raise_for_status()
        elif DRY:
            log("     (DRY — 올리지 않음)")
    if os.environ.get("PROPICKS_OUT"):
        json.dump(out, open(os.environ["PROPICKS_OUT"], "w"), ensure_ascii=False, indent=1)
    return out


if __name__ == "__main__":
    run()
