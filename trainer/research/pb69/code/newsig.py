"""신규 후보 매매법 신호. 모두 t 종가까지의 자료만 쓴다. F: 거르개(c=변동성 안정 · n=없음), H: 보유 거래일"""
import numpy as np, pandas as pd, signals as G
from panel import bars
A=G.A; X=G.X; E=G.E; new=G.new; up=G.up; PD=pd.DataFrame
META={k:(h,f) for k,h,f in (x.split(":") for x in """DRIFT_WAIT:60:c BADNEWS_RECLAIM:40:n FIP_SMOOTH:60:c RESID_MOM:60:c ECHO_MOM:60:c SEASON_SAME:20:c IND_LEADLAG:20:c FOREIGN_PEER:20:c PAIR_CATCH:20:n LOW_BETA:60:c IVOL_LOW:60:c LOW_MAX:60:c LTREV_TURN:60:c BASE_BRK:60:c TAXLOSS_JAN:20:n MONTHEND_LOSER:20:n INTRADAY_ACC:40:c CMF_QUIET:40:c OBV_LEAD:40:c LIQ_IMPROVE:60:c VOL_PREM:20:c VCP:60:c CUP_HANDLE:60:c W_BOTTOM:60:c SPRING:40:n INSIDE_WEEK:40:c TIGHT3W:60:c POCKET:40:c FTD_LEADER:60:n BREADTH_BETA:40:n RISKOFF_LOWBETA:40:n CREDIT_BETA:40:n RATE_BETA:60:c OIL_BETA:60:c COPPER_BETA:60:c GOLD_BETA:60:c SOX_BETA:40:c LOW_CORR:60:c NEG_SKEW:60:c DOWN5:20:n STEALTH_UP:40:c GAP_SUPPORT:40:c GAPDN_REV:20:n BIGBAR_HOLD:40:n IND_RELREV:20:n SEC_TURN:60:c YOUNG_HI:60:c SMALL_MOM:60:c QUIET_WINNER:60:c EFF_RATIO:60:c MA200_RECLAIM:60:c GOLDEN_X:60:c COPPOCK:60:c HAMMER:20:n ENGULF:20:n SOLDIERS3:40:c CGO_HIGH:60:c VWAP_RECLAIM:60:c VOL_QUIET:60:c EARN_PREMIUM:20:c DOWNDAY_STRONG:60:c SHOCK_ABSORB:40:n CLIMAX:20:n FIRST_PULL:60:c RSLINE_LEAD:60:c SEC_FIRST_HI:60:c SEC_CLUSTER:40:c OVERREACT_STABLE:40:n PV_DIVERGE:20:c""".split())}
META={k:(int(h),f) for k,(h,f) in META.items()}
def secret_daily(c,g):
    r=c.pct_change(fill_method=None).clip(-.35,.35); s=pd.Series({x:G.SEC[g].get(x,{}).get("sec","NA") for x in c.columns}); return r.T.groupby(s).mean().T
def signals(D,g,ix,age,liq,ext):
    """ext: 다른 시장 업종 일수익 {시장: 날짜×업종}"""
    c,h,l,o,v=(D[k] for k in("close","high","low","open","volume")); cal=c.index; T,N=c.shape; S={}
    pc=lambda n,x=c:x.pct_change(n,fill_method=None); ma=lambda n:c.rolling(n).mean(); mx=lambda x,n:x.rolling(n,min_periods=int(n*.8)).max(); mn=lambda x,n:x.rolling(n,min_periods=int(n*.8)).min()
    B=lambda s:PD(np.repeat(np.asarray(s,dtype=bool)[:,None],N,1),cal,c.columns); Z=lambda s:PD(np.repeat(np.asarray(s,dtype=float)[:,None],N,1),cal,c.columns)
    r=pc(1); rc=r.clip(-.35,.35); mk=rc.mean(axis=1); m20,m50,m200=ma(20),ma(50),ma(200); r5,r20,r60,r120=pc(5),pc(20),pc(60),pc(120); m12=c.shift(21)/c.shift(252)-1
    vr=v/v.shift(1).rolling(20,min_periods=15).mean(); v20,v60=v.rolling(20,min_periods=15).mean(),v.rolling(60,min_periods=40).mean(); pos=((c-l)/(h-l).where(h>l)).fillna(.5); a14=G.atr(D,14); hp=h.shift(1); lp=l.shift(1); hi252=h.rolling(252,min_periods=200).max(); lo252=l.rolling(252,min_periods=200).min(); gap=o/c.shift(1)-1
    x0=rc.fillna(0); mkz=Z(mk); xm=lambda n:x0.rolling(n).mean(); 
    def beta(y,n=250):
        """종목 일수익의 y(시장 공통 일변화) 민감도"""
        y=pd.Series(y,index=cal).fillna(0); my=y.rolling(n).mean(); vy=(y*y).rolling(n).mean()-my**2; return x0.mul(y,axis=0).rolling(n).mean().sub(x0.rolling(n).mean().mul(my,axis=0)).div(vy.where(vy>1e-14),axis=0)
    def expmax(x,n): return x.astype(float).rolling(n,min_periods=1).max()>0
    bt=beta(mk); res=x0-bt*mkz; sec=pd.Series({x:G.SEC[g].get(x,{}).get("sec","NA") for x in c.columns}); big=pd.Series({x:G.SEC[g].get(x,{}).get("big","NA") for x in c.columns})
    sm=lambda x:x.T.groupby(sec).transform("mean").T; srk=lambda x:x.T.groupby(sec).rank(pct=True).T
    ixs=pd.Series(ix,index=cal); ir=ixs.pct_change(fill_method=None); lag=0 if g=="us" else 1; M=lambda s:G.xs(s,cal,lag,bars)
    # ── 소식·흐름이 천천히 퍼짐
    ev=(r>=.05)&(vr>=3); evl=l.where(ev).ffill(limit=10); S["DRIFT_WAIT"]=A(ev.shift(10,fill_value=False),mn(c,10)>=l.shift(10),c>=c.shift(10))
    bd=(gap<=-.04)&(vr>=2); pcx=c.shift(1).where(bd).ffill(limit=10); S["BADNEWS_RECLAIM"]=A(pcx.notna(),~bd,up(c,pcx)|((c>pcx)&(c.shift(1)<=pcx)))
    sgn=(np.sign(x0).rolling(252,min_periods=200).mean().shift(21)); idc=-np.sign(m12)*sgn; S["FIP_SMOOTH"]=A(X(m12)>=.7,X(idc.where(X(m12)>=.7))<=.3)
    rs=res.rolling(231).sum().shift(21)/(res.rolling(231).std().shift(21)*231**.5); S["RESID_MOM"]=A(X(rs)>=.9)
    eo=c.shift(126)/c.shift(252)-1; S["ECHO_MOM"]=A(X(eo)>=.9,X(pc(126))<.8,c>m200)
    ym=cal.year*12+cal.month-1; ME=c.ffill().groupby(ym).last(); MR=ME.pct_change(fill_method=None); q={}
    for k in np.unique(ym):
        z=[MR.loc[k+1-12*i] for i in range(1,6) if (k+1-12*i) in MR.index[1:]]; q[k]=(pd.concat(z,axis=1).mean(axis=1).where(pd.concat(z,axis=1).notna().sum(axis=1)>=2) if len(z)>=2 else pd.Series(np.nan,c.columns))
    SS=PD([q[k].values for k in ym],cal,c.columns); S["SEASON_SAME"]=A(X(SS)>=.9,B(cal.day>=25))
    L_=PD(liq,cal,c.columns); lead=srk(L_)>=.7; ld5=r5.where(lead).T.groupby(sec).transform("mean").T; S["IND_LEADLAG"]=A(ld5.sub(r5.mean(axis=1),axis=0)>=.03,~lead,r5<sm(r5),r5.sub(r5.mean(axis=1),axis=0)<=0,c>m200)
    fx=[]
    for k,e in ext.items():
        if k==g: continue
        e=(1+e.fillna(0)).cumprod(); i=e.index.union(cal); e=e.reindex(i).ffill().reindex(cal).shift(lag); fx.append(e.pct_change(20,fill_method=None))
    cs=sorted(set().union(*[set(e.columns) for e in fx])); w=np.nanmean(np.stack([e.reindex(columns=cs).values for e in fx]),0); w=PD(w,cal,cs); w=w.sub(w.mean(axis=1),axis=0); fo=PD({s:(w[sec[s]] if sec[s] in w else np.nan) for s in c.columns},cal); ds=sm(r20).sub(r20.mean(axis=1),axis=0); S["FOREIGN_PEER"]=A(fo>=.04,ds<fo-.02,c>m50)
    zz=np.full((T,N),np.nan); qs=cal.year*4+cal.quarter; st=np.nonzero(np.r_[True,np.diff(qs)!=0])[0]; R0=x0.values; bg=pd.factorize(big)[0]
    for a,b in zip(st,np.r_[st[1:],T]):
        if a<251: continue
        W=R0[a-250:a]; sd=W.std(0); u=(W-W.mean(0))/np.where(sd>1e-9,sd,np.inf); C=(u.T@u)/250; C[bg[:,None]!=bg[None]]=-1; np.fill_diagonal(C,-1); p=np.argsort(-C,1,kind="stable")[:,:5]; cm=np.take_along_axis(C,p,1).mean(1); Y=R0[a-120:b]; d=Y-Y[:,p].mean(2); d=PD(d); z=(d.rolling(60).sum()/(d.rolling(60).std()*60**.5)).values[120:].copy(); z[:,cm<.4]=np.nan; zz[a:b]=z
    zz=PD(zz,cal,c.columns); S["PAIR_CATCH"]=A(zz<=-2,c>c.shift(1))
    # ── 위험을 덜 지거나 복권 성격을 피함
    bm=beta(mk); iv=res.rolling(60).std(); S["LOW_BETA"]=A(X(bm)<=.1,c>m200); S["IVOL_LOW"]=A(X(iv)<=.1,m12>0); mx20=r.rolling(20,min_periods=15).max(); S["LOW_MAX"]=A(X(mx20)<=.1,X(r60)>=.5)
    sdx=x0.rolling(60).std(); z3=x0-x0.rolling(60).mean(); sk=((x0**3).rolling(60).mean()-3*x0.rolling(60).mean()*(x0**2).rolling(60).mean()+2*x0.rolling(60).mean()**3)/sdx**3; S["NEG_SKEW"]=A(X(sk)<=.1,c>m50)
    xs_=x0.sub(0); cr=xs_.mul(mk.fillna(0),axis=0).rolling(120).mean().sub(xm(120).mul(mk.rolling(120).mean(),axis=0)).div(mk.rolling(120).std(),axis=0)/x0.rolling(120).std(); S["LOW_CORR"]=A(X(cr)<=.1,r60>0)
    # ── 오래 눌린 뒤 바뀜
    S["LTREV_TURN"]=A(X(c.shift(250)/c.shift(700)-1)<=.3,up(c,m200),r60>0)
    rg60=(mx(hp,60)/mn(lp,60)-1); S["BASE_BRK"]=A(rg60<=.25,mn(lp,60)<=1.3*lo252,c>mx(hp,60),vr>=1.5)
    yh=c.ffill().groupby(cal.year).transform("first"); S["TAXLOSS_JAN"]=A(B((cal.month==12)&(cal.day>=15)),X(c/yh-1)<=.1)
    mh=c.ffill().groupby(ym).transform("first"); S["MONTHEND_LOSER"]=A(B(cal.day>=26),X(c/mh-1)<=.1,c>m200)
    # ── 누가 사고 있나(거래량·하루 안 흐름)
    intr=np.log(c/o).clip(-.3,.3).fillna(0).rolling(60).sum(); ov=np.log(o/c.shift(1)).clip(-.3,.3).fillna(0).rolling(60).sum(); S["INTRADAY_ACC"]=A(X(intr)>=.9,ov<0)
    mf=((2*pos-1)*v).rolling(20).sum()/v.rolling(20).sum(); S["CMF_QUIET"]=A(mf>=.2,r20.abs()<=.04,c>m200)
    ob=(np.sign(x0)*v.fillna(0)).cumsum(); S["OBV_LEAD"]=A(new(ob>=ob.rolling(120).max()),c<.97*mx(h,120),c>m50)
    am=(r.abs()/(c*v).where(v>0)); S["LIQ_IMPROVE"]=A(am.rolling(20,min_periods=15).mean()<=.5*am.rolling(120,min_periods=80).mean().shift(20),r60>0,r60<=.3,c>m50)
    S["VOL_PREM"]=A(v>=v.rolling(50,min_periods=40).quantile(.98),r.abs()<=.01,c>m50)
    w1=(mx(h,10)/mn(l,10)-1).shift(1); w2=(mx(h,10)/mn(l,10)-1).shift(11); w3=(mx(h,20)/mn(l,20)-1).shift(21); S["VCP"]=A(w1<.8*w2,w2<.9*w3,c>=.85*hi252,v.shift(1).rolling(10).mean()<v60,c>mx(hp,10))
    hh=mx(h.shift(40),90); lw=mn(l.shift(10),60); S["CUP_HANDLE"]=A(lw/hh-1<=-.15,lw/hh-1>=-.40,mx(hp,15)>=.95*hh,mn(lp,10)/mx(hp,15)-1<=-.03,mn(lp,10)/mx(hp,15)-1>=-.12,c>mx(hp,5))
    l1=mn(l.shift(25),35); l2=mn(l.shift(3),20); md_=mx(h.shift(10),30); S["W_BOTTOM"]=A((l2/l1-1).abs()<=.03,l1<=1.05*lo252.shift(3),md_>=1.08*np.maximum(l1,l2),up(c,md_))
    sp=mn(lp,60); S["SPRING"]=A(l<sp,c>sp,pos>=.6,vr>=1.2)
    k=6; wH=mx(h,5); wL=mn(l,5); S["INSIDE_WEEK"]=A(wH.shift(1)<wH.shift(6),wL.shift(1)>wL.shift(6),up(c,wH.shift(6)),c>m50)
    S["TIGHT3W"]=A((c/c.shift(5)-1).abs()<=.015,(c.shift(5)/c.shift(10)-1).abs()<=.015,c.shift(10)/c.shift(60)-1>=.15)
    dv=v.where(r<0,0.); S["POCKET"]=A(r>0,v>dv.shift(1).rolling(10).max(),l<=1.02*m50,c>m50,c>m200)
    # ── 시장 전체가 바뀌는 때
    av=vr.median(axis=1); lowd=ixs<=ixs.rolling(40).min(); dl=pd.Series(np.arange(T),cal).where(lowd).ffill(); since=np.arange(T)-dl; ftd=(ir>=.012)&(av>av.shift(1))&(since>=3)&(since<=10)&(ixs/ixs.rolling(60).max()-1<=-.06); S["FTD_LEADER"]=A(B(expmax(ftd,3)),X(c/hi252)>=.9)
    br=(r>0).where(r.notna()).astype(float).mean(axis=1).ewm(span=10,adjust=False).mean(); th=(br>=.58)&(br.rolling(12).min()<=.42); S["BREADTH_BETA"]=A(B(expmax(th&~th.shift(1,fill_value=False),3)),X(bm)>=.9)
    vx=M("^VIX"); S["RISKOFF_LOWBETA"]=A(B((vx>1.2*vx.rolling(50).mean())),X(bm)<=.2,r20.gt(r20.mean(axis=1),axis=0))
    hy=M("HYG")/M("IEF"); cu=(hy>hy.rolling(50).mean()); S["CREDIT_BETA"]=A(B(expmax(cu&~cu.shift(1,fill_value=False),5)),X(bm)>=.8,X(r60)<=.5)
    # ── 바깥 값(금리·기름·구리·금·반도체)에 민감한 종목
    def mb(s,diff=False,n=20):
        y=M(s); d=y.diff() if diff else y.pct_change(fill_method=None); t=y-y.shift(n) if diff else y/y.shift(n)-1; sd=d.rolling(250,min_periods=120).std()*n**.5; b=beta(d.clip(-5*d.std() if False else -.5,.5)); z=t/sd; return A(B(z>=.75),X(b)>=.9)
    S["RATE_BETA"]=mb("^TNX",True); S["OIL_BETA"]=mb("CL=F"); S["COPPER_BETA"]=mb("HG=F"); S["GOLD_BETA"]=mb("GC=F"); S["SOX_BETA"]=mb("^SOX")
    # ── 짧은 눌림·되돌림
    dn=(c<c.shift(1)); S["DOWN5"]=A(dn,*[dn.shift(i,fill_value=False) for i in range(1,5)],c>m200)
    S["STEALTH_UP"]=A((r>0).astype(float).rolling(10).sum()>=8,r.rolling(10).max()<=.025,c>m50)
    gb=(gap>=.02)&(l>c.shift(1))&(vr>=1.2); gt=o.where(gb).ffill(limit=20); gf=c.shift(1).where(gb).ffill(limit=20); S["GAP_SUPPORT"]=A(~expmax(gb,4),gt.notna(),l<=1.01*gt,c>gf,c>o,mn(l,5)>gf)
    S["GAPDN_REV"]=A(gap<=-.03,c>o,pos>=.75); bb=(r>=.08)&(vr>=2); mid=((h+l)/2).where(bb).ffill(limit=8); S["BIGBAR_HOLD"]=A(bb.shift(7,fill_value=False),~expmax(bb,6),mn(c,7)>=mid,v.rolling(5).mean()<.6*v.shift(7))
    rr=r20-sm(r20); S["IND_RELREV"]=A(rr<=-.10,sm(r20)>0,c>c.shift(1))
    se=sm(r20).sub(r20.mean(axis=1),axis=0); s1=sm(r120).sub(r120.mean(axis=1),axis=0); S["SEC_TURN"]=A(s1.shift(20)<=-.05,se>=.03,c>m50,up(c,mx(hp,20)))
    ag=PD(age,cal,c.columns); S["YOUNG_HI"]=A(ag<=1000,c>mx(hp,120)); S["SMALL_MOM"]=A(X(L_)<=.3,X(pc(126))>=.8,c>m50)
    S["QUIET_WINNER"]=A(X(m12)>=.7,X(v60/v.rolling(250,min_periods=200).mean())<=.3,c>m50); S["EFF_RATIO"]=A(X((c-c.shift(60)).abs()/c.diff().abs().rolling(60).sum())>=.9,r60>0)
    S["MA200_RECLAIM"]=A(up(c,m200),(c<m200).astype(float).shift(1).rolling(60).mean()>=.95,m200>=.98*m200.shift(40)); S["GOLDEN_X"]=A(up(m50,m200),c>m50)
    co=(c/c.shift(231)-1+c/c.shift(294)-1).rolling(210,min_periods=150).mean(); co=E(c.pct_change(231,fill_method=None)+c.pct_change(294,fill_method=None),100); S["COPPOCK"]=A(new(co>co.shift(5)),co<0,c>m50)
    bd_=(c-o).abs(); S["HAMMER"]=A(l<=mn(l,20),np.minimum(c,o)-l>=2*bd_,h-np.maximum(c,o)<=.3*(h-l),h-l>=a14,pos>=.6); S["ENGULF"]=A(c.shift(1)<o.shift(1),o<=c.shift(1),c>=o.shift(1),c>h.shift(1),r5.shift(1)<=-.04,bd_>=.8*a14)
    gd=(c>o)&(c>c.shift(1))&(pos>=.6)&(bd_>=.4*a14); S["SOLDIERS3"]=A(gd,gd.shift(1,fill_value=False),gd.shift(2,fill_value=False),c.shift(3)/mx(h,60).shift(3)-1<=-.08)
    tv=(v/v.rolling(250,min_periods=120).mean()/120).clip(0,.2).fillna(0).values; cv=c.ffill().values; rf=np.full((T,N),np.nan); cur=np.full(N,np.nan)
    for t in range(T): cur=np.where(np.isfinite(cur),tv[t]*np.nan_to_num(cv[t])+(1-tv[t])*cur,cv[t]); cur=np.where(np.isfinite(cv[t]),cur,np.nan); rf[t]=cur
    cg=c/PD(rf,cal,c.columns)-1; S["CGO_HIGH"]=A(X(cg)>=.9,ag>=300)
    vw=(c*v).rolling(120,min_periods=90).sum()/v.rolling(120,min_periods=90).sum(); S["VWAP_RECLAIM"]=A(up(c,vw),(c<vw).astype(float).shift(1).rolling(40).mean()>=.95,vr>=1.2)
    S["VOL_QUIET"]=A(x0.rolling(20).std()<=.55*x0.rolling(120).std(),r120>.1); sv=(vr>=2)&(r.abs()>=.03); S["EARN_PREMIUM"]=A(expmax(sv,6).shift(54,fill_value=False),expmax(sv,10).shift(115,fill_value=False),~expmax(sv,20),c>m50)
    S["DOWNDAY_STRONG"]=A(X(x0.sub(mk,axis=0).where(B(mk<0)).rolling(60,min_periods=15).mean())>=.9,X(r60)<=.8,r60>0)
    S["SHOCK_ABSORB"]=A(B(ir<=-.015),r>0,vr>=1.2,c>m50); S["CLIMAX"]=A(h-l>=2.5*a14.shift(1),l<=mn(l,60),pos>=.5)
    gx=expmax(up(m50,m200),60); tch=l<=1.01*m50; S["FIRST_PULL"]=A(gx,tch,c>m50,(~tch).astype(float).shift(1).rolling(10).mean()>=1,c>m200)
    rl=c.div(ixs,axis=0); nh=h>=hi252; S["RSLINE_LEAD"]=A(new(rl>=rl.rolling(252,min_periods=200).max()),~nh,c<.97*hi252)
    n1=(c>hp.rolling(252,min_periods=200).max()); anyh=n1.T.groupby(sec).transform("max").T.astype(float); S["SEC_FIRST_HI"]=A(n1,anyh.shift(1).rolling(40).max()==0,sec.reindex(c.columns).ne("NA").values*B(np.ones(T)))
    fh=sm((c>=.97*mx(h,60)).where(c.notna()).astype(float)); S["SEC_CLUSTER"]=A(fh>=.5,c<.95*mx(h,60),c>m50,c>c.shift(1))
    cd=(r<=-.07)&(Z(ir)>-.02); cl_=c.where(cd).ffill(limit=10); ll=l.where(cd).ffill(limit=10); S["OVERREACT_STABLE"]=A(~expmax(cd,5),cl_.notna(),mn(l,5)>=ll,up(c,cl_*1.02)|((c>cl_*1.02)&(c.shift(1)<=cl_*1.02)))
    n=20; cm_=c.rolling(n).mean(); vm=v.rolling(n).mean(); cc=((c*v).rolling(n).mean()-cm_*vm)/(c.rolling(n).std(ddof=0)*v.rolling(n).std(ddof=0)); S["PV_DIVERGE"]=A(cc<=-.6,c>m50,r20>0)
    assert set(S)==set(META),set(S)^set(META); return {k:S[k].reindex(columns=c.columns).fillna(False).values.astype(bool) for k in META}
def live4(D):
    """실제 매수에 쓰이는 결합의 눌림 3종(pb_hybrid.signals 와 같은 산식)"""
    c,h,l,v=D["close"],D["high"],D["low"],D["volume"]; ma=lambda n:c.rolling(n).mean(); m50,m200=ma(50),ma(200)
    d=c.diff(); k=dict(alpha=.5,adjust=False,min_periods=2); u=d.clip(lower=0).ewm(**k).mean(); w=(-d.clip(upper=0)).ewm(**k).mean(); rsi=100*u/(u+w).replace(0,np.nan); dd=c/h.rolling(20,min_periods=16).max()-1; pc=lambda n:c.pct_change(n,fill_method=None); r5=pc(5); r5x=r5.sub(r5.mean(axis=1),axis=0); dry=v.rolling(5).mean()/v.rolling(60,min_periods=40).mean(); r60=pc(60)
    S=dict(HY_UPDIP=(c>m200)&(rsi<=30)&(dd<=-.04)&(dd>=-.15)&(c>m50)&(m50>m200),HY_DRYDIP=(r5<=0)&(r5>=-.08)&(dry<=.9)&(c>m50)&(r60>=.2),HY_SNAP=r5x<=-.08); return {k:x.fillna(False).values.astype(bool) for k,x in S.items()}
