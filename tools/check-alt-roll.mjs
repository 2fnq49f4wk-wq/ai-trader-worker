/* [V33.997] 선물 월물 교체 게이트 — 연속선물이 다음 월물로 바뀐 값 차이를 손익·지표로 세지 않는다(12-23 천연가스 가짜 손절 −$2,363). */
import fs from "fs";
const S = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8"); let bad = 0;
const chk = (c, ok, ng) => { console.log((c ? "  ok   " : "  FAIL ") + (c ? ok : ng)); if (!c) bad++; };
const grab = (n) => { const i = S.search(new RegExp("(async )?function " + n + "\\(")); let d = 0; for (let k = S.indexOf("{", S.indexOf(")", i)); k < S.length; k++) { if (S[k] === "{") d++; else if (S[k] === "}" && !--d) return S.slice(i, k + 1); } };
const F = new Function("fetchDailyFull", "_dayNumOf", "_num", S.match(/const ALT_MON = \{[^\n]*\};/)[0] + "\n" + ["altContractOf", "altContractPrev", "altContractDaily", "altSplice", "altContractAtOpen"].map(grab).join("\n") + "\nreturn { altContractOf, altContractPrev, altSplice, altContractAtOpen };");
const mk = (base, n, from = 100) => { const c = Array.from({ length: n }, (_, i) => base + (i % 5) * 0.01); return { price: c[n - 1], closes: c, highs: c, lows: c, opens: c, volumes: c, days: c.map((_, i) => from + i) }; };
const jan = mk(3.5, 80), feb = mk(3.1, 80);   // 0~79일째 · 연속선물은 마지막 날만 2월물
const raw = {}; for (const k of ["closes", "highs", "lows", "opens", "volumes", "days"]) raw[k] = jan[k].slice(0, 79).concat(feb[k].slice(79)); raw.price = feb.price;
const A = F(async (s) => ({ "NGF27.NYM": jan, "NGG27.NYM": feb }[s] || Promise.reject(new Error("404"))), (ms) => ms, (v, d) => (typeof v === "number" ? v : d));
const T = Date.parse("2026-12-24T00:00:00Z");
chk(A.altContractOf("NG=F", "Natural Gas Feb 27", "NYM", T) === "NGG27.NYM" && A.altContractOf("ZW=F", "Chicago SRW Wheat Futures,Mar-2", "CBT", T) === "ZWH27.CBT" && A.altContractOf("GC=F", "Gold Dec 26", "CMX", T) === "GCZ26.CMX" && A.altContractOf("BZ=F", "Brent Crude Oil Last Day Financ", "NYM", T) === null, "이름 → 월물 기호(연도 잘림 포함) · 월이 없으면 null", "★월물 기호가 틀린다★");
chk(A.altContractPrev("NGF27.NYM", 1) === "NGZ26.NYM" && A.altContractPrev("KCK27.NYB", 2) === "KCH27.NYB", "앞 월물(해 넘김 포함)", "★앞 월물 계산★");
const sp = A.altSplice(raw, feb);
chk(sp.closes.length === 80 && Math.max(...sp.closes) < 3.2 && Math.abs(sp.prevClose - feb.closes[78]) < 1e-9 && sp.price === feb.price && sp.days.every((d, i) => d === 100 + i), "지표 이력 = 지금 월물 하나(값 계단 없음)", "★월물이 섞인 이력으로 지표를 낸다★");
chk(A.altSplice(raw, null) === raw && A.altSplice(raw, mk(3, 20)) === raw, "월물 이력이 없거나 짧으면 종전 그대로", "★빈 월물 이력★");
chk(await A.altContractAtOpen({ opened_ts: 150 }, raw, "NGG27.NYM") === "NGF27.NYM" && await A.altContractAtOpen({ opened_ts: 179 }, raw, "NGG27.NYM") === "NGG27.NYM", "기록 없는 옛 보유의 월물을 산 날 종가로 찾는다", "★옛 보유 월물 판정★");
const R = grab("runAltSleeveCycle"), iR = R.indexOf("held.meta.cn !== _cn"), iE = R.indexOf("evaluateSell(held");
chk(iR > 0 && iR < iE && /executeSellAlt\(DB, sleeve, symbol, held, held\.qty, o\.price, "ROLL/.test(R), "교체는 손절 평가보다 먼저 · 산 월물 시세로 청산", "★다른 월물 값으로 손절을 평가한다★");
chk(/p\.strategy === "swing" \|\|/.test(R) && /SET strategy = 'swing'/.test(R), "swing 이 아닌 슬리브 보유를 바로잡는다", "★고아 포지션이 평가 밖에 남는다★");
const re = new RegExp(S.match(/const m = \/(\\\]\\\[\(\?:\[A-Z\]\+-\)\?\(\[A-Z_\]\+\)\\\])\/\.exec\(lots/)[1]);
chk(re.exec("[RULE][CM-SWING] SW_VOL_SPK")[1] === "SWING" && re.exec("[AI][TREND] x")[1] === "TREND", "정합성 복구가 하이픈 꼬리표를 읽는다", "★복구가 전략을 rule 로 만든다★");
console.log(bad ? "✗ " + bad + "건" : "✓ 월물 교체 계약 통과"); process.exit(bad ? 1 : 0);
