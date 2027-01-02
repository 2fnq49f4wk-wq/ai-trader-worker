"""안 12개. python3 runs.py dev  |  runs.py conf NAME (LOCK.sha 필요, 1회)"""
from E7 import *; import gc
def ranks(M_): return pd.DataFrame(M_).rank(axis=1,pct=True).values.astype(float)
def withq(z,q): y=dict(z); q=np.ascontiguousarray(q); y["q"]=q; y["ord"]=np.ascontiguousarray(np.argsort(-np.nan_to_num(q,nan=-9),1,kind="stable"),np.int32); y["nq"]=np.isfinite(q).sum(1).astype(np.int32); return y
def brank(z): return pd.DataFrame(np.where(z["buy"]>0,z["q"],np.nan)).rank(axis=1,ascending=False,method="first").values   # 살 수 있는 종목끼리 순위
def extras(z,L,ma50,ll):
    g=z["g"]; k=K[g]; q=z["q"]; nq=z["nq"][:,None]; x={}
    with np.errstate(invalid="ignore"):
        l=ranks(np.where(np.isfinite(q),L,np.nan)); nl=np.isfinite(l).sum(1)[:,None]; x["long"]=(l>=1-2*k/np.maximum(nl,1))
        x["trend"]=(q>=1-4*k/nq)&ma50; o=~(q>=1-2*k/nq); x["oc"]=np.isfinite(q)&(pd.DataFrame(o.astype(float)).rolling(5,min_periods=1).min().values>0)
        r3=pd.DataFrame(ll.astype(float)).rolling(3,min_periods=1).max().values>0; x["tie"]=r3&(brank(z)<=1.5*k)
    x["sm"]=withq(z,np.where(np.isfinite(q),pd.DataFrame(q).rolling(5,min_periods=1).mean().values,np.nan)); return x
CB={"us":2.,"jp":2*2**(1/3),"cn":2*2**(1/3),"kr":2*5**(1/3)}
CFG={"NO_P1":("가",dict(p1=0)),"US_ONLY":("가",dict(us=1)),"RESIZE35":("다",dict(tol=.35)),"BAND3K":("나",dict(band=3.)),"COST_BAND":("나",dict(band=CB)),"SMOOTH5":("나",dict(sm=1)),"DAILY_CONF":("나",dict(day=2,X=("oc",))),"LEADLAG_TIE":("가",dict(X=("tie",))),"TREND_HOLD":("나",dict(kx="trend")),"MIN_HOLD20":("나",dict(mh=20)),"LONG_KEEP":("나",dict(kx="long"))}
def go(z,pos,pos1,x,cost,cf):
    """pos = 4종, pos1 = P1 뺀 것"""
    cf=dict(cf); p=pos1 if cf.pop("p1",1)==0 else pos; on=switch(z,p,cost); on=on*0 if cf.pop("us",0) and z["g"]!="us" else on
    y=x["sm"] if cf.pop("sm",0) else z; kw={n:x[n] for n in cf.pop("X",())}; kx=cf.pop("kx",None)
    if kx: kw["kx"]=x[kx]
    return sim7(y,p,on,cost=cost,**kw,**cf)
def load(mode):
    """{명단: {시장: (z,pos,pos1,x)}}"""
    if mode=="full" and not os.path.exists(E7+"LOCK.sha"): raise SystemExit("확인 구간 잠금")
    O=pickle.load(open(W+"cache/O_%s.pkl"%mode,"rb")); MZ=pickle.load(open(S+"mix63/cache/Z.pkl","rb")); U={k:{} for k in("실전","대형주","안쓴종목")}; H={nm(k):h for k,h,s in RU}
    for g in MK:
        z=O[g]["z"]; T,N=z["R"].shape; m=MZ.pop(g); assert (m["syms"]==z["syms"]).all() and (m["cal"][:T]==z["cal"]).all(); L=np.load(S+"mix63/cache/s_%s.npz"%g)["L"][:T].astype(float)
        for i in m["bad"]:
            if i<T: L[i]=L[i-1]
        pos,_=arr(O[g],"dip"); sv=O[g]["sig"]["P1"]; O[g]["sig"]["P1"]=np.zeros_like(sv); pos1,_=arr(O[g],"dip"); O[g]["sig"]["P1"]=sv
        ix=pd.DataFrame(np.cumprod(1+np.nan_to_num(z["R"]),0)); ma50=(ix>ix.rolling(50,min_periods=30).mean()).values
        PP=pickle.load(open(S+"pb55/cache/P_%s_%s.pkl"%(mode,g),"rb")); NN=pickle.load(open(S+"pb69/cache/N_%s_%s.pkl"%(mode,g),"rb")); ti=PP["cal"].get_indexer(pd.DatetimeIndex(z["cal"])); si=pd.Index(PP["syms"]).get_indexer(z["syms"]); ll=np.zeros((T,N),bool); ll[np.ix_(ti>=0,si>=0)]=np.unpackbits(NN["IND_LEADLAG"],axis=0,count=len(PP["cal"])).astype(bool)[np.ix_(ti[ti>=0],si[si>=0])]; del PP,NN
        U["실전"][g]=(z,pos,pos1,extras(z,L,ma50,ll))
        # 다른 명단 — hyb66 robust.py 와 같은 정의
        cal=pd.DatetimeIndex(m["cal"]); n={"us":200}.get(g,150); TT=len(cal); lq=np.where(np.isin(m["syms"],m["etf"])[None],np.nan,m["liq60"]); M_=np.zeros((TT,N),bool); cur=None
        for t in range(1,TT):
            if cur is None or cal[t].month!=cal[t-1].month: cur=np.zeros(N,bool); v=np.nan_to_num(lq[t-1],nan=-1); i=np.argsort(-v)[:n]; cur[i[v[i]>0]]=True
            M_[t]=cur
        un=~M_[cal>="2020-01-01"].any(0)&~np.isin(m["syms"],m["K"])&~np.isin(m["syms"],m["etf"]); M_=M_[:T]; del m
        p=pickle.load(open(W+"cache/P_%s_%s.pkl"%(mode,g),"rb")); D={k:x.astype(float) for k,x in p["D"].items() if k!="_ind"}; ks=[k for k,h,s in RU if nm(k) in SETS["dip"] and not isinstance(k,str)]; ti=p["cal"].get_indexer(pd.DatetimeIndex(z["cal"])); si=pd.Index(p["syms"]).get_indexer(z["syms"]); P0=np.zeros((T,N),np.uint8); P1=P0.copy()
        def put(y,h,w): a=np.zeros((T,N),bool); a[np.ix_(ti>=0,si>=0)]=(y&p["live"])[np.ix_(ti[ti>=0],si[si>=0])]; a=a*np.uint8(h); [np.maximum(q,a,out=q) for q in w]
        for k,y in sigs.mine(D,ks): put(y.values,H[k[0]],(P0,) if k[0]=="P1" else (P0,P1))
        put([s for s in sigs.G.CAT.CATALOG if s["id"]=="IBS_LOW"][0]["entry"](dict(D)).fillna(False).values.astype(bool),10,(P0,P1)); del D,p
        for nme,mk in(("대형주",M_),("안쓴종목",np.broadcast_to(un[None],M_.shape))):
            y=withq(z,ranks(np.where(mk,z["q"],np.nan))); gt=(brank(y)<=3*K[g]).astype(np.uint8); U[nme][g]=(y,P0*gt,P1*gt,extras(y,L,ma50,ll))
        O[g]=None; gc.collect(); print("준비",g,"대형주",int(M_[-1].sum()),"안쓴",int(un.sum()),flush=True)
    return U
def both(U,cf,costs=(1.,2.),lists=None,C={}):
    """{(명단,비용): (안,기준,매매량안,매매량기준)}"""
    o={}
    for l in lists or U:
        for c in(costs if l=="실전" else (1.,)):
            if (id(U),l,c) not in C: C[id(U),l,c]={g:go(*U[l][g],c,{}) for g in MK}
            b=C[id(U),l,c]; a={g:go(*U[l][g],c,cf) for g in MK}; o[l,c]=({g:a[g][0] for g in MK},{g:b[g][0] for g in MK},{g:a[g][1] for g in MK},{g:b[g][1] for g in MK})
    return o
def score(o,a="2020",e="2026"):
    k=lambda s:s.loc[a:e]; R,B_,TA,TB=o["실전",1.]; x,y=k(pool(R)),k(pool(B_)); d=x-y; bt,ci=boot(d) if d.abs().max()>0 else (0.,[0,0]); r=dict(기준=st(y),안=st(x),차=round(d.mean()*25200,2),t=round(bt,2),tNW=round(nwt(d),2),CI=ci,MDD차=round(st(x)["MDD"]-st(y)["MDD"],2),시장={g:round(float(k(R[g]-B_[g]).mean()*25200),2) for g in MK},매매량={g:[round(float(k(t[g]).mean()*252),1) for t in(TB,TA)] for g in MK},sr=float(d.mean()/d.std()) if d.std()>0 else 0.)
    if ("실전",2.) in o: u=o["실전",2.]; dd=k(pool(u[0])-pool(u[1])); r["비용2"]=round(dd.mean()*25200,2); r["비용2t"]=round(boot(dd)[0],2) if dd.abs().max()>0 else 0.
    for l in("대형주","안쓴종목"):
        if (l,1.) in o: u=o[l,1.]; dd=k(pool(u[0])-pool(u[1])); r[l]=dict(차=round(dd.mean()*25200,2),t=round(boot(dd)[0],2) if dd.abs().max()>0 else 0.,시장={g:round(float(k(u[0][g]-u[1][g]).mean()*25200),1) for g in MK},기준=st(k(pool(u[1]))),안=st(k(pool(u[0]))))
    r["자격"]=r["차"]>0 and r.get("비용2",1)>0 and r["MDD차"]>=-1 and sum(v>0 for v in r["시장"].values())>=3 and all(r[l]["차"]>=0 for l in("대형주","안쓴종목") if l in r); return r
def merge(a,b):
    o=dict(a); [o.__setitem__(k,(o.get("X",())+v) if k=="X" else v) for k,v in b.items()]; return o
J=lambda o,f:json.dump(o,open(E7+f,"w"),ensure_ascii=False,indent=1,default=lambda v:v.item() if hasattr(v,"item") else str(v))
if __name__=="__main__" and sys.argv[1]=="dev":
    U=load("dev"); OUT={}; line=lambda n,r:print("%-12s 차 %+.2f t %+.2f(NW %+.2f) 2배 %+.2f MDD %+.1f | %s | 대형 %+.2f(%.1f) 안쓴 %+.2f(%.1f) | %s %s"%(n,r["차"],r["t"],r["tNW"],r["비용2"],r["MDD차"]," ".join("%+.1f"%v for v in r["시장"].values()),r["대형주"]["차"],r["대형주"]["t"],r["안쓴종목"]["차"],r["안쓴종목"]["t"],{g:v for g,v in r["매매량"].items()},"자격" if r["자격"] else ""),flush=True)
    DD=pickle.load(open(W+"cache/final.pkl","rb"))[1.][0]; B0=both(U,{},(1.,),("실전",))["실전",1.][1]; print("기준 = hyb66 결합(개발) 최대차",max(float((B0[g]-DD[g].loc[:"2023"]).abs().max()) for g in MK))
    for n,(gr,cf) in CFG.items(): o=both(U,cf); r=score(o,e="2023"); r["연도"]={y:round(float((pool(o["실전",1.][0])-pool(o["실전",1.][1])).loc[str(y)].mean()*25200),2) for y in range(2020,2024)}; r["묶음"]=gr; OUT[n]=r; line(n,r)
    E=sorted([n for n in OUT if OUT[n]["자격"]],key=lambda n:-OUT[n]["t"]); pk=[]
    for n in E:
        if not pk or OUT[n]["묶음"]!=OUT[pk[0]]["묶음"]: pk.append(n)
        if len(pk)==2: break
    if len(pk)==2: cf=merge(CFG[pk[0]][1],CFG[pk[1]][1]); o=both(U,cf); r=score(o,e="2023"); r["연도"]={y:round(float((pool(o["실전",1.][0])-pool(o["실전",1.][1])).loc[str(y)].mean()*25200),2) for y in range(2020,2024)}; r["묶음"]="합"; r["합친것"]=pk; OUT["COMBO"]=r; line("COMBO",r)
    else: print("COMBO 안 만듦(자격 있는 묶음 %d)"%len(pk))
    E=sorted([n for n in OUT if OUT[n]["자격"]],key=lambda n:-OUT[n]["t"]); OUT["고른 안"]=E[0] if E else None; print("고른 안",OUT["고른 안"]); J(OUT,"cache/dev.json")
