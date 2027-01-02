"""신호가 실제로 뜬 날마다 잘라 보기(매매법마다 뜬 날 2개 이상) + 일부러 미래를 넣은 신호를 잡는지 확인"""
from c2 import *
g=sys.argv[1]; p=panel_of(g,"full"); F=sig2(g,"full",p); cal=p["cal"]; T=len(cal); left=set(F); days=[]; cov={k:0 for k in F}; a=int(np.searchsorted(cal.values,np.datetime64("2020-01-01")))
fire={k:np.nonzero(v[a:].any(1))[0]+a for k,v in F.items()}; none=[k for k in F if not len(fire[k])]
for q in(.35,.8):
    need={k for k in F if k not in none}
    while need:
        k=min(need,key=lambda k:len(fire[k])); n=int(fire[k][int(q*(len(fire[k])-1))]); days.append(n); need-={j for j in need if F[j][n].any()}
bad=0; ctl=0
for n in sorted(set(days)):
    D={k:v.iloc[:n+1].copy() for k,v in p["D"].items() if k!="_ind"}; S=N2.signals(D,g,p["ix"][:n+1],p["age"][:n+1],p["liq"][:n+1],None)
    for k in S:
        d=int(((S[k][-1]&p["live"][n])!=F[k][n]).sum()); bad+=d; cov[k]+=int(F[k][n].sum())
        if d: print(g,k,cal[n].date(),d)
    c=p["D"]["close"]; f=(c.shift(-1)>c*1.01).values[n]; t=(D["close"].shift(-1)>D["close"]*1.01).values[-1]; ctl+=int((f!=t).sum())
print(g,"자른 날",len(set(days)),"불일치",bad,"· 매매법별 점검된 신호 최소",min(v for k,v in cov.items() if k not in none),"· 2020년 뒤 신호 없음",none,"· 일부러 넣은 미래 신호는",ctl,"칸 잡음",flush=True)
