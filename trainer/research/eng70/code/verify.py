"""따로 짠 계산(실전 파이썬 pb_hybrid._one 을 안에 맞게 고침)과 C 엔진 대조 · 개발 구간만. 기준 차이의 원인 · DSR"""
from runs import *; import inspect, textwrap; from scipy.stats import norm
sys.path.insert(0,W+"out"); import pb_hybrid as X
s=inspect.getsource(X._one)
def r(a,b):
    global s
    assert s.count(a)==1,a; s=s.replace(a,b)
r('def _one(bk, i, n, g, Y, F, R, live, hyb):','def _one(bk, i, n, g, Y, F, R, live, hyb, M):')
r('    for s in list(H):\n','    for s in H: bk["ag"][s]=bk["ag"].get(s,0)+1\n    bk["ag"]={s:bk["ag"][s] for s in H}; bk["cd"]={s:x-1 for s,x in bk["cd"].items() if x>1}\n    for s in list(H):\n')
r('bk["c"] += x[0] * (1 - c); del H[s]','bk["c"] += x[0] * (1 - c); del H[s]; bk["cd"][s]=5')
r('    eq = bk["c"] + sum(x[0] for x in H.values()); m =','    REB=reb; eq = bk["c"] + sum(x[0] for x in H.values()); m =')
r('    if not (((n - i) % 13 in (0, 6) and n >= i) or n == 0): return v0\n','    reb=((n - i) % 13 in (0, 6) and n >= i) or n == 0\n    if not reb and not (M["day"] and n>=i): return v0\n')
r('    ix = Y["_ix"]; kp = ','    ix = Y["_ix"]\n    if not REB: return daily(bk,eq,m,k,c,Y,live,H,q,sg,M,v0)\n    kp = ')
r('if q.get(s, -1) >= band or (hyb','if (s not in M["oc"] if M["day"] else q.get(s, -1) >= band) or s in M["kx"] or bk["ag"][s]<M["mh"] or (hyb')
def daily(bk,eq,m,k,c,Y,live,H,q,sg,M,v0):
    for _ in range(M["day"]):
        v=[s for s in H if s in M["oc"] and H[s][2]<=0 and live.get(s) and s in q]
        if not v: break
        s=min(v,key=lambda s:q[s]); bk["c"]+=H[s][0]*(1-c); del H[s]; bk["cd"][s]=1
    if any(s not in q for s in H): return v0
    sel=list(H); new=[]; fr=k-len(sel)
    for s in Y["s"]:
        if fr>0 and s in sg and s not in H and not bk["cd"].get(s) and live.get(s): new.append(s); fr-=1
    for s in [s for s,b in zip(Y["s"],Y["buy"]) if b][:k]:
        if fr>0 and s not in H and s not in new and not bk["cd"].get(s) and live.get(s): new.append(s); fr-=1
    if not new: return v0
    sel=sorted(sel+new,key=lambda s:-q[s]); w=X.weights([Y["_v"][s] for s in sel])*np.array([1.25 if s in sg or (s in H and H[s][2]>0) else 1. for s in sel]); w=w/w.sum()*len(sel)/k*m*eq*(1-2*c); t={s:a for s,a in zip(sel,w) if s in new}; f=min(1.,bk["c"]/(1+c)/sum(t.values()))
    for s,a in t.items(): H[s]=[a*f,1.,sg.get(s,0)]; bk["c"]-=a*f*(1+c)
    return v0
NSP=dict(X.__dict__); NSP["daily"]=daily; exec(s,NSP); one=NSP["_one"]
g="jp"; O=pickle.load(open(W+"cache/O_dev.pkl","rb")); z=O[g]["z"]; pos,_=arr(O[g],"dip"); P1=pos; sy=[str(x) for x in z["syms"]]; T=len(z["cal"])
ix=pd.DataFrame(np.cumprod(1+np.nan_to_num(z["R"]),0)); ma50=(ix>ix.rolling(50,min_periods=30).mean()).values; x=extras(z,np.where(np.isfinite(z["q"]),z["q"],np.nan),ma50,np.zeros_like(ma50)); ALL=np.ones(T,np.uint8)
for nme,M in (("기준 결합",{}),("DAILY_CONF",dict(day=2)),("TREND_HOLD",dict(kx="trend")),("MIN_HOLD20",dict(mh=20))):
    kw={}; 
    if "day" in M: kw=dict(day=2,oc=x["oc"])
    if "kx" in M: kw=dict(kx=x["trend"])
    if "mh" in M: kw=dict(mh=20)
    ref,_=sim7(z,pos,ALL,**kw); B_=[dict(c=1.,pk=1.,h={},ag={},cd={}) for _ in range(13)]; out=[]; mc=9; mx=0
    for n,t in enumerate(range(z["d0"],T)):
        y=t-1; o=z["ord"][y][:z["nq"][y]]; ss=[sy[j] for j in o]; Y=dict(s=ss,buy=z["buy"][y][o],b=None,_q=dict(zip(ss,z["q"][y][o])),_v=dict(zip(ss,z["vol"][y][o])),_ix={a:i for i,a in enumerate(ss)}); Y["_rk"]={a:i+1 for i,a in enumerate([a for a,b in zip(ss,Y["buy"]) if b])}; F=[{sy[j]:[int(pos[u,j])] for j in np.nonzero(pos[u])[0]} for u in range(max(0,y-2),y+1)]; sg={}
        for f_ in F:
            for a,v in f_.items():
                if Y["_rk"].get(a,1e9)<=24: sg[a]=max(sg.get(a,0),v[0])
        Y["_sg"]=sg; st0=lambda m:{sy[j] for j in np.nonzero(m[y])[0]}; MM=dict(day=M.get("day",0),mh=M.get("mh",0),oc=st0(x["oc"]) if "day" in M else (),kx=st0(x["trend"]) if "kx" in M else ()); Rr=dict(zip(sy,z["R"][t])); lv=dict(zip(sy,z["live"][t])); rs=[]
        for i,bk in enumerate(B_): v0=one(bk,i,n,g,Y,F,Rr,lv,True,MM); rs.append((bk["c"]+sum(h[0] for h in bk["h"].values()))/v0-1); mc=min(mc,bk["c"]); mx=max(mx,len(bk["h"]))
        out.append(np.mean(rs))
    print(nme,"일본 개발 전체 최대차 %.1e"%np.abs(np.array(out)-ref.values).max(),"최소 현금 %.1e 최대 종목 수 %d"%(mc,mx))
k=dict(z); kx=(z["q"]>=1-6.*12/12/ (z["nq"][:,None]/6)) if False else (z["q"]>=(1-3.*K[g]/z["nq"])[:,None]); print("띠 3K = 2K+유지표 대조 %.1e"%(sim7(z,pos,ALL,band=3.)[0]-sim7(z,pos,ALL,kx=kx)[0]).abs().max())
DD=pickle.load(open(W+"cache/final.pkl","rb"))[1.]
for g in MK:
    z=O[g]["z"]; p,_=arr(O[g],"dip"); a=sim7(z,p,switch(z,p,1.))[0]; d=(a-DD[0][g].loc[:"2023"]).abs(); print(g,"개발판−전체판 차 나는 날",int((d>1e-12).sum()),[str(i.date()) for i in d.index[d>1e-12]][:4])
TR=pd.read_pickle(W+"cache/trials.pkl"); d=pool(DD[0])-pool(DD[1]); sr=d.mean()/d.std(); v=TR.sr.std(); N=931+147+11; s0=v*((1-.5772)*norm.ppf(1-1/N)+.5772*norm.ppf(1-1/(N*np.e))); print("DSR 지금 결합(hyb66 공개 결과, 시도 %d)"%N,round(float(norm.cdf((sr-s0)*np.sqrt(len(d)-1)/np.sqrt(1-d.skew()*sr+(d.kurt()+2)/4*sr*sr))),3))
D=json.load(open(E7+"cache/dev.json")); n=988
for k_ in CFG: print(k_,"DSR(개발)",round(float(norm.cdf((D[k_]["sr"]-s0)*np.sqrt(n-1))),4))
