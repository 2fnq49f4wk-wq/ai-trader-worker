from sim import *; from concurrent.futures import ProcessPoolExecutor
import pickle
SC=["EQ","W1","W2","W3","W4","W5"]; EX=[None,"brake","M1","M2","M3","M4","M5"]
def one(a):
    g,sc,ex=a; return a,sim(Z[g],g,sc,ex)
def runall(jobs):
    global Z; Z={g:load(g) for g in GT}
    with ProcessPoolExecutor(3) as e: return dict(e.map(one,jobs))
def tab(R,keys,p):
    for k in keys:
        S={g:st(R[(g,)+k],P[p]) for g in GT}; a=lambda f:np.mean([S[g][f] for g in GT])
        print(p,k," | ".join("%s 연%6.1f Sh%5.2f MDD%6.1f 회전%5.1f m%.2f"%(g,S[g]["ret"],S[g]["sh"],S[g]["mdd"],S[g]["turn"],S[g]["m"]) for g in GT),"| 평균 Sh %.3f MDD %.1f"%(a("sh"),a("mdd")),"mx %.3f"%np.mean([R[(g,)+k]["mx"][P[p]].median() for g in GT]))
if __name__=="__main__":
    R=runall([(g,s,None) for g in GT for s in SC]); pickle.dump(R,open("../cache/q1.pkl","wb")); tab(R,[(s,None) for s in SC],"선택")
    X={s:(np.mean([st(R[g,s,None],P["선택"])["sh"] for g in GT]),np.mean([R[g,s,None]["mx"][P["선택"]].median() for g in GT])) for s in SC[1:]}; top=max(v[0] for v in X.values()); w=min([s for s in X if X[s][0]>=top-.02],key=lambda s:X[s][1])
    print("Q1 고름",w); R2=runall([(g,w,e) for g in GT for e in EX]); pickle.dump(R2,open("../cache/q2.pkl","wb")); tab(R2,[(w,e) for e in EX],"선택")
    Y={e:[np.mean([st(R2[g,w,e],P["선택"])[f] for g in GT]) for f in("sh","mdd")] for e in EX}; ok=[e for e in EX[2:] if Y[e][1]>=Y["brake"][1]-2]; m=max(ok,key=lambda e:Y[e][0]) if ok else max(EX[2:],key=lambda e:Y[e][1]); print("Q2 고름",m)
    json.dump(dict(w=w,m=m),open("../out/SELECTED.json","w"))
