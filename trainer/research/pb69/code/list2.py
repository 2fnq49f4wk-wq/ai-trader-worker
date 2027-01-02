from c2 import *
C={}
for g in MK: C.update({(g,)+k:v for k,v in pickle.load(open(Q2+"cache/c16_%s.pkl"%g,"rb")).items()})
N=pd.read_pickle(Q2+"cache/N.pkl").set_index("p"); op=json.load(open(Q2+"cache/open16.json")); U=json.load(open(Q2+"cache/useless.json")); need=100-len(U["keep"])-1
T=pd.DataFrame([dict(p=p,**{"c_"+k:v for k,v in pool4([C[g,"o2016",p] for g in MK]).items()}) for p in op]).set_index("p").join(N[["r","score","m","own"]]); T["pass_"]=(T.c_m>0)&(T.c_own>0); T["tot"]=T.score+T.c_ownt; T=T.sort_values(["pass_","tot"],ascending=False); print(T.round(2).to_string())
E=list(T[T.pass_].index)[:need]; F=(list(T[~T.pass_].index)+list(N[~N.ok&(N.act>=3)&(N.r==2)].index))[:max(0,need-len(E))]; print("필요",need,"입장 통과",int(T.pass_.sum()),"채택",len(E),"채움",len(F),F); json.dump(dict(entry=E,filler=F,need=need,passed=int(T.pass_.sum())),open(Q2+"cache/list2.json","w")); T.to_pickle(Q2+"cache/T.pkl")
