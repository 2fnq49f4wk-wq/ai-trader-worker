"""2단계: K 로 재현 확인. python3 run_dev.py  → dev_result.json (관문 통과 여부 포함). models.py train 이 먼저 끝나 있어야 한다."""
import hashlib
from base import *
import book, judge
def leak_check(days=("2021-06-15", "2024-09-10")):
    """특정 날짜 뒤 자료를 지우고 피처를 다시 만들어 그날 행이 같은지. 반환 {날짜: (차이>.01 칸 비율, 최대 차, 종목 수, 종목 수)}"""
    u = known(); df = pd.read_pickle(W + "/data/df_K.pkl"); C = [c for c in sorted(set(R1["features"]) | set(sum(RU["cols"].values(), []))) if c.startswith(("rk_", "raw_", "ix_", "vix", "tnx", "curve", "credit"))]; o = {}
    for d in days:
        t = build(u, RAW, [(None, d)]); a = t[t.date == d].set_index(["grp", "sym"])[C]; b = df[df.date == d].set_index(["grp", "sym"])[C]; i = a.index.intersection(b.index); rc = [c for c in C if c.startswith("rk_")]; a, b = a.loc[i].copy(), b.loc[i].copy()
        for z in (a, b): z[rc] = z[rc].groupby(level=0).rank(pct=True)      # 그날 이력 300일 미만 새 상장주 유무 차이는 미래 정보가 아니므로 공통 종목 안에서 다시 순위
        x = (a - b).abs(); o[d] = (float((x > .01).mean().mean()), float(x.max().max()), len(t[t.date == d]), int((df.date == d).sum()))
    return o
if __name__ == "__main__":
    sc = pd.read_pickle(W + "/scores_K.pkl"); B, info = book.run(sc, RAW); st = judge.stats(B); g = judge.dev_gate(st); lk = leak_check(); g.append(("누수 점검: 뒤 자료를 지워도 피처가 같음(차이 >.01 인 칸 ≤ 2%)", str(lk), all(v[0] <= .02 for v in lk.values()))); ok = all(x[2] for x in g)
    json.dump(dict(passed=bool(ok), at=time.strftime("%FT%TZ", time.gmtime()), gate=[(a, b, bool(c)) for a, b, c in g], stats=st, info=info, models_sha256=hashlib.sha256(b"".join(open(W + "/models/" + f, "rb").read() for f in sorted(os.listdir(W + "/models")))).hexdigest()), open(W + "/dev_result.json", "w"), ensure_ascii=False, indent=1, default=float); print(judge.table(g)); print("개발 재현", "통과 — Z 채점 가능" if ok else "미달 — Z 를 열지 않는다. 결론은 실전 불가")
