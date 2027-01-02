"""AI 순위 교체: 결합을 끈 기준 책(hyb66 엔진)이 실제로 산 자리 하나 = 거래 하나(13권에서 산 날·판 날이 같으면 한 번만)"""
import sys,os; sys.path.insert(0,os.environ["S"]+"/hyb66/code")
import H as HY, ctypes; from c2 import *
L0=HY._L; LT=ctypes.CDLL(Q2+"code/eng_trace.so"); LT.tl.restype=ctypes.POINTER(ctypes.c_int); RT2=dict(us=.1,kr=.5,jp=.2,cn=.2)
def calc(g):
    z=HY.zl(g,"full"); HY._L=L0; r0=HY.sim(z)[0]; HY._L=LT; r1=HY.sim(z)[0]; HY._L=L0; n=LT.ntl(); E=np.ctypeslib.as_array(LT.tl(),(n*4,)).reshape(n,4).copy(); T,N=z["R"].shape; cal=pd.DatetimeIndex(z["cal"])
    d=pd.DataFrame(E,columns=["b","j","t0","t1"]); d=d[cal[d.t0-1]>=pd.Timestamp("2024-01-01")]; raw=len(d); d=d.groupby(["j","t0","t1"]).size().rename("books").reset_index(); d["open"]=d.t1==T; d["e"]=d.t1.clip(upper=T-1); d=d[d.e>d.t0]
    R=z["R"]; lg=np.r_[np.cumprod(1+R,0)]; ok=(z["live"]>0)&~z["etf"]; mk=np.cumsum(np.log1p(np.nan_to_num(np.nanmean(np.where(ok,R,np.nan),1)))); pp=pickle.load(open(Q+"pb55/cache/P_full_%s.pkl"%g,"rb")); ix=pd.Series(pp["ix"],pp["cal"]).reindex(cal).ffill().values
    P=panel_of(g,"full"); ti=pd.DatetimeIndex(P["cal"]).get_indexer(cal); s_=market2(g,"full"); rg=s_.reg; rows=[]
    for a in d.itertuples():
        ab=(lg[a.e,a.j]/lg[a.t0,a.j]-1)*100-RT2[g]; m=(np.exp(mk[a.e]-mk[a.t0])-1)*100; b=z["buy"][a.t0-1]>0; rn=((lg[a.e,b]/lg[a.t0,b]-1)*100-RT2[g]).mean(); rows.append(dict(g=g,t=a.t0-1,j=a.j,reg=int(rg[ti[a.t0-1]]) if ti[a.t0-1]>=0 else -9,abs=ab,ex=ab-m,ix=ab-(ix[a.e]/ix[a.t0]-1)*100,own=ab-rn,h=a.e-a.t0,open=a.open,books=a.books))
    x=pd.DataFrame(rows); x["H"]=int(np.ceil(x.h.quantile(.9))); R1={**one(x),"reg":{int(r):one(y) for r,y in x.groupby("reg")},"h":int(x.h.median())}; closed=one(x[~x.open]); w=x.books/x.books.sum()
    print(g,"엔진 재현 최대차",float((r0-r1).abs().max()),"책별 자리",raw,"→ 거래",len(x),"안 끝난 것",int(x.open.sum()),"보유 중앙",x.h.median(),"평균",round(x.h.mean(),1),"p90",int(x.H.iloc[0]),"| m",R1["m"],"t",R1["t"],"hr",R1["hr"],"own",R1["own"],"abs",R1["abs"],"지수초과",R1["ix"],"| 끝난 것만",closed["m"],"| 권수 가중",round(float((x.ex*w).sum()),3),"중앙값",round(x.ex.median(),2),"reg",{k:(v["n"],v.get("m")) for k,v in R1["reg"].items()},flush=True); return R1
if __name__=="__main__": pickle.dump({g:calc(g) for g in MK},open(Q2+"cache/rot.pkl","wb"))
