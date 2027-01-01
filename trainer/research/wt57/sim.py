import sys,os,json; sys.path.insert(0,"/tmp/claude-0/s/543828039331/scratchpad/ipo/wf/code")
from base import *
sys.path.insert(0,"/tmp/claude-0/s/543828039331/scratchpad/wt57/out")
import weights as WT
O="/tmp/claude-0/s/543828039331/scratchpad/ipo/data/"; GT=("us","kr","cn"); BB={"us":120,"kr":300,"cn":300}; B=13
def nwt(d):
    d=np.asarray(d,float); n=len(d); e=d-d.mean(); r=[]
    for L in(5,10,21): v=e@e/n+2*sum((1-l/(L+1))*(e[l:]@e[:-l])/n for l in range(1,L+1)); r.append(d.mean()/np.sqrt(v/n) if v>0 else 0.)
    return float(min(r,key=abs))
def load(g):
    z=dict(np.load(O+"f_%s.npz"%g,allow_pickle=True)); X=z.pop("X"); nm=list(z["nm"]); z["vol"]=X[:,:,nm.index("vol20")].astype(float); z["beta"]=X[:,:,nm.index("beta120")].astype(float); rgn=list(z["rgn"]); z["mk"]={k:z["rg"][:,rgn.index(k)].astype(float) for k in("ix_ma200","ix_vol20","vix","credit_r20")}
    b=~np.isin(z["syms"],z["etf"])[None]&np.ones(z["age"].shape,bool)
    if g=="cn": P=wide(list(z["syms"]),g,RAW,"2019-06-01")["c"].ffill().reindex(index=pd.DatetimeIndex(z["cal"]),columns=z["syms"]).values; b&=~(P*100>1e6/12)
    z["b0"]=b; z["q"]=np.load(O+"t_%s_T0.npz"%g)["pool"]; fillday(z,"q"); return z
def fillday(z,key):
    """실전 채점 규칙: 그날 자료 있는 종목이 최근 60일 중앙값의 80% 미만이면 그 날을 버리고 직전 채점을 쓴다"""
    n=pd.Series(np.isfinite(z[key]).sum(1)); bad=np.where(n<.8*n.rolling(60,min_periods=5).median())[0]; z[key]=z[key].copy(); z["age"]=z["age"].copy()
    for i in bad:
        z[key][i]=z[key][i-1]
        for k in("vol","beta"): z[k][i]=z[k][i-1]
        z.setdefault("badday",[]).append(str(z["cal"][i])[:10])
def sim(z,g,scheme="EQ",expo=None,q=None,buy=None,cost=1.):
    """expo: None | 'brake' | 'M1'..'M5' → 일수익, 통계"""
    R=z["R"]; T,N=R.shape; q=np.where(z["ban"],np.nan,z["q"] if q is None else q); buy=(z["b0"]&(z["age"]>=BB[g])) if buy is None else buy; k=K[g]; c=COST[g]*cost; cal=z["cal"]; d0=int(np.searchsorted(cal,np.datetime64("2020-01-02"))); nq=np.isfinite(q).sum(1); lv=z["live"]; mk=z["mk"]
    A=np.zeros((B,N)); E=np.zeros((B,N)); cash=np.ones(B); pk=np.ones(B); br=np.zeros(B,bool); M=np.ones(B); rets=[]; turn=np.zeros(T); mx=[]; mp=[]; order=np.argsort(-np.nan_to_num(q,nan=-9),1,kind="stable"); gross=[]; stops=0
    for t in range(d0,T):
        v0=cash+A.sum(1); f=1+R[t]; A*=f; E=E/f; y=t-1
        pk=np.maximum(pk,v0); dd=v0/pk-1          # 어제 종가까지의 계좌 낙폭
        br=np.where(dd<=-.15,True,np.where(dd>=-.075,False,br))
        for b in range(B):
            h=np.where(A[b]>0)[0]; ph=(t-d0-b)%13
            if len(h):
                s=h[(E[b,h]>1/.85)&lv[t,h]]
                if len(s): x=A[b,s].sum(); cash[b]+=x*(1-c); turn[t]+=x/v0[b]/B; A[b,s]=0; stops+=len(s)
            if (ph in(0,6) and t-d0>=b) or t==d0:
                eq=cash[b]+A[b].sum(); h=np.where(A[b]>0)[0]; o=order[y][:nq[y]]; keep=sorted([j for j in h if q[y,j]>=1-2*k/nq[y]],key=lambda j:-q[y,j])[:k]; hs=set(h); bl=[j for j in o if buy[y,j]][:k]; new=[j for j in bl if j not in hs and lv[t,j]][:max(0,k-len(keep))]; sel=np.array(sorted(keep+new,key=lambda j:-q[y,j]),int)
                if expo is None: M[b]=1.
                elif expo=="brake": M[b]=.5 if br[b] else 1.
                else: M[b]=WT.exposure(float(dd[b]),WT.market_inputs(g,*(float(mk[i][y]) for i in("ix_ma200","ix_vol20","vix","credit_r20"))),rule=expo)
                w=WT._w(q[y,sel],z["vol"][y,sel],z["beta"][y,sel],float(mk["ix_vol20"][y]),scheme)*len(sel)/k; mx.append((y,w.max()))
                tg=np.zeros(N); tg[sel]=w*M[b]*eq*(1-2*c); a=A[b]; hold=(a>0)&(tg>0)&(np.abs(tg-a)<.15*tg)   # 실전: 15% 안 차이는 그대로
                tg[hold]=a[hold]; over=tg.sum()-eq*(1-2*c)
                if over>0: nh=(tg>a); inc=(tg-a)[nh].sum(); tg[nh]-=(tg-a)[nh]*min(1,over/max(inc,1e-12))   # 현금보다 많이 사지 않음
                d=tg-a; tr=np.abs(d).sum(); E[b]=np.where(tg>0,np.where(d>0,(a*E[b]+np.maximum(d,0))/np.maximum(tg,1e-12),E[b]),0); A[b]=tg; cash[b]=eq-tg.sum()-tr*c; turn[t]+=tr/eq/B
        rets.append(float(((cash+A.sum(1))/v0-1).mean())); mp.append(M.copy())
        gr=cash+A.sum(1); gross.append((A.max(1)/gr).mean())
    ix=pd.DatetimeIndex(cal[d0:]); return dict(r=pd.Series(rets,index=ix),turn=pd.Series(turn[d0:],index=ix),mx=pd.Series([w for _,w in mx],index=pd.DatetimeIndex(cal[[i for i,_ in mx]])),m=pd.Series(np.mean(mp,1),index=ix),below=pd.Series((np.array(mp)<.999).mean(1),index=ix))
P={"선택":slice("2020-01-01","2023-12-31"),"확인":slice("2024-01-01",None)}
def st(o,p):
    r=o["r"][p]; e=(1+r).cumprod(); return dict(ret=(e.iloc[-1]**(252/len(r))-1)*100,sh=r.mean()/r.std()*252**.5,mdd=(e/e.cummax().clip(lower=1)-1).min()*100,turn=o["turn"][p].mean()*252,m=o["m"][p].mean(),below=o["below"][p].mean()*100)
