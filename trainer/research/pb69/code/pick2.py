from c2 import *
R={}
for g in MK:
    for src in(Q2+"cache/sel_%s.pkl"%g,): R.update({(g,)+k:v for k,v in pickle.load(open(src,"rb")).items()})
    R.update({(g,)+k:v for k,v in pickle.load(open(Q69+"cache/sel_%s.pkl"%g,"rb"))[0].items()})
used=json.load(open(Q69+"cache/list.json"))["new"]; old29=[p for p in NS.META if p not in used]; rows=[]
for p in list(N2.META)+old29:
    a,b=(pool4([R[g,t,p] for g in MK]) for t in("o2009","dev")); act=sum(R[g,"dev",p]["n"]>=30 for g in MK); two=bool(a["k"] and b["k"]); m=np.mean([a["m"],b["m"]]) if two else np.nan; o=np.mean([a["own"],b["own"]]) if two else np.nan
    rows.append(dict(p=p,r=2 if p in N2.META else 1,act=act,m1=a["m"],own1=a["own"],ot1=a["ownt"],m2=b["m"],own2=b["own"],ot2=b["ownt"],m=m,own=o,score=round(a["ownt"]+b["ownt"],2),ok=bool(act>=3 and m>0 and o>0)))
N=pd.DataFrame(rows).sort_values("score",ascending=False); N.to_pickle(Q2+"cache/N.pkl"); print(N.round(2).to_string()); op=list(N[N.ok].p); print("확인을 여는 것",len(op),"그중 1차",[p for p in op if p in old29]); json.dump(op,open(Q2+"cache/open16.json","w"))
