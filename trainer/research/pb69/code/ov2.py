from c2 import *
_s=sys.path; _s.insert(0,Q+"rg63/out"); _s.insert(0,Q+"rg63/code"); sys.argv=["x"]; from overlap import sigs
I=None
for g in MK:
    S=sigs(g); p=panel_of(g,"full"); a=int(np.searchsorted(p["cal"].values,np.datetime64("2020-01-01"))); S.update({k:v[a:].ravel() for k,v in sig2(g,"full",p).items()}); ks=list(S); X=np.stack([S[k] for k in ks]).astype(np.float32); del S; i=(X@X.T).astype(float); I=i if I is None else I+i; del X
n=np.diag(I); J=I/np.maximum(n[:,None]+n[None]-I,1); np.fill_diagonal(J,0); J=pd.DataFrame(J,ks,ks); J.to_pickle(Q2+"cache/J.pkl"); new=list(N2.META); ref=[k for k in ks if k not in new]
o=pd.DataFrame([dict(k=k,ref=J.loc[k,ref].idxmax(),j=J.loc[k,ref].max(),new=J.loc[k,new].idxmax(),jn=J.loc[k,new].max()) for k in new]).round(3); print(len(ref)); print(o.sort_values("j",ascending=False).head(10).to_string()); print(o.sort_values("jn",ascending=False).head(8).to_string())
