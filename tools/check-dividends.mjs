/* [V33.1001] 배당·분배금 입금 게이트 */
import fs from "fs";
const S = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8"); let bad = 0;
const chk = (c, ok, ng) => { console.log((c ? "  ok   " : "  FAIL ") + (c ? ok : ng)); if (!c) bad++; };
const grab = (n) => { const i = S.search(new RegExp("(async )?function " + n + "\\(")); let d = 0; for (let k = S.indexOf("{", S.indexOf(")", i)); k < S.length; k++) { if (S[k] === "{") d++; else if (S[k] === "}" && !--d) return S.slice(i, k + 1); } };
const pre = S.match(/const DIV_FROM = "[^"]+";/)[0], num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
const divNew = new Function(pre + grab("divNew") + "\nreturn divNew;")();
const ev = [{ d: "2026-12-10", a: 1 }, { d: "2026-12-29", a: 0.5 }, { d: "2027-01-05", a: 2 }, { d: "2027-02-01", a: 9 }, { d: "2027-01-04", a: 0 }];
const a = divNew("BND", ev, (d) => (d < "2027-01-01" ? 100 : 40), {}, "2027-01-06");
chk(a.length === 2 && a[0].v === 50 && a[1].v === 80, "주당 금액 × 배당락 전 수량 · 시작일 전·미래·0원 제외", "★배당 계산★ " + JSON.stringify(a));
chk(divNew("BND", ev, () => 100, { "BND|2026-12-29": 1, "BND|2027-01-05": 1 }, "2027-01-06").length === 0 && divNew("BND", ev, () => 0, {}, "2027-01-06").length === 0, "이미 넣은 배당·안 가진 종목은 0", "★배당이 두 번 들어온다★");
/* 끝까지: 가짜 DB·야후 */
const run = async (failAll) => {
  const st = {}, logs = [], T = [{ ts: Date.parse("2026-12-20T15:00:00Z"), symbol: "BND", side: "BUY", qty: 100 }, { ts: Date.parse("2026-12-29T15:00:00Z"), symbol: "BND", side: "SELL", qty: 30 }, { ts: 1, symbol: "NG=F", side: "BUY", qty: 9 }];
  const NOW = Date.parse("2026-12-29T21:30:00Z"), Dt = class extends Date { constructor(...x) { x.length ? super(...x) : super(NOW); } static now() { return NOW; } }; let calls = [];
  const dep = { Date: Dt, _num: num, localDateStr: () => "2026-12-29", getKST: () => ({ totalMin: 0 }), getUSEt: () => ({ totalMin: 990, offset: -5 }), getState: async (d, k, v) => (k in st ? JSON.parse(JSON.stringify(st[k])) : v), setState: async (d, k, v) => { st[k] = v; }, log: async (...x) => logs.push(x[3]),
    yahooFetch: async (u) => { calls.push(u); if (failAll) throw new Error("x"); return { chart: { result: [{ events: { dividends: { a: { date: Date.parse("2026-12-29T14:30:00Z") / 1000, amount: 0.25 } } } }] } }; } };
  const f = new Function(...Object.keys(dep), pre + "let __divMem = {};" + ["divSum", "divNew", "divDaily"].map(grab).join("\n") + "\nreturn { divDaily, divSum };")(...Object.values(dep));
  const DB = { prepare: () => ({ bind: (m) => ({ all: async () => ({ results: m === "bdus" ? T : [] }) }) }) };
  globalThis.__divDone = {}; await f.divDaily({ DB }); globalThis.__divDone = {}; if (st["divs:bdus"]) st["divs:bdus"].day = ""; await f.divDaily({ DB }); return { st, v: await f.divSum(DB, "bdus"), calls };
};
const A = await run(false), B = await run(true);
chk(A.v === 25 && A.st["divs:bdus"].log.length === 1, "배당락일에 일부 팔아도 전날 수량(100주)으로 25 · 같은 날 두 번 돌아도 한 번", "★입금 " + A.v + "★");
chk(A.calls.every((u) => !/NG/.test(u)), "선물은 묻지 않는다", "★선물에 배당 요청★");
chk(!B.st["divs:bdus"], "원천이 막히면 '했다' 로 적지 않는다", "★실패한 날을 건너뛴다★");
chk(/return cash \+ await divSum\(DB, market\);/.test(grab("computeCashFromTrades")) && /cashAfter: cash,/.test(grab("computeCashFromTrades")), "현금 = 재생값 + 배당(체크포인트엔 안 섞음)", "★배당이 현금에 안 들어온다★");
console.log(bad ? "✗ " + bad + "건" : "✓ 배당 입금 계약 통과"); process.exit(bad ? 1 : 0);
