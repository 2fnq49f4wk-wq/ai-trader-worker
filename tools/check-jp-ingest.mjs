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
ok(/if \(market === "jp" \|\| \/\\\.T\$\/\.test\(String\(symbol/.test(s), "executeBuy 입구에서 일본 매수 거부");
ok(!/JP_TOPIX500/.test(s.slice(s.indexOf("async function runTradingCycle("), s.indexOf("async function runTradingCycle(") + 200000)), "거래 사이클이 일본 유니버스를 쓰지 않는다");
const pub = readdirSync("public").filter(f => /\.(js|html)$/.test(f)).map(f => readFileSync("public/" + f, "utf8")).join("\n");
ok(!/live_jp/.test(pub), "화면(public/)은 아직 일본 사본을 읽지 않는다(숨김)");
if (bad) { console.log("\n일본 수집 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 일본 수집(화면·매매 없음) 계약 통과");
