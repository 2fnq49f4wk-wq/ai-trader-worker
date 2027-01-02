"""표시 2024~26 — 뽑기가 잠긴 뒤 한 번. 네 구간 값 모음"""
from c2 import *
g=sys.argv[1]; fp=Q2+"cache/open_%s.pkl"%g
if os.path.exists(fp): raise SystemExit("이미 열었다")
L=json.load(open(Q2+"cache/list2.json")); I=L["entry"]+L["filler"]; R=measure(g,"full",I)
for src in("sel_","c16_"): R.update({k:v for k,v in pickle.load(open(Q2+"cache/%s%s.pkl"%(src,g),"rb")).items() if k[1] in I})
pickle.dump(R,open(fp,"wb"))
