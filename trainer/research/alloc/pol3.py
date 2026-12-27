import json,math
T=json.load(open("out/flex_today.json")); s={}
for g in("us","kr"):
    a,b=T[g]["표본밖(UNSEEN·THIRD)"],T[g]["실전 종목 풀(KNOWN·부풀림)"]; H=round(a["H_today"],4); w=1/(1+math.exp(-(math.log(3)+2*H)))
    s[g]={"etf":{"us":"SPY","kr":"278530.KS"}[g],"seed_H":H,"ai_weight_today":round(w,3),"etf_weight_today":round(1-w,3),"asof":a["date"],"if_no_history_H0":0.75,"if_known_pool_inflated":round(b["target_today"],3),"last1y_target_ai":{k:round(v,3) for k,v in a["last1y_target"].items()},"last1y_trades":a["trades_last1y_mean"]}
json.dump({"version":"flex-C8","date":"2026-12-27","status":"사전 기준 미달 - 연속형 중 가장 덜 나쁜 안","supersedes":"policy2.json 의 비중 규칙","plan_md5":["6890887e8e92400a6c2aa47cdd55588f","b305bdf031b1889c03a061df96f26bce"],
"formula":{"d_t":"ln(1+AI몫 총수익_t) - ln(1+ETF 총수익_t)  (AI몫 = AI 주식만, 비용 뒤, 현금 제외)","H_t":"0.5^(1/252)*H_{t-1} + d_t","w_ai":"1/(1+exp(-(ln3 + 2*H_t)))","w_etf":"1 - w_ai","cash":0},
"constants":{"half_life_days":252,"decay":0.5**(1/252),"eta":2,"center_logit":math.log(3),"center_ai_weight":.75,"clip":None},
"history_days_needed":"상태 H 한 개만 저장(과거 창 불필요). H 를 다시 계산하려면 약 1100거래일(5% 오차)",
"execution":{"signal":"t 종가","trade":"다음 거래일","band_abs_pp":5,"action":"목표까지 한 번에","max_updates_per_day":1,"missing_data":"AI 또는 ETF 종가가 없으면 H 를 갱신하지 않고 다음 날 누적수익으로"},
"exposure_200d":False,"drawdown_brake":False,"disaster_stop_pct":15,"markets":s,
"reproduce":"cd %s && for g in us kr; do python3 -W ignore flex.py real $g; python3 -W ignore flex.py null $g 0; done; python3 -W ignore flex.py today; python3 pol3.py"%__import__("os").getcwd()},open("out/policy3.json","w"),ensure_ascii=False,indent=1); print(json.dumps(s,ensure_ascii=False))
