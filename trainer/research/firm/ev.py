"""한 묶음(PSU) 평가: 기준·후보 일수익(시장×안×밀기) + IC + 무작위 500 → out/ret_<U>.pkl"""
import sys,os,fs,port,bt,numpy as np,pandas as pd; from fs import F; G=sys.argv[1].split(","); U=port.U; rk=port.rk
only=sys.argv[2].split(",") if len(sys.argv)>2 else None; fp=F+"/out/ret_%s.pkl"%U; O=pd.read_pickle(fp) if os.path.exists(fp) else dict(ret={},ic={},to={},rnd={})
for g in G:
    Q=pd.read_pickle(F+"/sig_%s.pkl"%g); A,C,R,ix=bt.prices(g); v=rk(port.V1(g).reindex(columns=A.columns).loc["2019-12-15":]); a5=A.ffill(limit=3); FW={h:a5.shift(-h-1)/a5.shift(-1)-1 for h in(5,20)}
    def do(n,s):
        for off in range(5): r,t=fs.book(g,s,off); O["ret"][(g,n,off)]=r; O["to"][(g,n,off)]=t.sum()/(len(t)/252)
        O["ic"][(g,n)]={h:s.corrwith(FW[h].reindex(s.index),axis=1,method="spearman") for h in FW}
    if not only: do("V1",v)
    for n,s in Q["sig"].items():
        if only and n not in only: continue
        s=pd.DataFrame(s,Q["cal"],Q["syms"]).reindex(index=v.index,columns=v.columns); q=rk(s); O["ic"][(g,n+"_solo")]={h:q.corrwith(FW[h].reindex(q.index),axis=1,method="spearman") for h in FW}; do(n,rk(v+q.fillna(.5)).where(v.notna()))
    if not only:
        rng=np.random.default_rng(11); tgt=O["to"][(g,"V1",0)]; best=None
        def rs(phi,m):
            z=np.empty(v.shape); z[0]=rng.standard_normal(v.shape[1]); e=(1-phi*phi)**.5
            for i in range(1,len(z)): z[i]=phi*z[i-1]+e*rng.standard_normal(v.shape[1])
            return pd.DataFrame(z,v.index,v.columns).where(v.notna())
        ph=min((abs(np.mean([fs.book(g,rs(p,0))[1].mean()*252 for _ in range(3)])-tgt),p) for p in(.5,.8,.9,.95,.97,.98,.99,.995,.998))[1]
        O["rnd"][g]=pd.DataFrame({m:fs.book(g,rs(ph,m),m%5)[0] for m in range(500)}).astype("float32"); print(U,g,"무작위 지속성",ph,"목표 회전 %.0f"%tgt,flush=True)
pd.to_pickle(O,fp); print(U,"done")
