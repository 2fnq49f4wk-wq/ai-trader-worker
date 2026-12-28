"""합성 자료로 책·통계·가격 오류·잠금만 확인(시장 자료 필요 없음). python3 selftest.py"""
import tempfile, subprocess
from base import *
import book, judge
rng = np.random.default_rng(1); T, N = 700, 60; cal = pd.bdate_range("2019-06-03", periods=T); syms = ["S%02d" % i for i in range(N)]; F = lambda x: pd.DataFrame(x, cal, syms)
R = F(rng.normal(0, .01, (T, N))); C = 10 * (1 + R).cumprod(); live = F(np.ones((T, N), bool)); ban = ~live; px = lambda R: dict(R=R, C=C, live=live, ban=ban)
book.bear_days = lambda g: pd.Series(False, cal); E = str(cal[-1].date()); A = lambda S, R, c=1.0, g="jp": book.book5(S, px(R), g, end=E, cost=c)[0]
fwd = R[::-1].rolling(5).sum()[::-1].shift(-2)                     # t+2~t+6 수익 = 살 수 있는 예측
good = A(fwd, R).r.mean() * 252; now = A(R, R).r.mean() * 252; t1 = A(R.shift(-1), R).r.mean() * 252; rnd = A(F(rng.random((T, N))), R).r.mean() * 252
assert good > 1 and abs(now) < .35 and abs(t1) < .35, (good, now, t1)   # 오늘·내일 수익을 알아도(체결 전이라) 이득이 없어야 한다
z = A(F(rng.random((T, N))), R * 0); assert abs((z.r + z.turn * book.COST["jp"]).sum()) < 1e-3, "비용 계산"      # 가격이 안 움직이면 손실 = 회전 x 비용
assert z.inv.iloc[-1] > .5 and z.inv.max() <= 1.0001
q = A(F(np.tile(np.arange(N), (T, 1)) * 1.0), R * 0); assert q.turn.iloc[10:].sum() < .3, "점수가 그대로면 교체도 거의 없어야 한다"
P = {k: C.copy() for k in "ohlca"}; P = {k: v * 200 for k, v in P.items()}; P["v"] = C * 0 + 1; P = {k: v.copy() for k, v in P.items()}
for k in "ohlca": P[k].iloc[300:, 3] = P[k].iloc[300:, 3] / 5; P[k].iloc[400:, 7] *= 1.5
Eu = book.price_errors(P, "us"); Ek = book.price_errors(P, "kr"); Ej = book.price_errors(P, "jp"); assert Eu.values.sum() == 1 and Eu.iloc[300, 3], Eu.values.sum(); assert Ek.iloc[300, 3] and Ek.iloc[400, 7] and Ek.values.sum() == 2 and Ej.iloc[300, 3]
d = rng.normal(.0003, .003, 1700); assert abs(judge.nw(d, 0 + 1) - d.mean() / d.std() * len(d) ** .5) < .4
w = tempfile.mkdtemp(); os.makedirs(w + "/models"); open(w + "/models/x", "w").write("x"); import hashlib
json.dump(dict(passed=True, models_sha256=hashlib.sha256(b"x").hexdigest(), gate=[]), open(w + "/dev_result.json", "w")); json.dump(dict(Z={}), open(w + "/sealed.json", "w")); open(w + "/SHA256SUMS", "w").write(hashlib.sha256(open(w + "/sealed.json", "rb").read()).hexdigest() + "  sealed.json\n")
go = lambda *a: subprocess.run([sys.executable, HERE + "/score_z.py", "score", *a], env=dict(os.environ, LONG_W=w, LUX_REPO=REPO), capture_output=True, text=True).stderr
a, b = go(), go(); assert "KeyError" in a and "이미 한 번 실행" in b, (a[-300:], b[-300:]); c = go("--rerun", "시험"); assert "KeyError" in c and len(json.load(open(w + "/Z_RUN.json"))["runs"]) == 2
open(w + "/z_result.json", "w").write("{}"); assert "이미 채점했다" in go("--rerun", "x"); os.remove(w + "/z_result.json"); json.dump(dict(Z={"a": 1}), open(w + "/sealed.json", "w")); assert "해시 다름" in go("--rerun", "x")
print("합성 시험 통과: 미래를 알 때 연 %+.0f%% · 오늘 %+.0f%% · 내일 %+.0f%% · 무작위 %+.0f%% · 투자 비중 %.2f · 잠금/해시 거부 정상" % (good * 100, now * 100, t1 * 100, rnd * 100, z.inv.mean()))
