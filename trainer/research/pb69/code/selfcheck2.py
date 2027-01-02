import json,math,os,sys
h=os.path.dirname(os.path.abspath(__file__)); o=sys.argv[1] if len(sys.argv)>1 else (h+"/.." if os.path.exists(h+"/../catalog.json") else h+"/../out"); bad=lambda x:(_ for _ in()).throw(ValueError(x)); J=lambda f:json.load(open(f),parse_constant=bad)
S,C=J(o+"/pb_stats_new.json"),J(o+"/catalog.json"); P=json.load(open("/home/user/ai-trader-worker/trainer/composite/composite_recipe.json"))["pb_stats"]; ids=[c["id"] for c in C["catalog"]]; ret=[r["id"] for r in C["retired"]]; old=[k[:-3] for k in P["us"] if k.endswith("|-1")]
assert len(ids)==len(set(ids))==C["count"]==100 and not set(ids)&set(ret) and len(ret)==len(set(ret)) and all(r["reason"] for r in C["retired"]); assert set(old)<=set(ids)|set(ret); assert set(S)=={"us","kr","jp","cn"}
for k in("nm_ko","nm_en","desc_ko"): assert len({c[k] for c in C["catalog"]})==100,k
assert {"HY_UPDIP","HY_DRYDIP","HY_SNAP","IBS_LOW","AI_ROTATE"}<=set(ids)
ks={r:set().union(*[set(v) for g in S for k,v in P[g].items() if k.endswith("|"+r)]) for r in("-1","1","0")}; same=nos=0
for g in S:
    assert set(S[g])=={i+"|"+r for i in ids for r in("-1","1","0")}
    for k,v in S[g].items():
        i,r=k.split("|"); assert set(v)<=ks[r],(k,set(v)-ks[r])
        for x in v.values(): assert not isinstance(x,float) or math.isfinite(x)
        if i in old: assert v==P[g][k]; same+=1
        if v["n"]: assert {"n","m","t","hr"}<=set(v)
        else: assert "m" not in v; nos+=r=="-1"
        if r=="-1": assert v["h"]>0 and v["g"] in("confirmed","unconfirmed","negative","thin") and (v["g"]=="thin")==(v["n"]<30) and (v["g"]=="negative")==(v["n"]>=30 and v["m"]<=0) and ("st" in v)==(not(v["n"] and v["m"]>0))
print("통과 · 100종 고유 · 은퇴",len(ret),"· 줄",sum(map(len,S.values())),"· 기존 줄 그대로",same,"· 신호 없음 칸",nos)
