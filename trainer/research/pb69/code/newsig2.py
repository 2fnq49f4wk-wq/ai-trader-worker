"""2차 후보 신호. 모두 t 종가까지. H: 보유 · F: 거르개(c 안정 · n 없음)"""
import numpy as np, pandas as pd, signals as G
from panel import bars
A=G.A; X=G.X; new=G.new; up=G.up; PD=pd.DataFrame
META={a:(int(b),c) for a,b,c in (x.split(":") for x in """SEC_LEADNET:40:c PEER_MOM:60:c DELAY_CATCH:20:c FOREIGN_UNDER:20:n SEC_VOLUME:40:c SEC_SEASON:20:c HALLOWEEN_CYC:60:c SUMMER_DEF:60:c QTR_WINNER:60:c SEC_MOM6:60:c MOM_CALM:60:c WIN_LOWBETA:60:c MOM_ACC:60:c MONTHS_UP:60:c RANK_JUMP:60:c SEC_HI52:60:c FRESH_HIGH:60:c ATH_BREAK:60:c ATTN_RISE:40:c UP_CONVEX:60:c TAIL_LOW:60:c IVOL_DROP:60:c DD_SHALLOW:60:c RECOVER_FIRST:60:n FX_BETA:60:c CURVE_BETA:60:c VIX_BETA:40:n RATE_FALL:60:c OIL_FALL:60:c COPGOLD_BETA:60:c CHINA_BETA:60:c PANIC_RELIEF:40:n DISP_REV:20:n NARROW_DEF:60:c BROAD_WASHOUT:60:n CLOSE_STRONG:40:c OVN_STRONG:60:c UPDOWN_VOL:60:c TURN_STEADY:60:c LIQ_RANK_UP:60:c VWAP_HOLD:60:c HV1Y:60:n SELLER_GONE:60:c ASC_TRI:60:c INV_HS:60:c FLAG:40:c RETRACE_HALF:40:c RETEST:60:c MA_CONVERGE:60:c SHADOW3:20:n TD9:20:n WEEK5UP:40:c HALF_BACK:60:c SECOND_TRY:60:c BIG_LEAD:60:c TREND_TYPE:40:c REV_TYPE:20:n EARN_REPEAT:20:c PEER_NEWS:40:c TIME_BASE:60:c GAP_CLUSTER:60:c NEWS_MOM:60:c AGAINST_SECTOR:60:c BALANCED_MOM:60:c""".split())}
CYC_=("CYC","IND","MAT")
def signals(D,g,ix,age,liq,ext):
    c,h,l,o,v=(D[k] for k in("close","high","low","open","volume")); cal=c.index; T,N=c.shape; S={}
    pc=lambda n,x=c:x.pct_change(n,fill_method=None); ma=lambda n:c.rolling(n).mean(); mx=lambda x,n:x.rolling(n,min_periods=int(n*.8)).max(); mn=lambda x,n:x.rolling(n,min_periods=int(n*.8)).min()
    B=lambda s:PD(np.repeat(np.asarray(s,dtype=bool)[:,None],N,1),cal,c.columns); ser=lambda x:pd.Series(x,cal)
    r=pc(1); x0=r.clip(-.35,.35).fillna(0); mk=r.clip(-.35,.35).mean(axis=1).fillna(0); m20,m50,m200=ma(20),ma(50),ma(200); r5,r20,r60,r120=pc(5),pc(20),pc(60),pc(120); m12=c.shift(21)/c.shift(252)-1; M12=X(m12)
    vr=v/v.shift(1).rolling(20,min_periods=15).mean(); v20=v.rolling(20,min_periods=15).mean(); v250=v.rolling(250,min_periods=200).mean(); pos=((c-l)/(h-l).where(h>l)).fillna(.5); a14=G.atr(D,14); hp=h.shift(1); hi252=mx(h,252); lo252=mn(l,252); gap=o/c.shift(1)-1
    sec=pd.Series({x:G.SEC[g].get(x,{}).get("sec","NA") for x in c.columns}); big=pd.Series({x:G.SEC[g].get(x,{}).get("big","NA") for x in c.columns}); gm=lambda x:x.T.groupby(sec).mean().T; back=lambda e:PD({s:e[sec[s]] for s in c.columns},cal); sm=lambda x:back(gm(x)); srk=lambda x:x.T.groupby(sec).rank(pct=True).T; rel=lambda x:x.sub(x.mean(axis=1),axis=0)
    isb=lambda *a:PD(np.repeat(big.isin(a).values[None],T,0),cal,c.columns)
    def ex(x,n): return x.astype(float).rolling(n,min_periods=1).max()>0
    def beta(y,n=250,z=x0):
        y=ser(np.asarray(y,float)).fillna(0); my=y.rolling(n).mean(); vy=(y*y).rolling(n).mean()-my**2; return z.mul(y,axis=0).rolling(n).mean().sub(z.rolling(n).mean().mul(my,axis=0)).div(vy.where(vy>1e-14),axis=0)
    ixs=ser(ix); ir=ixs.pct_change(fill_method=None); lag=0 if g=="us" else 1; M=lambda s,k=lag:G.xs(s,cal,k,bars); bm=beta(mk); res=x0.sub(bm.mul(mk,axis=0)); L_=PD(liq,cal,c.columns); qs=np.asarray(cal.year*4+cal.quarter); st=np.nonzero(np.r_[True,np.diff(qs)!=0])[0]; qe=np.r_[st[1:],T]; ym=np.asarray(cal.year*12+cal.month-1); ar=ser(np.arange(T))
    # 소식 전파
    SR=gm(x0); s5=SR.rolling(5).sum(); s5=s5.sub(s5.mean(axis=1),axis=0); sc=list(SR.columns); sig=np.zeros((T,len(sc)),bool); V=s5.fillna(0).values
    for a,b in zip(st,qe):
        if a<520: continue
        P=V[a-500:a-5]; Q=V[a-495:a]; P=(P-P.mean(0))/(P.std(0)+1e-9); Q=(Q-Q.mean(0))/(Q.std(0)+1e-9); C=P.T@Q/len(P); np.fill_diagonal(C,-1); ld=C.argmax(0); sig[a:b]=(V[a:b][:,ld]>=.02)&(C.max(0)>=.05)&(V[a:b]<=.005)
    S["SEC_LEADNET"]=A(back(PD(sig,cal,sc)),c>m50)
    PM=np.full((T,N),np.nan); R0=x0.values; M6=r120.fillna(0).values
    for a,b in zip(st,qe):
        if a<251: continue
        W=R0[a-250:a]-R0[a-250:a].mean(1,keepdims=True); sd=W.std(0); u=(W-W.mean(0))/np.where(sd>1e-9,sd,np.inf); C=(u.T@u)/250; np.fill_diagonal(C,-1); p=np.argsort(-C,1,kind="stable")[:,:10]; PM[a:b]=M6[a:b][:,p].mean(2)
    S["PEER_MOM"]=A(X(PD(PM,cal,c.columns))>=.9,X(r120)<.9)
    l1=beta(mk.shift(1)); S["DELAY_CATCH"]=A(X(l1)>=.9,B(mk.rolling(5).sum()>=.02),r5.lt(mk.rolling(5).sum(),axis=0),c>m200)
    fr=(M("^GSPC",1) if g!="us" else M("^N225",0)).pct_change(fill_method=None); fb=beta(fr); S["FOREIGN_UNDER"]=A(B(fr>=.012),X(fb)>=.7,x0.lt(fb.mul(fr,axis=0)),r<=.005,c>m50)
    sv=sm((v20/v250).clip(upper=5)); S["SEC_VOLUME"]=A(sv>=1.3,rel(sm(r20))>0,(v20/v250)<1,c>m50)
    ME=(1+SR).cumprod().groupby(ym).last(); MR=ME.pct_change(fill_method=None); MR=MR.sub(MR.mean(axis=1),axis=0); q={}
    for k in np.unique(ym): z=[MR.loc[k+1-12*i] for i in range(1,8) if (k+1-12*i) in MR.index[1:]]; q[k]=sum(z)/len(z) if len(z)>=2 else pd.Series(np.nan,sc)
    S["SEC_SEASON"]=A(back(PD([q[k].values for k in ym],cal,sc).rank(axis=1,pct=True))>=.85,B(cal.day>=25),c>m200)
    S["PEER_NEWS"]=A(back(gm(ex((vr>=2)&(r>=.04),10).astype(float)))>=.2,~ex((vr>=1.5)&(r.abs()>=.03),20),c>m50)
    S["HV1Y"]=A(v>=v.rolling(250,min_periods=200).max(),r>=.03,pos>=.6); bst=(vr>=2)&(r.abs()>=.03); S["NEWS_MOM"]=A(X(x0.where(bst,0.).rolling(120).sum())>=.9); S["GAP_CLUSTER"]=A((gap>=.01).astype(float).rolling(20).sum()>=4,gap.clip(-.3,.3).rolling(20).sum()>.03,c>m50)
    S["EARN_REPEAT"]=A(ex((vr>=2)&(r>=.03),8).shift(52,fill_value=False),c>c.shift(60),~ex(bst,20),c>m50)
    # 시기
    mo=cal.month; S["HALLOWEEN_CYC"]=A(B((mo==11)&(cal.day<=10)),isb(*CYC_),c>m50); S["SUMMER_DEF"]=A(B((mo==5)&(cal.day<=10)),isb("STAPLE","HEALTH","ENUT","REIT"),c>m50)
    qd=ar-ar.groupby(qs).transform("first"); ql=c.ffill().groupby(qs).last(); qr=(ql/ql.shift(1)-1).shift(1); QR=PD(qr.reindex(qs).values,cal,c.columns); S["QTR_WINNER"]=A(B((qd<=2)&(ar>130)),X(QR)>=.9)
    # 모멘텀
    gs=lambda n:back(gm(pc(n)).rank(axis=1,pct=True)); S["SEC_MOM6"]=A(gs(120)>=.85,X(r120)<.8,c>m50); iv=ir.rolling(20).std(); S["MOM_CALM"]=A(B(iv<=iv.rolling(500,min_periods=250).quantile(.4)),M12>=.9); S["WIN_LOWBETA"]=A(M12>=.8,X(bm)<=.4)
    S["MOM_ACC"]=A(X(r60-r60.shift(60))>=.9,r60>0,c>m200); up12=sum(((c.shift(21*i)/c.shift(21*i+21)-1)>0).astype(float) for i in range(12)); S["MONTHS_UP"]=A(up12>=10,c>m50); S["RANK_JUMP"]=A(M12-M12.shift(60)>=.4,M12>=.6,c>m50)
    sh=gm(c/hi252); S["SEC_HI52"]=A(back(sh.rank(axis=1,pct=True))>=.85,c/hi252<.95,c>m200); S["FRESH_HIGH"]=A(ex(h>=hi252,20),c/hi252<=.95,c/hi252>=.88,c>hp); cm=h.cummax().shift(1); S["ATH_BREAK"]=A(c>cm,PD(age,cal,c.columns)>=700,(h>=cm).astype(float).shift(1).rolling(60).max()==0)
    vrt=X((r5.clip(-.5,.5).rolling(250).var())/(5*x0.rolling(250).var())); S["BALANCED_MOM"]=A(*[X(k)>=.65 for k in(r5,r20,r60,r120,pc(250))]); S["AGAINST_SECTOR"]=A(gs(60)<=.25,srk(r60)>=.9,r60>0); S["TREND_TYPE"]=A(vrt>=.9,r20>0,c>m50); S["REV_TYPE"]=A(vrt<=.2,X(r5)<=.1,c>m200)
    S["WEEK5UP"]=A(*[c.shift(5*i)>c.shift(5*i+5) for i in range(5)],r20<=.12,c>m50)
    # 위험
    dn=mk<0; S["UP_CONVEX"]=A(X(beta(mk.where(~dn,0.))-beta(mk.where(dn,0.)))>=.9,c>m50); S["TAIL_LOW"]=A(X(-x0.rolling(250).quantile(.02))<=.1,c>m50); S["IVOL_DROP"]=A(X(res.rolling(20).std()/res.rolling(250).std())<=.1,c>m200); S["DD_SHALLOW"]=A(X((c/mx(c,120)-1).rolling(120).min())>=.9,r120>0)
    S["RECOVER_FIRST"]=A(B(ixs/ixs.rolling(120,min_periods=60).max()-1<=-.06),c>=mx(h,120)*.99)
    # 바깥 변수
    def mb(y,sign=1,diff=False,n=20):
        d=y.diff() if diff else y.pct_change(fill_method=None); t=y-y.shift(n) if diff else y/y.shift(n)-1; z=sign*t/(d.rolling(250,min_periods=120).std()*n**.5); return A(B(z>=.75),X(sign*beta(d.clip(-.5,.5)))>=.9)
    fx={"kr":"KRW=X","jp":"JPY=X","cn":"CNY=X"}; S["FX_BETA"]=mb(M(fx[g]) if g!="us" else 1/M("JPY=X")); S["CURVE_BETA"]=mb(M("^TNX")-M("^IRX"),diff=True); S["VIX_BETA"]=mb(M("^VIX"),-1); S["RATE_FALL"]=mb(M("^TNX"),-1,True); S["OIL_FALL"]=mb(M("CL=F").where(lambda x:x>1).ffill(),-1); S["COPGOLD_BETA"]=mb(M("HG=F")/M("GC=F")); S["CHINA_BETA"]=mb(M("^HSI",1) if g=="cn" else M("000001.SS",lag))
    vx=M("^VIX"); vm=vx.rolling(40).max(); rl=(vx<=.7*vm)&(vm>=28); S["PANIC_RELIEF"]=A(B(rl&~rl.shift(1,fill_value=False)),c/hi252<=.7); dsp=r20.std(axis=1); S["DISP_REV"]=A(B(dsp>=dsp.rolling(500,min_periods=250).quantile(.9)),X(r20)<=.1,c>c.shift(1)); ab=(c>m50).where(c.notna()).astype(float).mean(axis=1); a2=(c>m200).where(c.notna()).astype(float).mean(axis=1)
    S["NARROW_DEF"]=A(B((ixs>=.97*ixs.rolling(120).max())&(ab<=.45)),X(bm)<=.3,c>m50); S["BROAD_WASHOUT"]=A(B((a2<=.3)&(ab>ab.shift(5))),X(c/hi252)>=.85); ew=(1+mk).cumprod(); S["BIG_LEAD"]=A(B(ixs/ixs.shift(60)>ew/ew.shift(60)),X(L_)>=.9,r60>0,c>m50)
    # 수급
    S["CLOSE_STRONG"]=A(X(pos.rolling(20).mean())>=.95,c>m50); ov=np.log(o/c.shift(1)).clip(-.3,.3).fillna(0).rolling(60).sum(); S["OVN_STRONG"]=A(X(ov)>=.9,np.log(c/o).clip(-.3,.3).fillna(0).rolling(60).sum()>=-.02); uv=v.where(r>0,0.).rolling(50).sum()/v.where(r<0,0.).rolling(50).sum(); S["UPDOWN_VOL"]=A(new(uv>=1.6),c>m50); cvv=v.rolling(120,min_periods=100).std()/v.rolling(120,min_periods=100).mean(); S["TURN_STEADY"]=A(X(cvv)<=.1,c>m200)
    LR=X(L_); S["LIQ_RANK_UP"]=A(LR-LR.shift(250)>=.15,X(r20)<=.8,c>m50); vw=(c*v).rolling(20).sum()/v.rolling(20).sum(); S["VWAP_HOLD"]=new((l>vw.shift(1)).astype(float).rolling(15).min()>0); S["ATTN_RISE"]=A(X(v20/v250)>=.9,r20.abs()<=.05,c>m200); S["SELLER_GONE"]=A(ex(v20<=1.02*v20.rolling(250,min_periods=200).min(),10),c<=1.15*lo252,up(c,m20))
    # 모양
    b1=mn(l,20); b2,b3=b1.shift(20),b1.shift(40); t1=mx(hp,20); t2=t1.shift(20); S["ASC_TRI"]=A(b1>1.02*b2,b2>1.02*b3,(t1/t2-1).abs()<=.025,c>np.maximum(t1,t2)); z1,z2,z3=b1.shift(3),b1.shift(23),b1.shift(43); nk=mx(hp,40); S["INV_HS"]=A(z2<=.95*np.minimum(z1,z3),(z1/z3-1).abs()<=.05,c>nk*.995,mx(h,120)>1.05*nk)
    fl=c.shift(1)/mx(h,10).shift(1)-1; S["FLAG"]=A(c.shift(8)/c.shift(18)-1>=.12,fl<=-.02,fl>=-.08,v.shift(1).rolling(6).mean()<v.shift(8).rolling(10).mean(),c>mx(hp,3)); hh=mx(h,40); ll=mn(l,80).shift(20); rt=(hh-c.shift(1))/(hh-ll); S["RETRACE_HALF"]=A(hh/ll-1>=.25,rt>=.4,rt<=.6,c>hp,c>m200)
    h120=mx(hp,120); bk=c>h120; lv=h120.where(bk&~ex(bk,20).shift(1,fill_value=False)).ffill(limit=40); S["RETEST"]=A(~ex(bk,10),lv.notna(),l<=1.01*lv,c>lv,c>o); m5,m60=ma(5),ma(60); sp=np.maximum(np.maximum(m5,m20),m60)/np.minimum(np.minimum(m5,m20),m60)-1; S["MA_CONVERGE"]=A(sp.shift(1)<=.015,c>1.02*np.maximum(m20,m60),vr>=1.3)
    sd=((np.minimum(c,o)-l)>=.5*(h-l))&(h-l>=.7*a14)&(c<m20); S["SHADOW3"]=A(sd.astype(float).rolling(10).sum()>=3,sd); lo4=c<c.shift(4); S["TD9"]=A(lo4.astype(float).rolling(9).sum()==9,~(lo4.shift(9,fill_value=True)))
    dl=mn(l,120); dh=mx(h,250); hf=(c-dl)/(dh-dl); S["HALF_BACK"]=A(dl/dh<=.7,up(hf,hf*0+.5),c>m50); h60=mx(hp,60); b6=c>h60; fa=ex(b6,20).shift(5,fill_value=False)&(c<m20); S["SECOND_TRY"]=A(b6,~ex(b6,8).shift(1,fill_value=False),ex(fa,30)); S["TIME_BASE"]=A(lo252/hi252<=.7,mn(l,60)>1.03*lo252,up(c,h60),c<=.85*hi252)
    assert set(S)==set(META),set(S)^set(META); return {k:S[k].reindex(columns=c.columns).fillna(False).values.astype(bool) for k in META}
