import json,numpy as np,pandas as pd
F="/tmp/claude-0/-home-user-ai-trader-worker/a59f5d5d-4412-5641-aa46-9c6c8ba7fae3/scratchpad/firm"
KO=dict(oil="유가",gas="천연가스",gold="금",copper="구리",dollar="달러지수",fx="환율",rate10y="미국 10년 금리",credit="신용(하이일드-국채)",vix="VIX(공포지수)",btc="비트코인",semi="반도체 업종",software="소프트웨어 업종",bank="지역은행 업종",energy="에너지 업종",health="헬스케어 업종",biotech="바이오 업종",staples="필수소비재 업종",utility="유틸리티 업종",housing="주택건설 업종",retail="소매 업종",defense="방산 업종",metals="금속·광산 업종",small="미국 소형주",china="중국 대형주",us_mkt="미국 증시(전날)")
r=lambda x,n=3:None if x is None or not np.isfinite(x) else round(float(x),n)
out={"meta":{"형식":"cards[시장][티커]={d:[[요인,1표준편차 움직임당 초과수익%p,요인 단위당%p,z,신뢰도],..3개],r2,imp20,earn,st}","단위당":"요인 +1%(금리는 +0.10%p)일 때 시장(동일가중) 대비 초과수익 %p","신뢰도":"h=|z|≥4·1년 전과 부호 같음, m=|z|≥2.5·부호 같음, l=그 외(참고만)","매매조건사용":False,"왜":"사전 등록 시험(A1~A8)에서 이 값들은 현행 모델보다 수익을 높이지 못함. 설명용으로만 표시.","factors":KO,"earn":"n=발표 수, abs=평균 |반응|%, last=[발표일,이익 서프라이즈(SUE),반응%], drift=발표 뒤 40일 이어짐(+)/되돌림(-) 성향(축소 추정, 반응 +8%당 %p), se, c=신뢰도","st":"eph/sph=자기 5년 역사 속 이익수익률/매출수익률 백분위(1=가장 쌈), dm=순이익률 전년비 %p, iss=주식수 1년 변화%, si=공매도/주식수%, dsi=60일 변화%p, px5=5년 주가 범위 위치(0~1), vol=최근 60일 변동성의 5년 백분위"},"cards":{}}; stat={}
for g in("us","kr"):
    D=pd.read_pickle(F+"/f1_%s.pkl"%g); K=D["sets"]["K"]; ks=sorted(D["cards"]); c,old=D["cards"][ks[-1]],D["cards"][ks[0]]; fn=list(D["fac"].columns); A=D["a"]; T=len(A); syms=D["syms"]; out["meta"]["asof_"+g]=str(D["cal"][-1].date()); out["meta"]["beta_asof_"+g]=ks[-1]
    # 1년 전 민감도로 이후 1년 설명력
    u=int(np.where(D["cal"]==pd.Timestamp(ks[0]))[0][0]); X=np.log1p(D["X"].clip(-.5,.5)).fillna(0).values[u+1:u+253][:,old["idx"]]; X=X-X.mean(0); Z=D["fac"].values[u+1:u+253]; Z=(Z-Z.mean(0))/old["fs"]; e=lambda B:1-((X-Z@B.T)**2).sum(0)/(X**2).sum(0); stat[g]={"OOS R2 EB":r(np.median(e(old["beta"]))),"OOS R2 단순":r(np.median(e(old["ols"]))),"내표본 EB":r(np.median(old["r2"]))}
    f2=pd.read_pickle(F+"/f2_us.pkl")["ann"] if g=="us" else None; a4=pd.read_pickle(F+"/a4_us.pkl") if g=="us" else None; P={}
    iz={x:i for i,x in enumerate(c["idx"])}; io={x:i for i,x in enumerate(old["idx"])}; hi,lo=A.iloc[-1260:].max(),A.iloc[-1260:].min(); V=D["R"].rolling(60,min_periods=40).std().iloc[-1260:]; vp=V.rank(pct=True).iloc[-1]; cnt={"h":0,"m":0,"l":0}
    for s in K:
        if s not in syms: continue
        j=syms.index(s); q={}
        if j in iz:
            b,se=c["beta"][iz[j]],c["se"][iz[j]]; o=np.argsort(-abs(b))[:3]; L=[]
            for k in o:
                z=b[k]/se[k]; same=j in io and np.sign(old["beta"][io[j]][k])==np.sign(b[k]); cf="h" if abs(z)>=4 and same else "m" if abs(z)>=2.5 and same else "l"; cnt[cf]+=1; L.append([fn[k],r(b[k]*100,2),r(b[k]/c["fs"][k]*(.1 if fn[k]=="rate10y" else .01)*100,2),r(z,1),cf])
            q["d"]=L; q["r2"]=r(c["r2"][iz[j]],2); q["imp20"]=r(b@c["F20"]*100,1)
        st={"px5":r((A.iloc[-1,j]-lo.iloc[j])/(hi.iloc[j]-lo.iloc[j]),2),"vol":r(vp.iloc[j],2)}
        if g=="us":
            G=lambda k,m=1,n=2:r(f2[k][-1,j]*m,n); st.update(eph=G("eph"),sph=G("sph"),dm=G("dmar",100,1),iss=G("iss",100,1),si=G("si",100,1),dsi=G("dsi",100,1)); E=a4["ev"][a4["ev"].j==j]
            if len(E)>=6:
                l=E.iloc[-1]; uu,us,_=a4["UI"][2027]; d,s_=uu[j]*100,us[j]*100; q["earn"]=dict(n=len(E),abs=r(E.rea.abs().mean()*100,1),last=[str(D["cal"][int(l.E)].date()),r(l.sue,1),r(l.rea*100,1)],drift=r(d,2),se=r(s_,2),c="m" if abs(d)>2*s_ else "l")
        q["st"]={k:v for k,v in st.items() if v is not None}; P[s]=q
    out["cards"][g]=P; stat[g].update(n=len(P),요인신뢰=cnt,표류유의=sum(x.get("earn",{}).get("c")=="m" for x in P.values()))
json.dump(out,open(F+"/out/firm_cards.json","w"),ensure_ascii=False,separators=(",",":"),allow_nan=False); print(json.dumps(stat,ensure_ascii=False)); print({k:out["cards"]["us"][k] for k in("XOM","NVDA")}); print(out["cards"]["kr"]["000660.KS"])
