import sys,numpy as np,pandas as pd; from math import erfc
F="/tmp/claude-0/-home-user-ai-trader-worker/a59f5d5d-4412-5641-aa46-9c6c8ba7fae3/scratchpad/firm"; O={u:pd.read_pickle(F+"/out/ret_%s.pkl"%u) for u in "KUT"}; G=sys.argv[1].split(","); ARM=["A%d"%i for i in range(1,9)]; H=pd.Timestamp("2024-01-01")
def nwt(d,L=5):
    d=np.asarray(d,float); m=d.mean(); x=d-m; n=len(x); s=(x*x).mean()+sum(2*(1-l/(L+1))*(x[l:]*x[:-l]).mean() for l in range(1,L+1)); return m/np.sqrt(s/n)
R=lambda u,g,n,o=None: (sum(O[u]["ret"][(g,n,k)] for k in range(5))/5 if o is None else O[u]["ret"][(g,n,o)])
mdd=lambda r:((1+r).cumprod()/(1+r).cumprod().cummax()-1).min()*100
ann=lambda x:x.mean()*25200
def line(gs,n):
    gs=[g for g in gs if (g,n,0) in O["K"]["ret"]]
    if not gs: return None
    f=lambda us,o=None:pd.DataFrame({(u,g):R(u,g,n,o)-R(u,g,"V1",o) for u in us for g in gs}).fillna(0).mean(axis=1)
    d=f("KUT"); d0=f("KUT",0); b0=pd.DataFrame({(u,g):R(u,g,"V1") for u in "KUT" for g in gs}).fillna(0).mean(axis=1); m=[mdd(R(u,g,n))-mdd(R(u,g,"V1")) for u in "KUT" for g in gs]
    sg=[f(u) for u in "KUT"]; i=[np.nanmean(O[u]["ic"][(g,n+"_solo")][20]) for u in "KUT" for g in gs]; iv=[np.nanmean(O[u]["ic"][(g,"V1")][20]) for u in "KUT" for g in gs]; ib=[np.nanmean(O[u]["ic"][(g,n)][20]) for u in "KUT" for g in gs]
    return d,dict(안=n,초과=ann(d),t=nwt(d),t0=nwt(d0),t20_23=nwt(d[d.index<H]),ex2023=ann(d[d.index<H]),ex2426=ann(d[d.index>=H]),t2426=nwt(d[d.index>=H]),K=ann(sg[0]),U=ann(sg[1]),T=ann(sg[2]),MDD차=mdd(b0+d)-mdd(b0),MDD최악칸=min(m),IC20=np.mean(i),V1IC=np.mean(iv),결합IC=np.mean(ib))
pd.set_option("display.width",250)
D={}
for gs in [[g] for g in G]+([G] if len(G)>1 else []):
    L=[line(gs,n) for n in ARM]; L=[x for x in L if x]; print("==",gs); print(pd.DataFrame([x[1] for x in L]).round(3).to_string(index=False)); D[",".join(gs)]=pd.DataFrame({x[1]["안"]:x[0] for x in L})
X=D[",".join(G)].fillna(0); rng=np.random.default_rng(3); T=len(X); Z=(X-X.mean()).values; ts=np.array([nwt(X[c]) for c in X]); mx=[]
for b in range(1000):
    st=rng.integers(0,T-20,T//20+1); ix=(st[:,None]+np.arange(20)).ravel()[:T]; mx.append(max(nwt(Z[ix,k]) for k in range(Z.shape[1])))
print("보정 p(최대t) ",{c:round(float(np.mean(np.array(mx)>=t)),3) for c,t in zip(X,ts)}," 본페로니",{c:round(min(1,8*erfc(t/2**.5)/2),3) for c,t in zip(X,ts)})
sh=lambda r:r.mean()/r.std()*252**.5
for g in G:
    for n in ["V1"]+ARM:
        if (g,n,0) not in O["K"]["ret"]: continue
        p=[]
        for u in "KUT": z=O[u]["rnd"][g]; r=R(u,g,n); q=[O[u]["ret"][(g,n,k)] for k in range(5)]; p.append((np.mean([(z.mean()<x.mean()).mean() for x in q])*100,np.mean([(z.apply(sh)<sh(x)).mean() for x in q])*100))
        print("무작위 백분위",g,n,"수익/샤프 K %.0f/%.0f U %.0f/%.0f T %.0f/%.0f"%tuple(np.array(p).ravel()))
