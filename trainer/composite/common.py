"""[V33.976] 복합 판단 채점 공용 — 경로는 저장소 기준(학습 컨테이너 임시 경로 없음)."""
import os, sys
import pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
U = os.environ.get("UQ_DIR", os.path.join(REPO, "trainer", "unified_q"))
sys.path.insert(0, U); sys.path.append(os.path.join(REPO, "trainer", "modal"))
import train_unified as tu, fetch_data as fd
GROUPS = ("us", "kr", "jp", "cn", "alt")
def universe():
    u = dict(fd.universe()); u["alt"] = fd.alt_syms(); return u
def panel(g, years=10):
    cal = tu.load_bars(tu.CAL[g]).index
    cal = cal[cal >= cal.max() - pd.Timedelta(days=365 * years)]
    return tu.wide(universe()[g], cal)
