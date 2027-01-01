"""wt57 참고 구현 — 비중(상한 없음 · 고른 안 W5)과 노출 m(고른 안 M2). 입력은 score_composite.py 가 채점할 때 이미 가진 값뿐(dd 만 워커)."""
import numpy as np
NORM={"us":.135,"kr":.165,"cn":.19,"jp":.20}   # 지수 20일 변동성 평소값(2000~2019 중앙값) · jp 는 시험 안 함(어림)
def _vol(vol):
    v=np.asarray(vol,float).copy(); ok=np.isfinite(v)&(v>0); med=np.median(v[ok]) if ok.any() else .02
    v[~ok]=med; return np.maximum(v,.5*med)
def _w(q,vol,beta=None,ix_vol20=None,scheme="W5"):
    """q 내림차순 정렬이 아니어도 됨. 합 = 1"""
    n=len(q)
    if n==0: return np.zeros(0)
    r=np.empty(n); r[np.argsort(-np.asarray(q,float),kind="stable")]=np.arange(1,n+1); conv=n+1-r; v=_vol(vol); eq=np.full(n,1/n); nz=lambda x:x/x.sum()
    if scheme=="EQ": return eq
    if scheme=="W1": return nz(conv)
    if scheme=="W2": return nz(1/v)
    if scheme=="W3": return nz(conv/v)
    if scheme=="W5": return .5*eq+.5*nz(conv/v)
    if scheme=="W4":
        b=np.clip(np.nan_to_num(np.asarray(beta,float),nan=1.),0,3); s=(ix_vol20 or .16)/252**.5; C=np.outer(b,b)*s*s; L=.95*np.outer(v,v); C=np.minimum(C,L); C[np.diag_indices(n)]=v*v; w=nz(1/v)
        for _ in range(200): w=nz(np.sqrt(w/(C@w)))     # w_i·(Cw)_i 를 같게
        return w
    raise ValueError(scheme)
def weights(scores,vols,betas=None,ix_vol20=None,scheme="W5"):
    """{종목:q},{종목:raw_vol20} → {종목:비중}(합 1)"""
    s=sorted(scores,key=lambda x:-scores[x]); w=_w([scores[x] for x in s],[vols.get(x,np.nan) for x in s],[betas.get(x,np.nan) for x in s] if betas else None,ix_vol20,scheme); return {x:float(y) for x,y in zip(s,w)}
_c=lambda x,lo=0.,hi=1.:min(hi,max(lo,x)) if x==x else lo
def market_inputs(g,ix_ma200,ix_vol20,vix,credit_r20):
    n=NORM[g]; return dict(ma=ix_ma200,vr=ix_vol20/n,b=(_c(-ix_ma200/.10)+_c(ix_vol20/n-1)+_c((vix-20)/20)+_c(-credit_r20/.05))/4)
def exposure(dd,mi,rule="M2"):
    """dd = 계좌/고점-1(음수) · mi = market_inputs(...). 고른 M2 는 dd 를 안 쓴다. JS: m=Math.max(.3,Math.min(1,1+ix_ma200/.20))
    계좌까지 보는 차선 M5 — JS: s=clip((-dd-.075)/.15,0,1); m=1-.7*b*(.5+.5*s)  (b 는 채점기가 준다)"""
    s=_c((-dd-.075)/.15)
    if rule=="M1": return min(1.,1.25/max(mi["vr"],1e-6))
    if rule=="M2": return 1. if mi["ma"]!=mi["ma"] else _c(1+mi["ma"]/.20,.3,1.)   # 지수 값이 없으면 1(줄이지 않음)
    if rule=="M3": return 1-.7*s*mi["b"]
    if rule=="M4": return 1-.7*mi["b"]
    if rule=="M5": return 1-.7*mi["b"]*(.5+.5*s)
    raise ValueError(rule)
