"""엔진 확인: 기준·결합을 hyb66 저장값과 대조(이미 공개된 값). 개발 구간 매매량 분해(수익은 안 찍는다)"""
from E7 import *
F=pickle.load(open(W+"cache/final.pkl","rb")); O=pickle.load(open(W+"cache/O_full.pkl","rb")); A={};Bb={}
for g in MK:
    z=O[g]["z"]; pos,_=arr(O[g],"dip")
    for c in(1.,2.):
        on=switch(z,pos,c); b,tb=sim7(z,None,b=0,c=0,u=0,cost=c); r,tn,rz,cn=sim7(z,pos,on,cost=c,dec=True); print(g,c,"기준 차 %.1e 결합 차 %.1e"%((b-F[c][1][g]).abs().max(),(r-F[c][0][g]).abs().max()))
        if c==1: A[g],Bb[g]=r,b; k=lambda s:s.loc[:"2023"].mean()*252; print("   개발 연 매매량(배) 기준 %.1f 결합 %.1f 그중 유지 종목 비중 맞추기 %.1f"%(k(tb),k(tn),k(rz)))
for p in(("2020","2026"),("2020","2023"),("2024","2026")): x,y=pool(A).loc[p[0]:p[1]],pool(Bb).loc[p[0]:p[1]]; print(p,"기준",st(y),"결합",st(x),"차 %.2f t %.2f"%((x-y).mean()*25200,boot(x-y)[0]))
