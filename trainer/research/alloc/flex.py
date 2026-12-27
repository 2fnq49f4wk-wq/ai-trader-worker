"""연속 비중식. python3 flex.py real <us|kr|jp|cn> | today | null <us|kr> <0|est>"""
from lib import *
import sys
ETF={"us":"SPY","kr":"069500.KS","jp":"1306.T","cn":"510300.SS"}; CA={"us":.0005,"kr":.0025,"jp":.001,"cn":.001}; CE=.0005; LS=(21,63,126,252)
NM=["C1","C2","C3","C4","C5","C6","C7","C8"]; BM=["ETF100","AI100","80/20","F5"]; CTR=dict(C1=.5,C2=.5,C3=.5,C4=0.,C5=.5,C6=.75,C7=.75,C8=.75)
def etf(g):
    i=ret(ETF[g])
    if g=="jp": i=i.where(~(i<-.85),(1+i)*10-1).where(~(i>5),(1+i)/10-1)
    return i
def rsum(c,L): o=np.full_like(c[1:],np.nan); o[L-1:]=c[L:]-c[:-L]; return o   # c=앞에 0 붙인 누적합
def rsd(x,L,mn=21,ddof=0):
    c=np.vstack([np.zeros((1,x.shape[1])),np.cumsum(x,0)]); q=np.vstack([np.zeros((1,x.shape[1])),np.cumsum(x*x,0)]); T=len(x); hi=np.arange(1,T+1); lo=np.maximum(hi-L,0); n=(hi-lo)[:,None]
    v=(q[hi]-q[lo])/n-((c[hi]-c[lo])/n)**2; s=np.sqrt(np.maximum(v,1e-12)); s[:mn-1]=np.nan; return s
def zmix(x):
    s=rsd(x,126); c=np.vstack([np.zeros((1,x.shape[1])),np.cumsum(x,0)]); Z=np.stack([rsum(c,L)/(s*np.sqrt(L)) for L in LS]); 
    k=np.isfinite(Z); return np.where(k,Z,0).sum(0)/np.maximum(k.sum(0),1)
lgt=lambda x:1/(1+np.exp(-x))
def targets(A,I,m=None,volT=None):
    """→ {이름:(wA,wE)} t 종가까지 정보. A,I (T,N)"""
    d=np.log1p(A)-np.log1p(I); z=zmix(d); m=zmix(np.log1p(I)) if m is None else m; T,N=d.shape; o={}
    o["C1"]=.5+.5*np.tanh(z); o["C2"]=.5+.5*np.tanh(z+m)
    h=.5**(1/252); s=np.zeros(N); H=np.empty((T,N))
    for t in range(T): s=h*s+d[t]; H[t]=s
    o["C3"]=lgt(2*H); o["C8"]=lgt(2*H+np.log(3))
    c=lambda x:np.vstack([np.zeros((1,N)),np.cumsum(x,0)]); hi=np.arange(1,T+1); lo=np.maximum(hi-504,0); n=(hi-lo)[:,None]; mean=lambda x:(lambda q:(q[hi]-q[lo])/n)(c(x))
    D=A-I; md=mean(D); vd=np.maximum(mean(D*D)-md**2,1e-12); cov=mean(D*I)-md*mean(I); sg=np.sqrt(vd*252); ir=md*252/sg; post=ir*.25/(.25+252/n); w=np.clip((post*sg-cov*252)/sg**2,0,1); w[:62]=0; o["C4"]=w
    o["C6"]=lgt(2*z+np.log(3)); o["C7"]=lgt(2*(z+m)+np.log(3))
    w=o["C1"]; p=np.vstack([np.zeros((1,N)),(w[:-1]*A[1:]+(1-w[:-1])*I[1:])]); vol=rsd(p,60)*252**.5; e=np.where(np.isfinite(vol),np.minimum(1,volT/np.maximum(vol,1e-6)),1)
    R={k:(v,1-v) for k,v in o.items()}; R["C5"]=(w*e,(1-w)*e); return R
def f5(A,I,me):
    d=np.log1p(A)-np.log1p(I); c=np.vstack([np.zeros((1,d.shape[1])),np.cumsum(d,0)]); s=rsum(c,126); w=np.full(d.shape,.8); cur=np.full(d.shape[1],.8)
    for t in range(len(d)):
        if me[t] and t>=126: cur=np.where(s[t]>=0,.8,.5)
        w[t]=cur
    return w,1-w
def run(ta,te,A,I,F,ca,band=.05,brake=False,w0=None,lag=2):
    """목표(t) → t+1 종가 매매(그날 수익은 옛 비중) . 반환 수익, 비중경로, 회전(A,E), 매매횟수"""
    T,N=A.shape; a=np.full(N,ta[0] if np.ndim(ta[0])==0 else 0.)+0. if w0 is None else np.full(N,w0[0]); e=np.full(N,1-a) if w0 is None else np.full(N,w0[1]); out=np.empty((T,N)); W=np.empty((T,N),np.float32);WE=np.empty((T,N),np.float32); tA=tE=0.; nt=np.zeros(N); eq=np.ones(N);pk=np.ones(N);on=np.zeros(N,bool);onp=on
    for t in range(T):
        W[t]=a;WE[t]=e; r=a*A[t]+e*I[t]+(1-a-e)*F[t]; a=a*(1+A[t])/(1+r); e=e*(1+I[t])/(1+r)
        if t>=1:
            x,y=ta[t-1],te[t-1]
            if brake: y=np.where(on,y+x*.5,y); x=np.where(on,x*.5,x)
            ch=(abs(a-x)>band)|(abs(e-y)>band)
            if ch.any(): dA=np.where(ch,abs(x-a),0);dE=np.where(ch,abs(y-e),0); r=r-dA*ca-dE*CE; tA+=dA.mean();tE+=dE.mean();nt+=ch; a=np.where(ch,x,a);e=np.where(ch,y,e)
        out[t]=r; eq=eq*(1+r);pk=np.maximum(pk,eq); dd=eq/pk-1; on=(dd<=-.15)|(on&(dd<-.075))
    return out,W,WE,tA*252/T,tE*252/T,nt
def const(x,T,N): return np.full((T,N),x)
def me_of(ix): p=pd.Series(ix.to_period("M")); return (p!=p.shift(-1)).values
def loadg(g,uni="UT",key=None):
    f="satS_%s_"+g+".pkl" if g in("us","kr") else "satA_%s.pkl"; S={u:pd.read_pickle(f%u) for u in uni}
    k=(lambda o:(g,o)) if key is None else (lambda o:(g,key,o)); A=pd.DataFrame({(u,o):S[u][k(o)] for u in uni for o in range(5)}).fillna(0); it=np.mean([S[u][g,"to",o].mean()*252 for u in uni for o in range(5)]); return A,it
def rfr(g,ix): return ((load("^IRX")/100/252).reindex(ix,method="ffill").fillna(0) if g=="us" else pd.Series({"kr":.02,"jp":0,"cn":.02}[g]/252,index=ix)).values
def ctx(g):
    i=etf(g); mfull=pd.Series(zmix(np.log1p(i.values)[:,None])[:,0],index=i.index); return i,mfull,float(i[:"2019-12-31"].std()*252**.5*1.25)
ann=lambda r:np.log1p(r).mean(0)*25200
if __name__=="__main__" and sys.argv[1]=="real":
    g=sys.argv[2]; i,mf,vT=ctx(g); RES={}; SER={}
    for st in ((None,"stop") if g in("us","kr") else (None,)):
        A,it=loadg(g,key=st); ix=A.index; I=np.repeat(i.reindex(ix).fillna(0).values[:,None],10,1); m=np.repeat(mf.reindex(ix,method="ffill").values[:,None],10,1); F=rfr(g,ix); A=A.values; T,N=A.shape; sel=ix<"2024"; me=me_of(ix)
        TG=targets(A,I,m,vT); TG["F5"]=f5(A,I,me); TG["80/20"]=(const(.8,T,N),const(.2,T,N)); TG["AI100"]=(const(1.,T,N),const(0.,T,N)); TG["ETF100"]=(const(0.,T,N),const(1.,T,N)); 
        W0={**{k:(v,1-v) for k,v in CTR.items()},"F5":(.8,.2),"80/20":(.8,.2),"AI100":(1,0),"ETF100":(0,1)}
        if st is None:
            print(g,"변동성 목표 %.1f%%"%(vT*100)); d=np.log1p(A)-np.log1p(I); z=zmix(d); c=np.vstack([np.zeros((1,N)),np.cumsum(d,0)])
            for lab,mask in (("20-23",sel),("24-26",~sel)):
                q=[t for t in range(63,T-23,21) if mask[t]]; print("진단",lab,"과거 z ↔ 다음 21일 상대수익 상관 %.2f"%np.mean([np.corrcoef(z[q,j],c[np.array(q)+23,j]-c[np.array(q)+2,j])[0,1] for j in range(N)]), "| m 과 상관 %.2f"%np.mean([np.corrcoef(m[q,j],c[np.array(q)+23,j]-c[np.array(q)+2,j])[0,1] for j in range(N)]))
        base=ann(I)
        for br in (False,True):
            for k in BM+NM:
                o,W,E,ta,te,nt=run(*TG[k],A,I,F,CA[g],brake=br,w0=W0[k]); wa,we=W.mean(),E.mean()
                tm=[]
                if st is None and not br and k in NM+["F5"]:
                    x=np.empty_like(o)
                    for mk in (sel,~sel,np.ones(T,bool)):
                        a_,e_=W[mk].mean(),E[mk].mean(); f=run(const(a_,mk.sum(),N),const(e_,mk.sum(),N),A[mk],I[mk],F[mk],CA[g],w0=(a_,e_))[0]; tm.append((ann(o[mk])-ann(f)).mean()); 
                    x=(np.log1p(o)-np.log1p(f)).mean(1); SER[k]=pd.Series(x,index=ix)
                e=np.cumprod(1+o,0); md=(e/np.maximum.accumulate(e,0)-1).min(0).mean()*100; yr=ix.year.values; L=np.log1p(o);Li=np.log1p(I); wy=np.mean([(L[yr==y].sum(0)>Li[yr==y].sum(0)).mean() for y in np.unique(yr)])*100; to=ta+te+wa*it; co=(ta*CA[g]+te*CE+wa*it*CA[g])*100
                row=dict(cagr=(np.exp(L.mean()*252)-1)*100,mdd=md,ex_all=(ann(o)-base).mean(),log_sel=ann(o[sel]).mean(),log_hold=ann(o[~sel]).mean(),ai=wa*100,etf=we*100,cash=(1-wa-we)*100,win=wy,to=to,cost=co,trades=nt.mean()/T*252,tm=tm); RES["%s|%s|%d"%(k,st or "",br)]=row
                if st is None and not br: print("%-6s 연 %5.1f MDD %6.1f 지수초과(로그) %+5.1f [20-23 %+5.1f 24-26 %+5.1f] 이긴해 %3.0f AI %3.0f ETF %3.0f 현금 %2.0f 매매 %4.1f/년 회전 %4.1f 비용 %.2f 타이밍 %s"%(k,row["cagr"],md,row["ex_all"],(ann(o[sel])-ann(I[sel])).mean(),(ann(o[~sel])-ann(I[~sel])).mean(),wy,row["ai"],row["etf"],row["cash"],row["trades"],to,co," ".join("%+.2f"%v for v in tm)),flush=True)
                if st is None and not br and k in NM: 
                    s=[]
                    for b in (.03,.08): o2,W2,E2,a2,e2,n2=run(*TG[k],A,I,F,CA[g],band=b,w0=W0[k]); s.append((np.exp(np.log1p(o2).mean()*252)-1)*100)
                    row["band3"],row["band8"]=s
    json.dump(RES,open("out/flex_%s.json"%g,"w"),default=float,indent=0); pd.to_pickle(SER,"flexser_%s.pkl"%g)
if __name__=="__main__" and sys.argv[1]=="null":
    g=sys.argv[2]; al=float(sys.argv[3]); i,mf,vT=ctx(g); As,it=loadg(g); ix=As.index; I0=i.reindex(ix).fillna(0).values; R=As.values; be=np.array([np.cov(R[:,j],I0)[0,1]/I0.var() for j in range(10)]); U=R-be*I0[:,None]; U-=U.mean(0); B=be.mean(); rng=np.random.default_rng(33)
    def blk(n,T,L,N): s=rng.integers(0,n-L,(T//L+2,N)); return (s[:,None,:]+np.arange(L)[None,:,None]).reshape(-1,N)[:T]
    N,T=1000,2520; di=i.values; I=di[blk(len(di),T,252,N)]; A=np.maximum(I+(B-1)*(I-di.mean())+U[blk(len(U),T,21,N),rng.integers(0,10,N)[None,:]]+al/252,-.5); F=np.full(T,.02/252); me=np.arange(T)%21==20
    TG=targets(A,I,None,vT); TG["F5"]=f5(A,I,me); TG["80/20"]=(const(.8,T,1)+np.zeros((T,N)),const(.2,T,N)); TG["AI100"]=(const(1.,T,N),const(0.,T,N)); W0={**{k:(v,1-v) for k,v in CTR.items()},"F5":(.8,.2),"80/20":(.8,.2),"AI100":(1,0)}; ei=np.log1p(I).sum(0); O={}
    for k in ["AI100","80/20","F5"]+NM:
        o,W,E,_,_,_=run(*TG[k],A,I,F,CA[g],w0=W0[k]); rel=np.log1p(o).sum(0)-ei; q=(np.exp(np.percentile(rel,[5,50,95]))-1)*100; O[k]=[float((rel<0).mean()*100),*map(float,q),float(W.mean()*100)]; print("%s 우위 %+.1f %-6s 뒤질 %2.0f%% 상대 5/50/95 %+.0f/%+.0f/%+.0f AI %.0f%%"%(g,al*100,k,*O[k]),flush=True)
    json.dump(O,open("out/flexnull_%s_%s.json"%(g,sys.argv[3]),"w"))
if __name__=="__main__" and sys.argv[1]=="today":
    P={}
    for g in ("us","kr"):
        i,mf,vT=ctx(g); P[g]={}
        for lab,uni in (("표본밖(UNSEEN·THIRD)","UT"),("실전 종목 풀(KNOWN·부풀림)","K")):
            A,_=loadg(g,uni); ix=A.index; I=np.repeat(i.reindex(ix).fillna(0).values[:,None],A.shape[1],1); A=A.values; w=targets(A,I,np.repeat(mf.reindex(ix,method="ffill").values[:,None],A.shape[1],1),vT)["C8"][0]; F=rfr(g,ix); o,W,E,_,_,_=run(w,1-w,A,I,F,CA[g],w0=(.75,.25)); y=W[-252:]; H=(np.log(w/(1-w))-np.log(3))/2
            tr=[(abs(np.diff(W[-252:,j]))>.045).sum() for j in range(A.shape[1])]
            P[g][lab]=dict(date=str(ix[-1].date()),target_today=float(w[-1].mean()),target_range=[float(w[-1].min()),float(w[-1].max())],H_today=float(H[-1].mean()),last1y_target=dict(min=float(w[-252:].mean(1).min()),median=float(np.median(w[-252:].mean(1))),max=float(w[-252:].mean(1).max())),last1y_path_minmax=[float(w[-252:].min()),float(w[-252:].max())],trades_last1y_mean=float(np.mean(tr)),all_min=float(w.min()),all_max=float(w.max())); print(g,lab,json.dumps(P[g][lab],ensure_ascii=False))
    json.dump(P,open("out/flex_today.json","w"),ensure_ascii=False,indent=1)
