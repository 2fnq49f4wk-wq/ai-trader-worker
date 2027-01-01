// [V33.914] 일본(TOPIX 500 + 닛케이) — 사용자 12/4 "시스템 통합만 · 화면과 AI 매수는 막아 두고 · 거래 사이클도 돌리지 말고".
import { readFileSync, readdirSync } from "node:fs";
const s = readFileSync("src/index.js", "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) bad++; };
const m = s.match(/const JP_TOPIX500 = (\[[^\]]+\])/); const codes = m ? JSON.parse(m[1]) : [];
ok(codes.length >= 480 && codes.length <= 520 && new Set(codes).size === codes.length, "일본 유니버스 TOPIX 500 = " + codes.length + "종(중복 없음)");
ok(/function jpSessionNow\(d\)/.test(s) && /m >= 540 && m < 690\) \|\| \(m >= 750 && m < 930/.test(s), "도쿄 정규장(09:00~11:30 · 12:30~15:30 JST)");
const t = s.indexOf("async function liveQuoteTick("), tb = s.slice(t, s.indexOf("const LIVEQ_LEASE_MS", t));
const jb = tb.slice(tb.indexOf("[V33.914] 일본"), tb.indexOf("if (changed) { try { await PUB.put(LIVE_KEY"));
ok(jb.length > 200 && /PUB\.put\(LIVE_JP_KEY/.test(jb), "일본 시세 = 별도 R2 사본(pub/f/live_jp.js)");
ok(!/DB\.|setState\(|getState\(|INSERT|UPDATE /.test(jb.replace(/getYahooAuth\(env\.DB\)/, "")), "일본 수집 경로에 D1 쓰기·읽기 없음(인증 캐시 제외)");
ok(!/live\[/.test(jb), "일본 값은 화면용 live.js 에 섞지 않는다");
ok(/if \(market === "jp" \|\| market === "cn" \|\| \/\\\.\(T\|SS\)\$\/\.test\(String\(symbol/.test(s), "executeBuy 입구에서 일본·중국 매수 거부");
ok(!/JP_TOPIX500/.test(s.slice(s.indexOf("async function runTradingCycle("), s.indexOf("async function runTradingCycle(") + 200000)), "거래 사이클이 일본 유니버스를 쓰지 않는다");
// [V33.915] 화면 노출(사용자 12/4) — '기타 주식' · 실시간 시세·회사 정보만 · AI 없음
const files = readdirSync("public").filter(f => /\.(js|html)$/.test(f));
const readers = files.filter(f => /live_jp/.test(readFileSync("public/" + f, "utf8")));
ok(readers.length === 1 && readers[0] === "etc-live.js", "일본 사본은 etc-live.js 한 곳에서만 읽는다(" + readers.join(",") + ")");
const si = readFileSync("public/stock-info.js", "utf8");
ok(/function tabsFor\(\) \{ return isFut\(sym\) \? TABS\.slice\(0, 2\) : isEtc\(sym\) \? TABS\.filter\(function \(t\) \{ return t\[0\] !== "ai"/.test(si), "종목 상세: 기타 주식은 AI 분석 탭 없음");
const ez = readFileSync("public/easy-dash.js", "utf8");
ok(/\["jp", "🇯🇵", "닛케이"\], \["cn", "🇨🇳", "상해"\]/.test(ez), "[V33.936] 초보 화면 이름표 = '닛케이' · '상해'");
ok(/const LIVEQ_NAME = "live\d+"/.test(s) && !/idFromName\("live"\)/.test(s), "실시간 루프 객체 이름 상수(코드 바뀌면 올림 — 옛 코드 고착 방지)");
// [V33.917] 지도·종목 상세에도 안정적으로(사용자 12/5)
const ih = readFileSync("public/index.html", "utf8"), dc = readFileSync("public/lux-detail.css", "utf8"), el = readFileSync("public/etc-live.js", "utf8");
ok(/data-market="jp"/.test(ih) && /data-market="cn"/.test(ih) && /if \(fvIsEtcM\(fvHeatMarket\)\) quotes = window\.luxEtc \? window\.luxEtc\.list\(fvHeatMarket\)/.test(ih), "[V33.936] 지도 닛케이·상해 — etc-live 시세로 그린다");
ok(/var isEtc = \/\\\.\(T\|SS\)\$\/\.test\(symbol\)/.test(ih) && /if \(!\(isEtc && luxIsIdx\(symbol\)\) && !\/=F\$\/\.test\(symbol\)\) try \{ if \(window\.luxMine/.test(ih) && /if \(!isEtc && !isFut\) loadDetailCrowd\(\)/.test(ih), "종목 상세: 일본·중국 종목은 모의 매매 막대(V33.942) · 지수는 없음 · 투자심리(AI 의견) 없음");
ok(/#page-detail\.lux-etc\.lux-idx #mineDetailBar,#page-detail\.lux-etc:not\(\.lux-cn\) #detailOB,#page-detail\.lux-etc #detailReportBtn/.test(dc), "종목 상세: 매매 막대·호가·AI 리포트 숨김(CSS)");
ok(/want: function \(on, key, region\)/.test(el) && /SECN: /.test(el) && /live_cn\.js/.test(el), "etc-live: 화면마다 따로 원함(key·지역) · 업종 14묶음 · 일본·중국");
// [V33.919] 지도 값 같으면 다시 안 짓기(폰 렉) · 폰 전문가 시장 버튼 크기
ok(/if \(host\.__fvSig === _sig && host\.__fvSvg\) return;/.test(ih) && /getAttribute\('data-theme'\)/.test(ih.slice(ih.indexOf("var _sig ="), ih.indexOf("var _sig =") + 300)), "지도: 값·테마·크기가 같으면 다시 짓지 않는다(테마 바뀌면 다시)");
ok(/html\.lux-dz \.fv-mvseg button\{min-height:34px/.test(readFileSync("public/lux-liquid.css", "utf8")), "폰 전문가(1/3 축소 보기) 시장 버튼 2배(V33.920 사용자 작게)");
{ /* [V33.1049] 야후가 막히면(429) 미국 정규장만 텐센트 예비 — 실제 함수를 가짜 fetch 로 돌린다 */
  const cut = (h) => { const i = s.indexOf(h); let d = 0; for (let k = s.indexOf("{", i + h.length); k < s.length; k++) { if (s[k] === "{") d++; else if (s[k] === "}") { d--; if (!d) return s.slice(i, k + 1); } } };
  const run = async (sess, yahooOk, day) => {
    const calls = [], puts = {}, syms = Array.from({ length: 120 }, (_, i) => "A" + String.fromCharCode(65 + i % 26) + String.fromCharCode(65 + (i / 26 | 0))).concat(["BRK-B"]);
    const line = (x) => "v_us" + x + '="200~n~' + x + ".N~11~10~10~500" + "~0".repeat(23) + "~" + day + ' 11:03:19~1~9.99~";';
    const f = async (u) => { calls.push(u); return { ok: true, arrayBuffer: async () => new TextEncoder().encode(u.split("q=")[1].split(",").map((x) => line(x.slice(2))).join("\n")).buffer }; };
    const yf = async (u) => { if (!yahooOk) throw new Error("HTTP 429"); return { quoteResponse: { result: decodeURIComponent(u.split("symbols=")[1].split("&")[0]).split(",").map((x) => ({ symbol: x, regularMarketPrice: 12, regularMarketChangePercent: 1, marketState: "REGULAR" })) } }; };
    const tick = new Function("fetch", "yahooFetch", "marketSessionNow", "DEFAULT_US", "localDateStr", "usNightNow", "jpSessionNow", "cnSessionNow", "getYahooAuth", "LIVE_KEY", cut("function tencentUsInto") + "\n" + cut("async function liveQuoteTick") + "\nreturn liveQuoteTick;")(f, yf, (m) => (m === "us" ? sess : "CLOSED"), syms, () => "2026-12-31", () => false, () => "CLOSED", () => "CLOSED", async () => ({}), "live");
    const live = {}, st = { jpSeeded: true, cnSeeded: true }; await tick({ PUB: { put: async (k, v) => { puts[k] = v; } } }, live, true, st);
    return { live, st, tc: calls.filter((u) => /gtimg/.test(u)).length, wrote: !!puts.live, n: Object.keys(live).length }; };
  const A = await run("REGULAR", false, "2026-12-31"), B = await run("REGULAR", true, "2026-12-31"), C = await run("PRE", false, "2026-12-31"), D = await run("REGULAR", false, "2026-12-30");
  ok(A.wrote && A.n === 121 && A.tc === 2 && A.live["BRK-B"][0] === 11 && A.live["BRK-B"][1] === 10 && A.live["BRK-B"][2] === null, "야후 제한 → 미국 정규장은 텐센트로 이어진다");
  ok(B.wrote && B.tc === 0 && C.tc === 0 && !C.wrote && !D.wrote && D.st.usTcDeadUntil > 0, "야후가 되면 안 부른다 · 시간외엔 안 쓴다 · 오늘 체결이 아니면 버린다"); }
if (bad) { console.log("\n일본 수집 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 일본 수집(화면·매매 없음) 계약 통과");
