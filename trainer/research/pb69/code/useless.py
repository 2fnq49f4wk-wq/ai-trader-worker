"""쓸모없음 규칙 (1차 값만 씀)"""
from c2 import *
R={}
for g in MK: R.update({(g,)+k:v for k,v in pickle.load(open(Q69+"cache/open_%s.pkl"%g,"rb")).items()})
S=json.load(open(Q69+"out/pb_stats_new.json")); CAT=[c["id"] for c in json.load(open(Q69+"out/catalog.json"))["catalog"]]; LV=["HY_UPDIP","HY_DRYDIP","HY_SNAP","IBS_LOW"]; DEN=205
ids=OLD69+[p for p in CAT if p not in OLD69]; c16={p:pool4([R[g,"o2016",p] for g in MK]) for p in ids}; fu={p:pool4([R[g,"full",p] for g in MK]) for p in ids}; b=bh(np.r_[[p1(c16[p]["ownt"]) for p in ids],np.ones(DEN-len(ids))])[:len(ids)]; sup={p:bool(x and c16[p]["m"]>0 and (fu[p]["m"] or 0)>0 and (fu[p]["own"] or 0)>0) for p,x in zip(ids,b)}
def pooled(R,p):
    m=[];o=[]
    for g in MK:
        for ts in(("o2009","o2016"),("dev","full")):
            z=[R[g,t,p] for t in ts if R[g,t,p]["n"]]; n=sum(a["n"] for a in z)
            if n>=30: m.append(sum(a["n"]*a["m"] for a in z)/n); o.append(sum(a["n"]*a["own"]["m"] for a in z)/n)
    return (len(m),float(np.mean(m)),float(np.mean(o))) if m else (0,None,None)
def judge(S,R,p,sup):
    k,m,o=pooled(R,p); neg=[g for g in MK if S[g][p+"|-1"]["g"]=="negative"]; w=[]
    if k and (m<=0 or o<=0): w.append("가")
    if len(neg)>=2 and not sup: w.append("나")
    if all(S[g][p+"|-1"]["n"]<30 for g in MK): w.append("다")
    return dict(p=p,m=m,own=o,neg=neg,why=w)
if __name__=="__main__":
    U=[judge(S,R,p,sup[p]) for p in CAT]; ret=[u for u in U if u["why"] and u["p"] not in LV]; print("근거(분모 205)",[p for p in CAT if sup[p]]); print("은퇴",len(ret)); 
    for u in U:
        if u["why"]: print(u["p"],"실사용-유지" if u["p"] in LV else "",round(u["m"],3) if u["m"] is not None else None,round(u["own"],3) if u["own"] is not None else None,u["neg"],u["why"])
    json.dump(dict(ret=ret,sup=[p for p in ids if sup[p]],keep=[p for p in CAT if p not in {u["p"] for u in ret}],flag=[u for u in U if u["why"] and u["p"] in LV]),open(Q2+"cache/useless.json","w"),ensure_ascii=False)
