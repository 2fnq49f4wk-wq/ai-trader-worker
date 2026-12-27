"""가격판 + 회사별 요인 민감도(EB 축소) + 동종 묶음 → f1_<g>.npz 형식 pkl. 모든 값은 날짜 t 종가까지의 정보."""
import os; os.environ["OMP_NUM_THREADS"]="2"; os.environ["OPENBLAS_NUM_THREADS"]="2"
import sys,json,numpy as np,pandas as pd,warnings; warnings.filterwarnings("ignore")
F="/tmp/claude-0/-home-user-ai-trader-worker/a59f5d5d-4412-5641-aa46-9c6c8ba7fae3/scratchpad/firm"; S=os.path.dirname(F)
def lb(s,dirs=(S+"/mh/raw20",S+"/ps/raw",S+"/umodel3/raw",F+"/raw_fac")):
    for d in dirs:
        fp=d+"/"+s.replace("^","_").replace("=","-")+".json"
        if os.path.exists(fp):
            j=json.load(open(fp)); ix=pd.to_datetime(j["t"],unit="s",utc=True).tz_convert(j.get("tz") or "America/New_York").tz_localize(None).normalize()
            df=pd.DataFrame({k:j[k] for k in ("c","v","a") if j.get(k)},index=ix,dtype=float); 
            if "c" not in df: df["c"]=df["a"]
            if "a" not in df: df["a"]=df["c"]
            df=df[~df.index.duplicated(keep="last")].dropna(subset=["c"]); df["a"]=df["a"].fillna(df["c"]); return df[df.c>0] if "TNX" not in s else df
CAL={"us":"^GSPC","kr":"^KS11","jp":"^N225","cn":"000001.SS"}
UK=json.load(open(S+"/umodel3/universe.json")); 
def sets(g):
    import subprocess
    un=json.load(open(S+"/ps/unseen.json"))[g]; t=json.load(open(S+"/ps/third.json"))[g]; k=[s for s in UK[g] if s not in set(un)]; return {"K":k,"U":un,"T":t}
FAC={"oil":"CL=F","gas":"NG=F","gold":"GC=F","copper":"HG=F","dollar":"DX-Y.NYB","fx":None,"rate10y":"^TNX","credit":("HYG","IEF"),"vix":"^VIX","btc":"BTC-USD","semi":("SOXX","SPY"),"software":("IGV","SPY"),"bank":("KRE","SPY"),"energy":("XLE","SPY"),"health":("XLV","SPY"),"biotech":("IBB","SPY"),"staples":("XLP","SPY"),"utility":("XLU","SPY"),"housing":("ITB","SPY"),"retail":("XRT","SPY"),"defense":("ITA","SPY"),"metals":("XME","SPY"),"small":("IWM","SPY"),"china":("FXI","SPY"),"us_mkt":"SPY"}
FX={"us":"EURUSD=X","kr":"KRW=X","jp":"JPY=X","cn":"CNY=X"}
def factors(g,cal):
    L=0 if g=="us" else 1
    def s(x):
        a=lb(x)["a"].copy(); a.index=a.index+pd.Timedelta(days=L); return a.reindex(a.index.union(cal)).ffill().reindex(cal)
    o={}
    for k,v in FAC.items():
        v=v or FX[g]
        if k=="us_mkt" and g=="us": continue
        if isinstance(v,tuple): o[k]=np.log(s(v[0])).diff()-np.log(s(v[1])).diff()
        elif k=="rate10y": o[k]=s(v).diff()
        elif k=="oil": o[k]=s(v).clip(lower=5).pct_change()
        else: o[k]=np.log(s(v)).diff()
    f=pd.DataFrame(o); return f.clip(-.25,.25).fillna(0) if True else f
if __name__=="__main__":
    g=sys.argv[1]; cal=lb(CAL[g]).index; cal=cal[(cal>="2013-01-01")&(cal<="2026-12-11")]; ST=sets(g); P={k:{} for k in "acv"}
    for s in sum(ST.values(),[]):
        b=lb(s)
        if b is None or len(b)<300: continue
        b=b.reindex(cal)
        for k in "acv": P[k][s]=b[k].astype("float32")
    P={k:pd.DataFrame(v) for k,v in P.items()}; A=P["a"].ffill(limit=3); R=A.pct_change(fill_method=None).clip(-.5,1); ok=R.notna(); mk=R.mean(1); X=R.sub(mk,axis=0)
    FR=factors(g,cal); syms=list(A.columns); n=len(syms); T=len(cal); lx=np.log1p(X.clip(-.5,.5)).fillna(0).values; Fv=FR.values; nf=Fv.shape[1]
    csF=np.vstack([np.zeros(nf),np.cumsum(Fv,0)]); csX=np.vstack([np.zeros(n),np.cumsum(lx,0)]); w=lambda cs,t,h: cs[t+1]-cs[max(0,t+1-h)]
    out={k:np.full((T,n),np.nan,np.float32) for k in("i5","i20","i60","gap20","p5","p20","p60","pd5","pd20","r2")}; cards={}; ups=list(range(252,T,21)); peers={}
    for q,u in enumerate(ups):
        sl=slice(u-251,u+1); good=ok.values[sl].sum(0)>=200; idx=np.where(good)[0]; Y=lx[sl][:,idx]; Y=Y-Y.mean(0); sd=Y.std(0)+1e-9
        Z=Fv[sl]; mu=Z.mean(0); fs=Z.std(0)+1e-9; Z=(Z-mu)/fs; XtX=Z.T@Z; XtY=Z.T@Y
        B=np.linalg.solve(XtX+5*np.eye(nf),XtY); s2=((Y-Z@B)**2).sum(0)/(len(Z)-nf); C=(Y/sd).T@(Y/sd)/len(Y); np.fill_diagonal(C,-9)
        top=np.argsort(-C,1)[:,:20]; w20=np.clip(np.take_along_axis(C,top,1),0.02,None); w20/=w20.sum(1,keepdims=True)
        M=np.einsum("ij,ijk->ik",w20,B.T[top]); dev=B.T-M; smp=np.diag(np.linalg.inv(XtX+5*np.eye(nf)))[None]*s2[:,None]
        tau2=np.maximum((dev**2).mean(0)-smp.mean(0),0.1*smp.mean(0)); H=XtX[None]/s2[:,None,None]+np.diag(1/tau2)[None]; bh=np.linalg.solve(H,(XtY.T/s2[:,None]+M/tau2)[...,None])[...,0]
        r2=1-((Y-Z@bh.T)**2).sum(0)/(Y**2).sum(0)
        t10=top[:,:10]; w10=np.clip(np.take_along_axis(C,t10,1),0.02,None); w10/=w10.sum(1,keepdims=True); peers[u]=(idx,idx[t10],w10.astype(np.float32),np.take_along_axis(C,t10,1).mean(1))
        for t in range(u,min(T,u+21)):
            f={h:(w(csF,t,h)-mu*h)/fs for h in(5,20,60)}; x={h:w(csX,t,h) for h in(5,20,60)}
            for h in(5,20,60): out["i%d"%h][t,idx]=bh@f[h]; pp=(x[h][idx[t10]]*w10).sum(1); out["p%d"%h][t,idx]=pp
            out["gap20"][t,idx]=bh@f[20]-x[20][idx]; out["pd5"][t,idx]=out["p5"][t,idx]-x[5][idx]; out["pd20"][t,idx]=out["p20"][t,idx]-x[20][idx]; out["r2"][t,idx]=r2
        if q in(len(ups)-1,len(ups)-7,len(ups)-13): cards[str(cal[u].date())]=dict(idx=idx,beta=bh,se=np.sqrt(np.diagonal(np.linalg.inv(H),axis1=1,axis2=2)),fs=fs,ols=B.T,r2=r2,F20=(w(csF,T-1,20)-mu*20)/fs)
    for k in out: out[k][~ok.values]=np.nan
    pd.to_pickle(dict(cal=cal,syms=syms,sets=ST,a=A.astype("float32"),c=P["c"].ffill(limit=3),v=P["v"],R=R.astype("float32"),X=X.astype("float32"),fac=FR,feat=out,cards=cards,peers=peers),F+"/f1_%s.pkl"%g)
    print(g,A.shape,{k:len([s for s in v if s in A]) for k,v in ST.items()},"R2 중앙 %.2f"%np.nanmedian(out["r2"][-1]),"유효",{k:round(float(np.isfinite(v[-300:]).mean()),2) for k,v in out.items()},flush=True)
