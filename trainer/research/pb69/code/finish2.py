"""등급(누적 분모) · pb_stats_new.json · catalog.json · 표"""
from c2 import *
import useless as U1
L=json.load(open(Q2+"cache/list2.json")); US=json.load(open(Q2+"cache/useless.json")); NEW=L["entry"]+L["filler"]; RET={u["p"]:u for u in US["ret"]}; ROT=pickle.load(open(Q2+"cache/rot.pkl","rb")); AI="AI_ROTATE"
R={}
for g in MK:
    for f in(Q69+"cache/open_%s.pkl",Q2+"cache/open_%s.pkl"): R.update({(g,)+k:v for k,v in pickle.load(open(f%g,"rb")).items()})
S1=json.load(open(Q69+"out/pb_stats_new.json")); C1=json.load(open(Q69+"out/catalog.json")); R1N=[c["id"] for c in C1["catalog"] if c["status"]=="new"]; KEEP=US["keep"]; CAT=KEEP+[AI]+NEW; assert len(CAT)==len(set(CAT))==100
PB=json.load(open("/home/user/ai-trader-worker/trainer/composite/composite_recipe.json"))["pb_stats"]; REP=pickle.load(open(Q69+"cache/rep.pkl","rb"))
pc=lambda d:p1(d.get("t",0)) if d["n"]>=30 and d.get("days",0)>=20 else 1.
cells=[(g,p) for p in list(LIVE)+R1N+NEW for g in MK]; P=[p1(PB[g][p+"|-1"].get("t",0)) if PB[g][p+"|-1"]["n"]>=30 else 1. for g in MK for p in OLD69]+[d["p1"] for d in REP]; P+=[1.]*(4*(len(NS.META)-len(R1N)+len(N2.META)-len(NEW)))+[pc(R[g,"full",p]) for g,p in cells]; B_=bh(P); BHc=dict(zip(cells,B_[-len(cells):])); print("칸 분모",len(P))
row=lambda d,keys:{k:d[k] for k in keys if d.get(k) is not None}; S={g:{} for g in MK}; chg=[]
def lab(d,g,p): return "thin" if d["n"]<30 else "negative" if d["m"]<=0 else "confirmed" if BHc[g,p] and R[g,"dev",p].get("m",-1)>0 else "unconfirmed"
for g in MK:
    for p in KEEP:
        for r in("-1","1","0"): S[g][p+"|"+r]=dict(S1[g][p+"|"+r])
        if p not in OLD69:
            n=lab(R[g,"full",p],g,p); o=S[g][p+"|-1"]
            if n!=o["g"]: chg.append((g,p,o["g"],n)); o["g"]=n
    for p in NEW+[AI]:
        d=ROT[g] if p==AI else R[g,"full",p]; o=row(d,("n","m","t","hr","pf")); o.update(g="negative" if p==AI and d["m"]<=0 else "unconfirmed" if p==AI else lab(d,g,p),h=ROT[g]["h"] if p==AI else spec(p)[1])
        if d["n"]: o["own"]=d["own"]["m"]
        if not(d["n"] and d["m"]>0): o["st"]="benched"
        S[g][p+"|-1"]=o
        for r in(1,0): S[g][p+"|%d"%r]=row(d["reg"].get(r,dict(n=0)),("n","m","t","hr"))
print("분모가 커져 이름표가 바뀐 1차 칸",chg); json.dump(S,open(Q2+"out/pb_stats_new.json","w"),ensure_ascii=False)
# 매매법 단위
ids=OLD69+list(LIVE)+R1N+NEW; A={p:{t:pool4([R[g,t,p] for g in MK]) for t in("o2009","o2016","dev","full")} for p in ids}; q=bh(np.r_[[p1(A[p]["o2016"]["ownt"]) for p in ids],np.ones(205-len(ids))])[:len(ids)]; z=lambda v:v or 0
SUP=[p for p,b in zip(ids,q) if b and z(A[p]["o2016"]["m"])>0 and z(A[p]["full"]["m"])>0 and z(A[p]["full"]["own"])>0]; X=[p for p in CAT if p!=AI]
sup=[p for p in X if p in SUP]; thin=[p for p in X if A[p]["full"]["m"] is None]; neg=[p for p in X if p not in thin and A[p]["full"]["m"]<=0]; print("근거",len(sup),sup,"\n플러스뿐",len(X)-len(sup)-len(thin)-len(neg),"\n음수",neg,"\n부족",thin,"\n(별도) AI_ROTATE"); print("신규 근거",[p for p in NEW if p in SUP])
Jg=[U1.judge(S,R,p,p in SUP) for p in X]; print("최종 100 중 쓸모없음 규칙에 걸리는 것",[(u["p"],u["why"]) for u in Jg if u["why"]])
def cnt(S,I):
    o={}
    for g in MK: v=[S[g][p+"|-1"] for p in I]; o[g]=dict(칸=len(v),근거=sum(x["g"]=="confirmed" for x in v),미확인=sum(x["g"]=="unconfirmed" for x in v),음수=sum(x["g"]=="negative" for x in v),부족=sum(x["g"]=="thin" for x in v),부족중음수=sum(x["g"]=="thin" and (x.get("m") or 0)<=0 for x in v))
    return pd.DataFrame(o).assign(합=lambda d:d.sum(axis=1))
for t,a,b in(("처음 69",PB,OLD69),("1차 100",S1,[c["id"] for c in C1["catalog"]]),("2차 100",S,CAT),("남은 73",S,KEEP),("신규 26",S,NEW),("은퇴 27",S1,list(RET))): print("==",t); print(cnt(a,b))
W=lambda g,p:"%s(%d)%s"%("%+.2f"%S[g][p+"|-1"]["m"] if "m" in S[g][p+"|-1"] else "없음",S[g][p+"|-1"]["n"],{"confirmed":"*","negative":"-","thin":"~"}.get(S[g][p+"|-1"]["g"],""))
for p in[AI]+NEW: print(p,"|".join(W(g,p) for g in MK),"" if p==AI else (A[p]["o2016"]["m"],A[p]["o2016"]["own"],A[p]["o2016"]["ownt"],A[p]["full"]["m"],A[p]["full"]["own"],"근거" if p in SUP else ""))
# 도감
FE=dict(추세="Trend",돌파="Breakout",눌림="Pullback",되돌림="Reversal",모멘텀="Momentum",변동성="Volatility",업종="Sector",수급="Volume flow",시기="Calendar",**{"소식 전파":"News diffusion","바깥 변수":"Macro link","AI 순위":"AI rank"}); FL={"c":"AI 점수 상위 20% · 변동성 안정","n":"AI 점수 상위 20%"}
ev=lambda a:dict(note="네 시장 모두 표본 30 미만") if a["m"] is None else dict(m=a["m"],own=a["own"],own_t=a["ownt"]); C=[]; TX={x.split("|")[0]:x.rstrip("\n").split("|") for x in open(Q2+"code/names2.txt")}
assert set(TX)==set(NEW)
for c in C1["catalog"]:
    if c["id"] in KEEP:
        c=dict(c); c["round"]=1 if c["status"]=="new" else 0; c["evidence"]=dict(c["evidence"],supported=c["id"] in SUP); k=next((u for u in US["flag"] if u["p"]==c["id"]),None)
        if k: c["flag"]="쓸모없음 규칙에 걸리지만 실제 매수에 쓰여 남김"
        if c.get("replaces"): c.pop("replaces")
        C.append(c)
C.append(dict(id=AI,family="AI 순위",family_en=FE["AI 순위"],nm_ko="AI 순위 교체",nm_en="AI rank rotation",desc_ko="AI 최종 순위가 가장 높은 종목을 사서(미국 15·그 밖 12종목), 약 6.5거래일마다 순위를 다시 보고 상위 두 배수 밖으로 밀리거나 15% 손실이 나면 판다(보유 날짜가 정해져 있지 않아 다른 매매법 성적과 바로 견줄 수 없다)",desc_en="Buy the top names by final AI rank (15 in the US, 12 elsewhere), review about every 6.5 trading days, and sell when a name drops out of the top 2x or loses 15% (no fixed holding period, so not directly comparable with the other strategies)",hold=max(ROT[g]["h"] for g in MK),filter="AI 최종 순위",status="live",round=2,comparable=False,evidence=dict(supported=None,note="실제 책의 자리별 성적이라 보유 규칙이 달라 근거 판정에서 뺌",seen_before_2010_16=False,y2024_26=dict(m=round(float(np.mean([ROT[g]["m"] for g in MK])),3),own=round(float(np.mean([ROT[g]["own"]["m"] for g in MK])),3)))))
RO=list(RET)
for i,p in enumerate(NEW):
    _,f,ko,en,dk,de=TX[p]; fl,h=spec(p); C.append(dict(id=p,family=f,family_en=FE[f],nm_ko=ko,nm_en=en,desc_ko="%s 사서 최대 %d거래일 들고 있는다"%(dk,h),desc_en="Buy when %s; hold up to %d trading days"%(de,h),hold=h,filter=FL[fl],status="new",round=2,filler=p in L["filler"],evidence=dict(supported=p in SUP,seen_before_2010_16=False,y2010_16=ev(A[p]["o2016"]),y2024_26=ev(A[p]["full"]))))
MKK=dict(us="미국",kr="한국",jp="일본",cn="중국")
def why(u):
    w=[]
    if "가" in u["why"]: w.append("2003~2026 네 시장 평균이 "+" · ".join((["시장보다 %+.2f%%"%u["m"]] if u["m"]<=0 else [])+(["같은 날 무작위보다 %+.2f%%"%u["own"]] if u["own"]<=0 else [])))
    if "나" in u["why"]: w.append("2024~26 에 %s 에서 마이너스인데 근거 없음"%"·".join(MKK[g] for g in u["neg"]))
    if "다" in u["why"]: w.append("2024~26 에 네 시장 모두 30번 미만이라 잴 수 없음")
    return " / ".join(w)
RT=[dict(r,round=1) for r in C1["retired"]]+[dict(id=p,reason=why(u),pooled_m=None if u["m"] is None else round(u["m"],3),pooled_own=None if u["own"] is None else round(u["own"],3),last_stats={g:S1[g][p+"|-1"] for g in MK},round=2,rules=u["why"]) for p,u in RET.items()]
json.dump(dict(version="pb69-r2-2027-01-02",count=len(C),catalog=C,retired=RT),open(Q2+"out/catalog.json","w"),ensure_ascii=False,indent=1,default=lambda v:v.item()); pickle.dump((A,SUP,S),open(Q2+"cache/fin.pkl","wb"))
