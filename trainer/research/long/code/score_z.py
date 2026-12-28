"""봉인 종목 Z 채점 — 딱 한 번. 
python3 score_z.py fetch   자료 받기(이어받기 가능 · 성과는 계산하지 않음). 개발 관문을 넘고 SHA256SUMS 가 맞아야 한다.
python3 score_z.py score   채점. 시작하자마자 Z_RUN.json 을 남기고, 그 파일이 있으면 거부한다.
코드 오류로 결과 없이 멈췄을 때만: score --rerun "이유" (이유와 횟수가 결과에 그대로 남는다. 결과 파일이 있으면 이것도 거부)"""
import hashlib, shutil
from base import *
LOCK, OUT = W + "/Z_RUN.json", W + "/z_result.json"
def sha(p): return hashlib.sha256(open(p, "rb").read()).hexdigest()
def verify():
    for l in open(W + "/SHA256SUMS"):
        h, f = l.split(None, 1)
        if sha(os.path.join(W, f.strip())) != h: raise SystemExit("해시 다름: %s — 채점하지 않는다" % f.strip())
    d = json.load(open(W + "/dev_result.json"))
    if not d["passed"]: raise SystemExit("개발 재현 미달 — Z 를 열지 않는다")
    m = hashlib.sha256(b"".join(open(W + "/models/" + f, "rb").read() for f in sorted(os.listdir(W + "/models")))).hexdigest()
    if m != d["models_sha256"]: raise SystemExit("모델이 개발 재현 때와 다르다")
    return json.load(open(W + "/sealed.json"))
def do_fetch():
    z = verify()["Z"]; os.makedirs(RAWZ, exist_ok=True)
    for s in fd.MACRO + fd.alt_syms() + list(ETF.values()):
        if os.path.exists(fp_of(RAW, s)): shutil.copy(fp_of(RAW, s), fp_of(RAWZ, s))
    bad = fetch_all([s for g in MK for s in z[g]], RAWZ, "2014-01-01"); json.dump(bad, open(W + "/z_missing.json", "w"), ensure_ascii=False, indent=1)
def do_score():
    z = verify(); a = sys.argv; why = a[a.index("--rerun") + 1] if "--rerun" in a else None
    if os.path.exists(OUT): raise SystemExit("이미 채점했다 — 다시 채점하지 않는다")
    runs = []
    if why:
        if not os.path.exists(LOCK): raise SystemExit("이전 실행 기록이 없다")
        runs = json.load(open(LOCK))["runs"] + [dict(at=time.strftime("%FT%TZ", time.gmtime()), why=why)]; json.dump(dict(runs=runs), open(LOCK, "w"), ensure_ascii=False)
    else:
        runs = [dict(at=time.strftime("%FT%TZ", time.gmtime()), why="첫 실행")]
        try: fdn = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError: raise SystemExit("Z_RUN.json 이 있다 — 이미 한 번 실행했다. 거부")
        os.write(fdn, json.dumps(dict(runs=runs), ensure_ascii=False).encode()); os.close(fdn)
    import models, book, judge
    sc = models.score_set({g: z["Z"][g] for g in MK}, RAWZ); B, info = book.run(sc, RAWZ); st = judge.stats(B); cover = {g: (info[g]["n"], len(z["Z"][g])) for g in MK}; g = judge.z_gate(st, cover); ok = all(x[2] for x in g)
    ref = {"비용 2배 V1 대비": judge.stats(book.run(sc, RAWZ, 2.0)[0])["pooled"]["c1_v1"]}      # 참고(판정에 안 씀)
    json.dump(dict(verdict="기준 통과" if ok else "실전 불가", runs=runs, gate=[(a, b, bool(c)) for a, b, c in g], stats=st, info=info, reference=ref, dev=json.load(open(W + "/dev_result.json"))["gate"], missing=json.load(open(W + "/z_missing.json"))), open(OUT, "w"), ensure_ascii=False, indent=1, default=float)
    print(judge.table(g)); print("결론:", "기준 통과" if ok else "실전 불가")
if __name__ == "__main__": {"fetch": do_fetch, "score": do_score}[sys.argv[1]]()
