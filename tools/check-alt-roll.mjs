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
/* [V33.1004] 채권 계좌 = 목표 비중 */
const Pl = new Function(S.match(/const ALT_POLICY = [^\n]*\nconst ALT_POLICY_BAND[^\n]*/)[0] + grab("altPolicyPlan") + "\nreturn { ALT_POLICY, altPolicyPlan };")(), px4 = { BND: 70, SHY: 80, TIP: 100, TLT: 80 }, ap = Pl.altPolicyPlan;
chk(Object.keys(Pl.ALT_POLICY).join() === "bdus,bdkr" && Object.values(Pl.ALT_POLICY).every((w) => Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9), "채권 두 계좌만 · 비중 합 100%", "★채권 목표 비중★");
const p1 = ap(Pl.ALT_POLICY.bdus, {}, px4, 100000, 0.001), spent = p1.reduce((a, o) => a + o.d * px4[o.s], 0);
chk(p1.length === 3 && spent > 98500 && spent < 99900, "빈 계좌는 세 종목으로 다 채운다(현금 초과 없음)", "★첫 매수★ " + spent);
const p2 = ap(Pl.ALT_POLICY.bdus, { TLT: 300, BND: 600 }, px4, 10000, 0.001);
chk(p2[0].s === "TLT" && p2[0].d === -300 && ap(Pl.ALT_POLICY.bdus, { BND: 850, SHY: 250, TIP: 200 }, px4, 500, 0.001).length === 0, "목표 밖 종목은 먼저 다 팔고 · 5%p 안이면 그대로", "★맞춤 순서·띠★");
chk(R.indexOf("if (_isPol) {") > 0 && R.indexOf("if (_isPol) {") < iR && R.indexOf("if (_isPol) {") < iE && /if \(_ex && _num\(_ex\.qty, 0\) > 0\) \{ if \(!signal\.pol\) return cash;/.test(S), "채권은 추세 신호로 안 사고판다 · 추가 매수는 목표 비중 차선만", "★채권이 옛 규칙으로 매매된다★");
/* [V33.1056] 원자재 = 유동 비중 */
const Fx = new Function("compFor", S.match(/const CM_ETF = \[[\s\S]*?\n\];/)[0] + S.match(/const BONDS_US = \[[\s\S]*?\n\];/)[0] + S.match(/const BONDS_KR = \[[\s\S]*?\n\];/)[0] + S.match(/const ALT_FLEX = [^\n]*/)[0] + grab("altFlexOf") + "\nreturn (C, now, k) => altFlexOf(C, now, k || 'cm');")((C, g, now) => now - C?.at < 6 ? C.markets[g] : null), cmC = (buy, policy = "switch") => ({ at: 0, markets: { cm: { policy, buy } } });
const fx = Fx(cmC([{ s: "IAU", w: 0.6 }, { s: "BCI", w: 0.1 }, { s: "SGOV", w: 0.3 }, { s: "TSLA", w: 0.5 }]), 1);
chk(fx.on && JSON.stringify(fx.T) === '{"IAU":0.6,"BCI":0.1,"SGOV":0.3}', "채점 비중 그대로 · 모르는 종목은 안 산다", "★원자재 목표 비중★");
chk(Fx(null, 1).on && Fx(null, 1).T === null && Fx(cmC([{ s: "IAU", w: 1 }]), 99).on && Fx(cmC([{ s: "IAU", w: 1 }]), 99).T === null, "채점을 못 읽거나 묵으면 사고팔지 않는다(옛 추세 매매로 안 돌아간다)", "★채점 없을 때★");
chk(!Fx(cmC([], "shadow"), 1).on && !Fx({ at: 0, markets: {} }, 1).on, "switch 가 아니면 종전 규칙", "★되돌리기★");
/* [V33.1057] 채권 두 계좌도 유동 비중 */
const AR = JSON.parse(fs.readFileSync(new URL("../trainer/composite/alt_recipe.json", import.meta.url), "utf8")).groups, bd = (k) => { const a = [...Object.keys(AR[k].budget), AR[k].cash]; const f = Fx({ at: 0, markets: { [k]: { policy: "switch", buy: a.map((s) => ({ s, w: 1 / a.length })) } } }, 1, k); return f.on && Object.keys(f.T).length === a.length; };
chk(["cm", "bdus", "bdkr"].every((k) => AR[k] && AR[k].policy === "switch" && bd(k)) && !Fx({ at: 0, markets: {} }, 1, "bdus").on && Fx(null, 1, "bdkr").T === null, "채권·원자재 레시피 종목을 워커가 모두 안다 · 채점 없으면 고정 비중으로", "★채권 유동 비중★");
const pf = ap({ SGOV: 1 }, { "NG=F": 610, "ZC=F": 41 }, { "NG=F": 2.7, "ZC=F": 440, SGOV: 100, IAU: 70, BCI: 20 }, 3000, 0.001);
chk(pf.length === 3 && pf[0].d === -610 && pf[1].d === -41 && pf[2].s === "SGOV" && pf[2].d * 100 <= 3000 + 610 * 2.7 + 41 * 440, "옛 선물을 먼저 다 팔고 새 비중으로(현금 초과 없음)", "★선물 → ETF 교체★");
chk(/altContractDaily\(cn, 60000\); px = o && o\.price > 0 \? o\.price : null;/.test(R) && /sleeve\.hoursMarket = "us"/.test(R) && /key === "cm" && __cmFlex\) return isTradingWindow\("us"\)/.test(S), "옛 선물은 산 월물 값으로 · 미국 정규장·휴장 판정", "★원자재 체결 시간·값★");
chk(/for \(const g of \["us", "kr", "jp", "cn", "alt", "cm", "bdus", "bdkr"\]\)/.test(S) && /w: Math\.max\(0, Math\.min\(1, _num\(x\.w, 0\)\)\)/.test(S) && /score_alt\.py/.test(fs.readFileSync(new URL("../.github/workflows/unified-q.yml", import.meta.url), "utf8")), "채점 → 업로드 → 워커 배선(비중이 중간에 안 잘림)", "★원자재 채점 배선★");
console.log(bad ? "✗ " + bad + "건" : "✓ 월물 교체 계약 통과"); process.exit(bad ? 1 : 0);
