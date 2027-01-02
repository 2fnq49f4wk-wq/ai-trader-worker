from common import *
import newsig2 as N2
Q2=Q69+"r2/"; SP1=spec
def spec(p):
    if p in N2.META: h,f=N2.META[p]; return f,h
    return SP1(p)
def lock2(tag):
    if tag in("o2016","full") and not os.path.exists(Q2+"LOCK_%s.sha"%tag): raise SystemExit("2차 확인 잠금 "+tag)
def sig2(g,tag,p=None):
    fp=Q2+"cache/N_%s_%s.pkl"%(tag,g); p=p or panel_of(g,tag)
    if not os.path.exists(fp):
        S=N2.signals({k:v for k,v in p["D"].items() if k!="_ind"},g,p["ix"],p["age"],p["liq"],None); pickle.dump({k:np.packbits(v&p["live"],axis=0) for k,v in S.items()},open(fp,"wb"))
    return {k:np.unpackbits(v,axis=0,count=len(p["cal"])).astype(bool) for k,v in pickle.load(open(fp,"rb")).items()}
def market2(g,tag): lock2(tag); s=market(g,tag); s.S.update(sig2(g,tag,s.p)); return s
def measure(g,tag,ids):
    s=market2(g,tag); R={}
    for p in ids: f,H=spec(p); x=run(s,s.S[p],filt(s,f),H,f); R[tag,p]=one(x)|dict(reg={int(r):one(y) for r,y in x.groupby("reg")} if len(x) else {})
    return R
