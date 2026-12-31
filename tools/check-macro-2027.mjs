/* [V33.1026] 경제지표 — ① 2027 일정(공식 자료) ② 한국 CPI 를 캘린더 발표치로 ③ 월간 지표가 화면에서 사라지지 않는다 */
import { readFileSync } from "node:fs";
const M = await import("../src/index.js"), H = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
let f = 0; const chk = (c, m, d) => { console.log((c ? "  ok   " : "  FAIL ") + m + (c || !d ? "" : " — " + d)); if (!c) f++; };
const now = Date.parse("2026-12-28T21:00:00Z"), U = (k, o, t = now) => M.macroSchedOf("us", k, { obsDate: o }, t);
chk(U("cpi", "2026-11-01").next === "2027-01-13" && U("ppi", "2026-11-01").next === "2027-01-14" && U("unemployment", "2026-11-01").next === "2027-01-08" && U("core_pce", "2026-11-01").next === "2027-01-28" && U("fed_rate", "2026-12-24").next === "2027-01-27", "미국 다섯 지표의 다음 발표일");
chk(M.macroSchedOf("kr", "base_rate", { obsDate: "2026-11-26" }, now).next === "2027-01-14", "금통위 1/14");
for (const [mk, o] of Object.entries(M.MACRO_SCHED)) for (const [k, a] of Object.entries(o)) if (Array.isArray(a)) {
  chk(a.every((d, i) => !i || d > a[i - 1]) && a.every(d => { const w = new Date(d + "T00:00:00Z").getUTCDay(); return w > 0 && w < 6; }) && a[a.length - 1] >= "2027-11", mk + "." + k + " 오름차순 · 평일 · 2027 말까지");
  const left = Math.round((Date.parse(a[a.length - 1]) - Date.now()) / 86400000); chk(left > 30, mk + "." + k + " 일정표 " + left + "일 남음(30일 밑이면 다음 해를 채울 것)"); }
const kr = { cpi: { value: "2.8", obsDate: "2026-10-01" } }, ev = (t, a, d, p) => ({ country: "KR", title: t, actual: a, date: d, period: p });
chk(M.macroSchedOf("kr", "cpi", kr.cpi, now).lagging === true, "10월분에 멈춘 한국 CPI 는 '수신 대기'");
const tk = M.macroKrFromCalendar(kr, [ev("Inflation Rate YoY", 2.7, "2026-12-01T23:00:00Z", "Nov. 2026"), ev("Inflation Rate YoY", null, "2026-12-30T23:00:00Z", "Dec. 2026"), ev("PPI YoY", 6.6, "2026-12-21T21:00:00Z", "Nov. 2026"), ev("Inflation Rate YoY", 9, "2026-12-02T23:00:00Z", "")], now);
chk(tk.length === 2 && kr.cpi.value === "2.7" && kr.cpi.released === "2026-12-02" && kr.cpi.calNext === "2026-12-31" && kr.ppi.obsDate === "2026-11-01", "캘린더 → 11월분 · 다음 12/31 · period 없으면 안 받음", JSON.stringify(kr));
const s = M.macroSchedOf("kr", "cpi", kr.cpi, now); chk(s.next === "2026-12-31" && !s.est && !s.lagging, "실제 예정일은 '예상' 이 아니다");
const dday = Date.parse("2026-12-30T21:00:00Z"), s2 = M.macroSchedOf("kr", "cpi", kr.cpi, dday); chk(s2.next === "2026-12-31" && !s2.est, "발표 당일 아침에도 12/31(다음 날 '예상' 으로 밀지 않는다)", JSON.stringify(s2));
chk(M.macroSchedOf("kr", "cpi", { ...kr.cpi, obsDate: "2026-12-01", released: "2026-12-31" }, dday).next !== "2026-12-31", "발표가 나온 뒤에는 같은 날을 '다음' 으로 두지 않는다");
chk(/body\.__nwSig === _sig/.test(H), "같은 뉴스를 다시 만들지 않는다");
chk(!M.macroKrFromCalendar(kr, [ev("Inflation Rate YoY", 1, "2026-11-02T23:00:00Z", "Oct. 2026")], now).length && kr.cpi.value === "2.7", "옛 달로 되돌리지 않는다");
chk(/MACRO_MONTHLY\[row\.key\] && row\.obsDate \?/.test(H), "월간 지표의 최신 판정은 관측월로");
{ const m = { regularMarketPrice: 136.67, regularMarketTime: 1798664400 };
  chk(M._chartLastClose(1798641000, 140.48, 135.24, m) === 136.67, "마감 뒤 빈 일봉 종가는 정규장 종가로");
  chk(M._chartLastClose(1798670000, 140.48, 135.24, m) === null && M._chartLastClose(1798641000, 130, 120, m) === null && M._chartLastClose(1798641000, 140, 135, {}) === null, "체결 시각·고저 밖이면 채우지 않는다"); }
if (f) process.exit(1); console.log("check-macro-2027: ok");
