from sel import *; import sel
S=json.load(open("../out/SELECTED.json")); w,m=S["w"],S["m"]; R=pickle.load(open("../cache/q1.pkl","rb")); R2=pickle.load(open("../cache/q2.pkl","rb")); OUT={}
def pool(f,gs=GT): return pd.DataFrame({g:f(g) for g in gs}).fillna(0).mean(axis=1)
def diff(lab,A,Bs,gs=GT):
    o={}
    for p in P:
        for g in list(gs)+["합침"]:
            d=(A(g)-Bs(g)) if g!="합침" else pool(lambda x:A(x)-Bs(x),gs); d=d[P[p]]; o[p+"|"+g]=(round(d.mean()*25200,2),round(nwt(d),2)) if d.std()>0 else (0,0)
    OUT[lab]=o; print(lab,o,flush=True)
for p in P: print("--",p); tab(R,[(s,None) for s in SC],p); tab(R2,[(w,e) for e in EX],p)
for lab,RR,ks in(("Q1",R,[(s,None) for s in SC]),("Q2",R2,[(w,e) for e in EX])):
    for k in ks:
        for p in P:
            r=pool(lambda g:RR[(g,)+k]["r"])[P[p]]; e=(1+r).cumprod(); OUT["합침책|%s|%s|%s"%(lab,k,p)]=dict(ret=round((e.iloc[-1]**(252/len(r))-1)*100,1),sh=round(r.mean()/r.std()*252**.5,2),mdd=round((e/e.cummax()-1).min()*100,1)); print("합침책",lab,k,p,OUT["합침책|%s|%s|%s"%(lab,k,p)])
            for g in GT: OUT["%s|%s|%s|%s"%(lab,k,g,p)]={a:round(float(b),3) for a,b in st(RR[(g,)+k],P[p]).items()}
for s in SC[1:]: diff("Q1 %s-EQ"%s,lambda g:R[g,s,None]["r"],lambda g:R[g,"EQ",None]["r"])
for e in EX[2:]:
    diff("Q2 %s-브레이크"%e,lambda g:R2[g,w,e]["r"],lambda g:R2[g,w,"brake"]["r"]); diff("Q2 %s-없음"%e,lambda g:R2[g,w,e]["r"],lambda g:R2[g,w,None]["r"])
diff("Q2 브레이크-없음",lambda g:R2[g,w,"brake"]["r"],lambda g:R2[g,w,None]["r"])
print("최대 한 종목 비중 중앙/95%/최대 (전 기간)")
for s in SC:
    for g in GT: x=R[g,s,None]["mx"]; OUT["최대비중|%s|%s"%(s,g)]=[round(float(v)*100,1) for v in(x.median(),x.quantile(.95),x.max())]
    print(s,{g:OUT["최대비중|%s|%s"%(s,g)] for g in GT})
# Q3
Z={g:load(g) for g in GT}; r3={}
for g,c in(("us","R120"),("kr","R0")):
    f=np.load(O+"s_%s.npz"%g); z=Z[g]
    for v in("R21",c):
        z["x"]=f[v]; fillday(z,"x"); r3[g,"new" if v=="R21" else "cur"]=sim(z,g,w,None,q=z["x"],buy=np.broadcast_to(z["b0"],z["x"].shape))
pickle.dump(r3,open("../cache/q3.pkl","wb"))
diff("Q3 깨끗한 명단 21일-현행",lambda g:r3[g,"new"]["r"],lambda g:r3[g,"cur"]["r"],("us","kr"))
for g in("us","kr"):
    for v in("new","cur"):
        for p in P: OUT["Q3|%s|%s|%s"%(g,v,p)]={a:round(float(b),3) for a,b in st(r3[g,v],P[p]).items()}; print(g,v,p,OUT["Q3|%s|%s|%s"%(g,v,p)],"최대비중",round(r3[g,v]["mx"].max(),3))
a3={g:sim(Z[g],g,w,None,buy=Z[g]["b0"]) for g in GT}
diff("Q3 참고(전 종목 풀, 부풀림) 21일-현행",lambda g:a3[g]["r"],lambda g:R[g,w,None]["r"])
# 비용 2배 · 고른 조합 전체 대 지금 규칙
base={g:sim(Z[g],g,"EQ","brake") for g in GT}; diff("고른조합-지금(동일가중+브레이크)",lambda g:R2[g,w,m]["r"],lambda g:base[g]["r"])
for p in P: print("지금",p,{g:{a:round(float(b),2) for a,b in st(base[g],P[p]).items()} for g in GT})
c2={(g,a):sim(Z[g],g,*a,cost=2.) for g in GT for a in((w,None),("EQ",None),(w,m),(w,"brake"))}
diff("비용2배 Q1",lambda g:c2[g,(w,None)]["r"],lambda g:c2[g,("EQ",None)]["r"]); diff("비용2배 Q2",lambda g:c2[g,(w,m)]["r"],lambda g:c2[g,(w,"brake")]["r"])
for g in GT: mk=Z[g]["mk"]; y=-1; mi=WT.market_inputs(g,*(float(mk[i][y]) for i in("ix_ma200","ix_vol20","vix","credit_r20"))); print(g,Z[g].get("badday"),str(Z[g]["cal"][-1])[:10],{k:round(v,3) for k,v in mi.items()},{e:[round(WT.exposure(d,mi,e),3) for d in(0,-.15,-.25)] for e in EX[2:]})
json.dump(OUT,open("../out/results.json","w"),ensure_ascii=False,indent=0)
