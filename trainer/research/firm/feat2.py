"""재무(A3 재료)·실적 사건(A4 재료) → f2_<g>.pkl : ann={항목: 날짜×종목}, ev=사건표. 시점 = 공시 다음 거래일부터."""
import os; os.environ["OMP_NUM_THREADS"]="2"
import sys,json,re,glob,numpy as np,pandas as pd,warnings; warnings.filterwarnings("ignore")
F="/tmp/claude-0/-home-user-ai-trader-worker/a59f5d5d-4412-5641-aa46-9c6c8ba7fae3/scratchpad/firm"
g=sys.argv[1]; D=pd.read_pickle(F+"/f1_%s.pkl"%g); cal=D["cal"]; syms=D["syms"]; T=len(cal); C=D["c"].values; X=np.log1p(D["X"].clip(-.5,.5)).fillna(0).values; cs=np.vstack([np.zeros(len(syms)),np.cumsum(X,0)])
SP=json.load(open(F+"/raw_split/splits.json")) if os.path.exists(F+"/raw_split/splits.json") else {}
def nxt(d): return int(np.searchsorted(cal.values,np.datetime64(pd.Timestamp(d).normalize()),side="right"))   # d 보다 엄격히 뒤의 첫 거래일
def onaft(d): return int(np.searchsorted(cal.values,np.datetime64(pd.Timestamp(d).normalize()),side="left"))
def spf(s,d):   # d 이후 일어난 분할 누적 배수(d 시점 주식수 × spf = 오늘 기준 주식수)
    f=1.0
    for a,r in SP.get(s,[]):
        if a>str(d)[:10]: f*=r
    return f
ITEM=("gpa","nia","cfoa","accr","iss","ag","ep","bp","sp","cfp","dmar","roe_chg","levg"); ann={k:np.full((T,len(syms)),np.nan,np.float32) for k in ITEM+("eph","sph","ttm_ni","ttm_rev","sh")}; ev=[]
def put(j,rows):
    """rows: [(t0,dict)] 시간순. 시가총액 = 조정 전 가격(분할만 반영) × 오늘 기준 주식수"""
    rows=sorted(rows,key=lambda x:x[0])
    for q,(t,d) in enumerate(rows):
        e=min(rows[q+1][0] if q+1<len(rows) else T, t+400 if g=="jp" else t+190)
        if t>=T or e<=t: continue
        for k in ("gpa","nia","cfoa","accr","iss","ag","dmar","roe_chg","levg"): 
            if np.isfinite(d.get(k,np.nan)): ann[k][t:e,j]=d[k]
        sh=d.get("sh",np.nan)
        if np.isfinite(sh) and sh>0:
            mc=C[t:e,j]*sh; ann["sh"][t:e,j]=sh
            for k,v in (("ep","ni"),("bp","eq"),("sp","rev"),("cfp","cfo")):
                if np.isfinite(d.get(v,np.nan)): ann[k][t:e,j]=d[v]/mc
        for k,v in (("ttm_ni","ni"),("ttm_rev","rev")):
            if np.isfinite(d.get(v,np.nan)): ann[k][t:e,j]=d[v]
def event(j,E,sni,srev,**k):
    """E = 발표 반응이 시작되는 거래일 번호. 반응 = E-1 종가→E+1 종가 초과수익. 신호 사용 시작 = E+1 종가."""
    if E<1 or E+1>=T: return
    ev.append(dict(j=j,E=E,t=E+1,sue=sni,sre=srev,rea=cs[E+2,j]-cs[E,j],**k))
nan=float("nan")
if g=="us":
    W=json.load(open(F+"/cik.json"))
    for j,s in enumerate(syms):
        fp=F+"/raw_us/%s.json"%s
        if not os.path.exists(fp): continue
        o=json.load(open(fp)); f=o["f"]
        if not f: continue
        def dur(tags):
            """(start,end)→(최초 신고값, 신고일). 여러 태그 중 앞선 것 우선"""
            r={}
            for tg in tags:
                loc={}
                for st,en,v,fi,ac,fm in f.get(tg,[]):
                    if st is None or v is None: continue
                    if (st,en) not in loc or fi<loc[(st,en)][1]: loc[(st,en)]=(float(v),fi)
                for k,v in loc.items(): r.setdefault(k,v)
            return r
        def qttm(tags):
            """분기값(80~100일) : 직접 신고 + 누적 차분. 반환 qtr{end:(v,filed)}, ttm{end:(v,filed)}"""
            r=dur(tags); q={}; y={}
            dd=lambda k:(pd.Timestamp(k[1])-pd.Timestamp(k[0])).days
            K=[(k,v,dd(k)) for k,v in r.items()]
            for k,v,n in K:
                if 80<=n<=100 and (k[1] not in q or v[1]<q[k[1]][1]): q[k[1]]=v
                if 350<=n<=380: y[k[1]]=v
            by={}
            for k,v,n in K: by.setdefault(k[0],[]).append((n,k[1],v))
            for st,L in by.items():
                L.sort()
                for a in range(1,len(L)):
                    if 80<=L[a][0]-L[a-1][0]<=100 and L[a][1] not in q: q[L[a][1]]=(L[a][2][0]-L[a-1][2][0],max(L[a][2][1],L[a-1][2][1]))
            t=dict(y); E=sorted(q)
            for a in range(3,len(E)):
                if E[a] not in t and 260<=(pd.Timestamp(E[a])-pd.Timestamp(E[a-3])).days<=290: t[E[a]]=(sum(q[x][0] for x in E[a-3:a+1]),max(q[x][1] for x in E[a-3:a+1]))
            return q,t
        def inst(tags):
            r={}
            for tg in tags:
                loc={}
                for st,en,v,fi,ac,fm in f.get(tg,[]):
                    if v is None: continue
                    if en not in loc or fi<loc[en][1]: loc[en]=(float(v),fi)
                for k,v in loc.items(): r.setdefault(k,v)
            return r
        RV=("RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","RevenuesNetOfInterestExpense","SalesRevenueNet","RevenueFromContractWithCustomerIncludingAssessedTax","SalesRevenueGoodsNet","InterestAndDividendIncomeOperating")
        # 매출은 태그별로 규모가 달라 최근 신고가 가장 많은 태그 우선
        RV=sorted(RV,key=lambda t:-len(f.get(t,[]))) 
        qn,tn=qttm(("NetIncomeLoss","ProfitLoss","NetIncomeLossAvailableToCommonStockholdersBasic")); qr,tr=qttm(RV[:2]); qg,tg_=qttm(("GrossProfit",)); qc,tc=qttm(("CostOfRevenue","CostOfGoodsAndServicesSold","CostOfGoodsSold")); qo,to=qttm(("NetCashProvidedByUsedInOperatingActivities","NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"))
        A=inst(("Assets",)); Q=inst(("StockholdersEquity","StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest")); H={}
        for st,en,v,fi,ac,fm in f.get("deiShares",[])or[]:
            if v: H.setdefault(fi,[]).append((en,float(v)))
        sh1=sorted((fi,max(x)[0],sum(v for e,v in x if e==max(x)[0])) for fi,x in H.items())
        wa=dur(("WeightedAverageNumberOfDilutedSharesOutstanding","WeightedAverageNumberOfSharesOutstandingBasic")); wq=sorted((v[1],k[1],v[0]) for k,v in wa.items() if 80<=(pd.Timestamp(k[1])-pd.Timestamp(k[0])).days<=380 and v[0]>0)
        def shares(fi,use):   # fi 까지 알려진 최근 주식수(오늘 기준)
            L=[x for x in use if x[0]<=fi]
            if not L: return nan
            x=L[-1]; return x[2]*spf(s,x[0])
        use=wq if len(wq)>=8 else sh1
        rows=[]; ends=sorted(set(tn)|set(tr))
        near=lambda m,e,d: next((m[x] for x in sorted(m,reverse=True) if x<=e and abs((pd.Timestamp(e)-pd.Timestamp(x)).days-d)<=20),None)
        for e in ends:
            a=A.get(e); a1=near(A,e,365); n=tn.get(e); r=tr.get(e); r1=near(tr,e,365); n1=near(tn,e,365); gp=tg_.get(e); c=tc.get(e); cf=to.get(e); eq=Q.get(e)
            L=[x for x in (a,n,r,cf,eq) if x]; 
            if not L or not a or a[0]<=0: continue
            fi=max(x[1] for x in L)
            if (pd.Timestamp(fi)-pd.Timestamp(e)).days>200: continue
            G=gp[0] if gp else (r[0]-c[0] if r and c else nan); v=lambda x:x[0] if x else nan
            y1=str((pd.Timestamp(fi)-pd.Timedelta(days=350)).date()); s0,s1=shares(fi,use),shares(y1,use)
            iss=np.log(s0/s1) if s0>0 and s1>0 else nan; iss=iss if abs(iss)<.7 else nan
            m0=v(n)/v(r) if r and v(r)>0 else nan; m1=v(n1)/v(r1) if r1 and v(r1)>0 else nan
            rows.append((nxt(fi),dict(gpa=G/a[0],nia=v(n)/a[0],cfoa=v(cf)/a[0],accr=(v(n)-v(cf))/a[0],iss=iss,ag=a[0]/a1[0]-1 if a1 and a1[0]>0 else nan,dmar=np.clip(m0-m1,-1,1),roe_chg=(v(n)-v(n1))/a[0],levg=v(eq)/a[0],ni=v(n),eq=v(eq),rev=v(r),cfo=v(cf),sh=s0)))
        put(j,rows)
        # 발표 사건: 8-K 2.02 접수 시각 → 분기말(접수일 직전 5~75일의 가장 최근 분기말)과 짝
        Es=sorted(set(qn)|set(qr)); used=set()
        fl=sorted((pd.Timestamp(x[1]).tz_convert("America/New_York"),x[0]) for x in o["fil"] if x[0]=="8-K")
        nd={}
        for ts,_ in fl:
            c=[e for e in Es if 5<=(ts.tz_localize(None).normalize()-pd.Timestamp(e)).days<=75]
            if c and c[-1] not in nd: nd[c[-1]]=ts
        # 8-K 에 없는 분기(또는 10-Q 만): 신고일
        def su(q,e):
            z=[]; E=[x for x in sorted(q) if x<=e]
            for x in E[-13:]:
                b=near(q,x,365)
                if b: z.append(q[x][0]-b[0])
            if len(z)<5 or not near(q,e,365): return nan
            sd=np.std(z[:-1][-8:]); return float(np.clip(z[-1]/sd,-6,6)) if sd>0 else nan
        for e in Es:
            if e in nd: ts=nd[e]; d=ts.tz_localize(None).normalize(); E=onaft(d) if ts.hour<16 else nxt(d); src=1
            elif e in qn: E=onaft(qn[e][1]); src=0
            else: continue
            # 분기 숫자는 8-K 발표 때 공개됨(XBRL 신고는 며칠 뒤). 값이 45일 넘게 늦게 신고되면 버림
            late=lambda q: e in q and (pd.Timestamp(q[e][1])-cal[min(E,T-1)]).days<=45
            event(j,E,su(qn,e) if late(qn) else nan,su(qr,e) if late(qr) else nan,src=src,e=e)
    SI=pd.read_csv(F+"/raw_si/si.csv",header=None,names=["d","s","q","v"],on_bad_lines="skip"); SI["d"]=pd.to_datetime(SI.d); si=SI.drop_duplicates(["d","s"]).pivot(index="d",columns="s",values="q").reindex(columns=syms)
    for s in syms:
        for a,r in SP.get(s,[]): si.loc[si.index<a,s]*=r
    si.index=[cal[min(T-1,onaft(d)+10)] for d in si.index]; si=si[~si.index.duplicated(keep="last")].reindex(cal).ffill(limit=30).values; ann["si"]=(si/ann["sh"]).astype(np.float32); ann["si"][ann["si"]>1]=np.nan
    x=ann["si"]; ann["dsi"]=np.full_like(x,np.nan); ann["dsi"][60:]=x[60:]-x[:-60]
if g=="cn":
    R=pd.concat([pd.DataFrame(json.load(open(x))) for x in sorted(glob.glob(F+"/raw_cn/fn_*.json"))],ignore_index=True); R=R.dropna(subset=["NOTICE_DATE"]); code={s[:6]:j for j,s in enumerate(syms)}; R=R[R.SECURITY_CODE.isin(code)]
    pre=[]
    for tag in("pre","exp"):
        for x in sorted(glob.glob(F+"/raw_cn/%s_*.json"%tag)):
            d=json.load(open(x))
            if d: d=pd.DataFrame(d); d["tag"]=tag; pre.append(d[d.SECURITY_CODE.isin(code)])
    pre=pd.concat(pre,ignore_index=True) if pre else pd.DataFrame()
    if len(pre):
        a=pre[pre.tag=="pre"]; a=a[a.PREDICT_FINANCE_CODE.astype(str)=="004"].copy(); a["ni"]=a[["PREDICT_AMT_LOWER","PREDICT_AMT_UPPER"]].astype(float).mean(1); b=pre[pre.tag=="exp"].copy(); b["ni"]=b.PARENT_NETPROFIT.astype(float) if "PARENT_NETPROFIT" in b else np.nan
        pre=pd.concat([a[["SECURITY_CODE","NOTICE_DATE","REPORT_DATE","ni"]],b[["SECURITY_CODE","NOTICE_DATE","REPORT_DATE","ni"]]]).dropna(); pre["r"]=pre.REPORT_DATE.str[:10]
    pg={k:v for k,v in pre.groupby("SECURITY_CODE")} if len(pre) else {}
    for c_,x in R.groupby("SECURITY_CODE"):
        j=code[c_]; s=syms[j]; x=x.drop_duplicates("REPORTDATE").copy(); x["r"]=x.REPORTDATE.str[:10]; x=x.sort_values("r"); M={r["r"]:r for _,r in x.iterrows()}
        fl=lambda r,k: float(M[r][k]) if r in M and M[r][k] is not None and np.isfinite(float(M[r][k] if M[r][k] is not None else nan)) else nan
        prevy=lambda r:"%d%s"%(int(r[:4])-1,r[4:]); prq={"06-30":"03-31","09-30":"06-30","12-31":"09-30"}
        def qv(r,k): return fl(r,k) if r[5:]=="03-31" else fl(r,k)-fl(r[:5]+prq[r[5:]],k)
        def tt(r,k): return fl(r,k) if r[5:]=="12-31" else fl(r,k)+fl("%d-12-31"%(int(r[:4])-1),k)-fl(prevy(r),k)
        rows=[]; ser={k:{r:qv(r,k)-qv(prevy(r),k) for r in M} for k in("PARENT_NETPROFIT","TOTAL_OPERATE_INCOME")}
        def su(k,r,v=None):
            L=[ser[k][q] for q in sorted(M) if q<r and np.isfinite(ser[k][q])][-8:]; z=ser[k].get(r,nan) if v is None else v
            if len(L)<4 or not np.isfinite(z): return nan
            sd=np.std(L); return float(np.clip(z/sd,-6,6)) if sd>0 else nan
        for r in sorted(M):
            nd=M[r]["NOTICE_DATE"][:10]
            if (pd.Timestamp(nd)-pd.Timestamp(r)).days>200: continue
            n,rv,n1,r1=tt(r,"PARENT_NETPROFIT"),tt(r,"TOTAL_OPERATE_INCOME"),tt(prevy(r),"PARENT_NETPROFIT"),tt(prevy(r),"TOTAL_OPERATE_INCOME"); eps,ni=fl(r,"BASIC_EPS"),fl(r,"PARENT_NETPROFIT"); bps=fl(r,"BPS"); 
            sh=ni/eps*spf(s,nd) if eps and abs(eps)>=.05 and ni/eps>0 else nan; sh1=ann["sh"][min(T-1,max(0,nxt(nd)-240)),j]
            eq=bps*sh/spf(s,nd); cps=fl(r,"MGJYXJJE")*sh/spf(s,nd); gm=fl(r,"XSMLL")/100; A_=eq
            rows.append((nxt(nd),dict(gpa=gm*rv/A_ if A_>0 else nan,nia=n/A_ if A_>0 else nan,cfoa=(cps*4/{"03-31":1,"06-30":2,"09-30":3,"12-31":4}[r[5:]])/A_ if A_>0 else nan,accr=(n-cps*4/{"03-31":1,"06-30":2,"09-30":3,"12-31":4}[r[5:]])/A_ if A_>0 else nan,iss=nan,ag=nan,dmar=np.clip(n/rv-n1/r1,-1,1) if rv>0 and r1>0 else nan,roe_chg=(n-n1)/A_ if A_>0 else nan,ni=n,eq=eq,rev=rv,cfo=nan,sh=sh,_eq=eq)))
            first=None
            if c_ in pg:
                z=pg[c_]; z=z[(z.r==r)&(z.NOTICE_DATE.str[:10]<nd)].sort_values("NOTICE_DATE")
                if len(z): first=(z.NOTICE_DATE.iloc[0][:10],float(z.ni.iloc[0]))
            if first:
                q=first[1]-(fl(r[:5]+prq[r[5:]],"PARENT_NETPROFIT") if r[5:] in prq else 0)-qv(prevy(r),"PARENT_NETPROFIT"); event(j,onaft(first[0]),su("PARENT_NETPROFIT",r,q),nan,src=2,e=r)
            event(j,onaft(nd),su("PARENT_NETPROFIT",r),su("TOTAL_OPERATE_INCOME",r),src=1,e=r)
        # 주식수·순자산 증가율(1년)
        L=[(t,d) for t,d in rows]
        for a,(t,d) in enumerate(L):
            b=[y for y in L[:a] if 200<=t-y[0]<=290]
            if b:
                for k,q in(("iss","sh"),("ag","_eq")):
                    u,v=d[q],b[-1][1][q]
                    if u>0 and v>0 and abs(np.log(u/v))<.7: d[k]=float(np.log(u/v))
        put(j,rows)
if g=="jp":
    Uu={"兆":1e12,"億":1e8,"万":1e4}
    def num(x):
        x=x.replace(",","").replace("円","")
        m=re.fullmatch(r"(-?[\d.]+)([兆億万]?)",x); return float(m[1])*Uu.get(m[2],1) if m else nan
    for j,s in enumerate(syms):
        fp=F+"/raw_jp/%s.txt"%s
        if not os.path.exists(fp): continue
        t=open(fp).read(); V={}
        for m in re.finditer(r"\|年度\|((?:[^|\d][^|]*\|){4,12})(?=\d{4}/\d\d\|)",t):
            hd=m[1].strip("|").split("|"); 
            tk=t[m.end():].split("|"); p=0
            while p<len(tk) and re.fullmatch(r"\d{4}/\d\d",tk[p]):
                y=tk[p]
                if tk[p+1]=="予": break
                for h,x in zip(hd,tk[p+1:p+1+len(hd)]): V.setdefault(y,{}).setdefault(h,num(x))
                p+=1+len(hd)
        Y=sorted(V); rows=[]
        for y in Y:
            d=V[y]; p=V.get("%d%s"%(int(y[:4])-1,y[4:]),{}); G=lambda *k:next((d[a] for a in k if np.isfinite(d.get(a,nan))),nan); G1=lambda *k:next((p[a] for a in k if np.isfinite(p.get(a,nan))),nan)
            fe=pd.Timestamp(y.replace("/","-")+"-01")+pd.offsets.MonthEnd(0); a=G("総資産"); 
            if not a>0: continue
            RV=("売上","収益","営業収益","経常収益"); n,r,cf,eq=G("純利","当期利益","純利益"),G(*RV),G("営業CF"),G("株主資本","純資産"); n1,r1,a1=G1("純利","当期利益","純利益"),G1(*RV),G1("総資産"); eps,bps=G("EPS"),G("BPS"); sh=G("株主資本")/bps if bps>0 else (n/eps if eps and n/eps>0 else nan); shp=G1("株主資本")/G1("BPS") if G1("BPS")>0 else nan; gm=1-G("原価率")/100
            iss=np.log(sh/shp) if sh>0 and shp>0 else nan
            rows.append((nxt(fe+pd.Timedelta(days=90)),dict(gpa=gm*r/a,nia=n/a,cfoa=cf/a,accr=(n-cf)/a,iss=iss if abs(iss)<.7 else nan,ag=a/a1-1,dmar=np.clip(n/r-n1/r1,-1,1),roe_chg=(n-n1)/a,levg=eq/a,ni=n,eq=eq,rev=r,cfo=cf,sh=sh)))
        put(j,rows)
# 자기 역사 백분위(5년, 최소 2년)
for k,h in(("ep","eph"),("sp","sph")): ann[h]=pd.DataFrame(ann[k]).rolling(1260,min_periods=500).rank(pct=True).values.astype(np.float32)
for k in("ep","bp","sp","cfp"): ann[k]=np.clip(ann[k],-1 if k!="sp" else 0,3 if k!="sp" else 20)
ev=pd.DataFrame(ev); pd.to_pickle(dict(ann=ann,ev=ev),F+"/f2_%s.pkl"%g)
print(g,"유효율(2021~)",{k:round(float(np.isfinite(v[-1450:]).mean()),2) for k,v in ann.items()}); print("중앙값",{k:round(float(np.nanmedian(v[-1450:])),3) for k,v in ann.items() if k not in("sh","ttm_ni","ttm_rev")}); 
if len(ev): print("사건",len(ev),ev.groupby("src").size().to_dict(),"SUE 유효 %.2f"%ev.sue.notna().mean(),"종목당",ev.groupby("j").size().median(),"반응 sd %.3f"%ev.rea.std())
