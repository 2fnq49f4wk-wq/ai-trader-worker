"""A1~A7 신호(전진) → sig_<g>.pkl {이름: 날짜×종목}. PREREG 그대로."""
import os; os.environ["OMP_NUM_THREADS"]="2"; os.environ["OPENBLAS_NUM_THREADS"]="2"
import sys,json,numpy as np,pandas as pd,lightgbm as lgb,warnings; warnings.filterwarnings("ignore")
F="/tmp/claude-0/-home-user-ai-trader-worker/a59f5d5d-4412-5641-aa46-9c6c8ba7fae3/scratchpad/firm"; g=sys.argv[1]
D=pd.read_pickle(F+"/f1_%s.pkl"%g); cal=D["cal"]; syms=D["syms"]; T,n=len(cal),len(syms); A=D["a"].values.astype(float); X=np.log1p(D["X"].clip(-.5,.5)).fillna(0).values; cs=np.vstack([np.zeros(n),np.cumsum(X,0)]); ok=np.isfinite(D["R"].values)
f2=F+"/f2_%s.pkl"%g; D2=pd.read_pickle(f2) if os.path.exists(f2) else None
rk=lambda M:(pd.DataFrame(M).rank(axis=1,pct=True).values-.5).astype(np.float32)
Y=np.full((T,n),np.nan); Y[:-21]=A[21:]/A[1:-20]-1; Yr=rk(Y); YS={y:int(np.searchsorted(cal.values,np.datetime64("%d-01-01"%y))) for y in range(2020,2028)}; START=int(np.searchsorted(cal.values,np.datetime64("2014-06-01")))
out={}; info={}
def wfr(M,lam=50):
    """전진 릿지(5일 간격 표본) — 재료 순위 → 앞 20일 순위"""
    Z=np.stack([np.nan_to_num(rk(m)) for m in M],-1); has=np.any(np.stack([np.isfinite(m) for m in M],-1),-1)&ok; P=np.full((T,n),np.nan,np.float32); W={}
    for y in range(2020,2027):
        tr=np.arange(START,YS[y]-27,5); m=has[tr]&np.isfinite(Yr[tr]); x=Z[tr][m]; b=np.linalg.solve(x.T@x+lam*np.eye(x.shape[1]),x.T@Yr[tr][m]); W[y]=np.round(b,4).tolist(); s=slice(YS[y],YS[y+1]); P[s]=np.where(has[s],Z[s]@b,np.nan)
    return P,W
f=D["feat"]; out["A1"],info["A1"]=wfr([f[k] for k in("i5","i20","i60","gap20")])
ev=D2["ev"] if D2 is not None and len(D2["ev"]) else None; pn=None
if ev is not None:
    ev=ev.sort_values(["t","E"]).reset_index(drop=True); last=np.full((T,n),np.nan,np.float32); age=np.full((T,n),np.nan,np.float32); Sue,Sre=last.copy(),last.copy()
    for r in ev.itertuples(): e=min(T,r.t+61); last[r.t:e,r.j]=r.rea; age[r.t:e,r.j]=np.arange(e-r.t); Sue[r.t:e,r.j]=r.sue; Sre[r.t:e,r.j]=r.sre
    rec=np.where(age<=20,last,np.nan); pn=np.full((T,n),np.nan,np.float32)
    U=sorted(D["peers"])
    for q,u in enumerate(U):
        idx,top,w,_=D["peers"][u]; sl=slice(u,U[q+1] if q+1<len(U) else T); R=rec[sl][:,top]; h=np.isfinite(R); z=(np.where(h,R,0)*w).sum(-1)/np.maximum((h*w).sum(-1),1e-6); z[h.sum(-1)==0]=np.nan; z[np.isfinite(rec[sl][:,idx])]=np.nan; pn[sl.start:sl.stop,idx]=z
L2=[f[k] for k in("p5","p20","p60","pd5","pd20")]+([pn] if pn is not None else []); out["A2"],info["A2"]=wfr(L2)
if D2 is not None:
    a=D2["ann"]; q=np.where(np.isfinite(a["gpa"]),rk(a["gpa"]),rk(a["nia"])); it=[q,rk(np.nan_to_num(a["cfoa"],nan=np.nan)),-rk(a["accr"]),-rk(a["iss"]),-rk(a["ag"]),rk(a["ep"]),rk(a["bp"]),a["eph"]-.5,a["sph"]-.5,rk(a["dmar"])]
    S=np.stack(it,-1); c=np.isfinite(S).sum(-1); s=np.nanmean(S,-1); s[(c<5)|~ok]=np.nan; out["A3"]=s.astype(np.float32)
if ev is not None:
    P=np.full((T,n),np.nan,np.float32); e=ev.copy(); m=e.t+41<T; e["dr"]=np.nan; e.loc[m,"dr"]=[cs[t+42,j]-cs[t+2,j] for t,j in zip(e.t[m],e.j[m])]
    Z=np.stack([np.nan_to_num(e.sue.values)/3,np.nan_to_num(e.sre.values)/3,np.clip(e.rea.values,-.3,.3)/.08],1); d=np.clip(e.dr.values,-.6,.6); info["A4"]={}; UI={}
    for y in range(2020,2028):
        tr=(e.t.values+42<YS[y])&np.isfinite(d) if y<2027 else np.isfinite(d); x,yy,jj=Z[tr],d[tr]-d[tr].mean(),e.j.values[tr]; b=np.linalg.solve(x.T@x+50*np.eye(3),x.T@yy); r=yy-x@b; z=x[:,2]
        sxx=np.bincount(jj,z*z,n); sxy=np.bincount(jj,z*r,n); s2=r.var(); cn=np.bincount(jj,minlength=n); v=(cn>=6)&(sxx>1); bi=sxy[v]/sxx[v]; w=sxx[v]; tau2=max(float((w*(bi**2-s2/w)).sum()/w.sum()),0.0); u=sxy/(sxx+s2/max(tau2,1e-9)); UI[y]=(u,np.sqrt(1/(sxx/s2+1/max(tau2,1e-9))),cn)
        info["A4"][y]=dict(b=np.round(b,4).tolist(),t=np.round(b/np.sqrt(s2*np.diag(np.linalg.inv(x.T@x))),2).tolist(),n=int(tr.sum()),tau=round(tau2**.5,4),sd=round(s2**.5,3),shrink=round(float(np.median(sxx[v]/(sxx[v]+s2/max(tau2,1e-9)))),3))
        if y<2027:
            for i in np.where((e.t.values>=YS[y]-60)&(e.t.values<YS[y+1]))[0]:
                t,j=e.t.values[i],e.j.values[i]; lo=max(t,YS[y]); P[lo:min(T,t+61,YS[y+1]),j]=Z[i]@b+u[j]*Z[i,2]
    P[~ok]=np.nan; out["A4"]=P; pd.to_pickle(dict(UI=UI,ev=e),F+"/a4_%s.pkl"%g)
print('A1-4 끝',__import__('time').process_time(),flush=True)
FE={**{k:f[k] for k in("i5","i20","i60","gap20","r2","p5","p20","p60","pd5","pd20")}}
if pn is not None: FE.update(pn=pn,sue=Sue,sre=Sre,rea=last,age=age,a4=np.where(np.isfinite(out["A4"]),out["A4"],np.nan))
if D2 is not None: FE.update({k:v for k,v in D2["ann"].items() if k not in("sh","ttm_ni","ttm_rev")})
FE.pop("a4",None); fn=list(FE); Z=np.stack([rk(FE[k]) if k not in("eph","sph","age") else (FE[k]/60 if k=="age" else FE[k]-.5).astype(np.float32) for k in fn],-1); info["nfeat"]=len(fn); info["feat"]=fn
print("재료 끝",__import__("time").process_time(),flush=True)
P5=np.full((T,n),np.nan,np.float32); P6=P5.copy(); P7=P5.copy(); PR=dict(objective="regression",learning_rate=.03,num_leaves=15,min_data_in_leaf=500,feature_fraction=.6,bagging_fraction=.7,bagging_freq=1,lambda_l2=10.,verbose=-1,num_threads=2,seed=7)
info["sep"]={}; info["hier"]={}
for y in range(2020,2027):
    tr=np.arange(START,YS[y]-27,5); m=ok[tr]&np.isfinite(Yr[tr]); it,ij=np.where(m); tt=tr[it]; x=Z[tt,ij]; yy=Yr[tt,ij]; fit=lambda a:lgb.train(PR,lgb.Dataset(x[a],yy[a],feature_name=fn),200); M=fit(np.ones(len(yy),bool)); s=np.arange(YS[y],YS[y+1]); mm=ok[s]; a_,b_=np.where(mm); xx=Z[s[a_],b_]; p=M.predict(xx); P5[s[a_],b_]=p
    top=np.argsort(-M.feature_importance("gain"))[:5]; info["imp%d"%y]=[fn[i] for i in top]
    # A6 종목별 릿지
    x0=np.nan_to_num(x); xx0=np.nan_to_num(xx); isr=[]; 
    o=np.argsort(ij,kind="stable"); bd=np.searchsorted(ij[o],np.arange(n+1)); o2=np.argsort(b_,kind="stable"); b2=np.searchsorted(b_[o2],np.arange(n+1)); ns=[]
    for j in range(n):
        q=o[bd[j]:bd[j+1]]; te=o2[b2[j]:b2[j+1]]; ns.append(len(q))
        if len(q)<150 or len(te)==0: continue
        c=x0[q].mean(0); u=x0[q]-c; w=np.linalg.solve(u.T@u+5*np.eye(len(fn)),u.T@(yy[q]-yy[q].mean())); P6[s[a_[te]],j]=yy[q].mean()+(xx0[te]-c)@w; isr.append(np.corrcoef(u@w,yy[q])[0,1])
    info["sep"][y]=dict(n_med=int(np.median(ns)),n_eff20=int(np.median(ns)/4),insample_corr=round(float(np.mean(isr)),3) if isr else None,k=len(isr))
    # A7 계층: 2겹 시간 교차 잔차 → 종목별 절편+상위5 기울기 EB
    h=np.median(tt); fo=tt<=h; pf=np.empty(len(yy)); gap=27; pf[~fo]=fit(tt<=h-gap).predict(x[~fo]); pf[fo]=fit(tt>h+gap).predict(x[fo]); r=yy-pf; V=np.c_[np.ones(len(yy)),x0[:,top]]; Vt=np.c_[np.ones(len(xx)),xx0[:,top]]; s2=r.var()*4  # 겹침 보정
    G=np.zeros((n,6,6)); H=np.zeros((n,6))
    for j in range(n): q=o[bd[j]:bd[j+1]]; G[j]=V[q].T@V[q]; H[j]=V[q].T@r[q]
    dg=np.einsum("jkk->jk",G); v=dg>5; bi=np.where(v,H/np.maximum(dg,1e-9),0); tau=np.array([max((dg[v[:,k],k]*(bi[v[:,k],k]**2-s2/dg[v[:,k],k])).sum()/dg[v[:,k],k].sum(),1e-8) for k in range(6)]); B=np.linalg.solve(G/s2+np.diag(1/tau)[None],(H/s2)[...,None])[...,0]
    P7[s[a_],b_]=p+(Vt*B[b_]).sum(1); info["hier"][y]=dict(tau=np.round(np.sqrt(tau),4).tolist(),shrink_int=round(float(np.median(dg[:,0]/(dg[:,0]+s2/tau[0]))),3))
    print(g,y,len(yy),info["sep"][y],info["hier"][y],info["imp%d"%y],flush=True)
out.update(A5=P5,A6=P6,A7=P7); pd.to_pickle(dict(cal=cal,syms=syms,sig={k:v.astype(np.float32) for k,v in out.items()},info=info),F+"/sig_%s.pkl"%g)
print(g,json.dumps({k:v for k,v in info.items() if k in("A1","A2","A4","nfeat")})[:3000])
