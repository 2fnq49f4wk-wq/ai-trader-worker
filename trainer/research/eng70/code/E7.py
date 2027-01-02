"""eng70 공용: 책 자료·신호·스위치·엔진. mode='dev' 는 2023-12-31 뒤 행이 없는 파일만 읽는다"""
from s2 import *
E7=os.environ["S"]+"/eng70/"; L7=ctypes.CDLL(E7+"code/eng70.so"); FIN=dict(b=1,c=1,pm=2,L=3,u=.25)
def sim7(z,pos=None,on=None,a=0,b=1,c=1,L=3,pm=2,u=.25,cost=1.,band=2.,tol=.15,day=0,mh=0,kx=None,oc=None,tie=None,dec=False):
    T,N=z["R"].shape; O0=np.zeros((T,N),np.uint8); f=lambda x:O0 if x is None else np.ascontiguousarray(x,np.uint8); pos,kx,oc,tie=map(f,(pos,kx,oc,tie)); on=np.ones(T,np.uint8) if on is None else np.ascontiguousarray(on,np.uint8)
    bm=band[z["g"]] if isinstance(band,dict) else band
    p=np.array([K[z["g"]],COST[z["g"]]*cost,a,b,c,0,L,pm,u,0,0,bm,tol,day,mh],float); r=np.zeros(T); tn=np.zeros(T); rz=np.zeros(T); cn=np.zeros(5); q=lambda x:x.ctypes.data_as(P); i=ctypes.c_int
    L7.sim(i(T),i(N),i(z["d0"]),q(z["R"]),q(z["q"]),q(z["ord"]),q(z["nq"]),q(z["buy"]),q(z["live"]),q(z["vol"]),q(z["bb"]),i(int(z["g"]!="jp")),q(pos),q(O0),q(on),q(kx),q(oc),q(tie),q(p),q(r),q(tn),q(cn),q(rz)); x=pd.DatetimeIndex(z["cal"][z["d0"]:]); s=lambda v:pd.Series(v[z["d0"]:],x); return (s(r),s(tn),s(rz),cn/13) if dec else (s(r),s(tn))
def switch(z,pos,cost): b,_,_=sim(z,cost=cost); f,_,_=sim(z,pos,cost=cost,**FIN); return sw2(z,f-b)
