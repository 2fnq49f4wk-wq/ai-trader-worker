/* [V33.932] 오프라인·오류 설명·연결 진단 계약 — 사용자 12/7 "인터넷 연결 없을 때 표시 · 오류 번호 설명 · 사용자 쪽이면 해결 방법/진단 도구".
 *  ① 서비스워커: 문서 사본이 없으면 JSON 글자 대신 안내 화면 · 설치 때 첫 화면 사본 · 쿼리 무시 일치
 *  ② net-status.js 가 화면에 실린다 · 토스트가 오류 설명을 붙인다 · 메뉴에 연결 진단
 *  ③ 설명표: HTTP 번호·브라우저 오류 문구 → 제목·설명·누구 쪽·해결 */
import { readFileSync } from "node:fs";
import vm from "node:vm";
const R = (f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8");
const SW = R("sw.js"), NS = R("net-status.js"), H = R("index.html");
let fails = 0;
const chk = (c, m) => { if (c) console.log("  ok   " + m); else { fails++; console.log("  FAIL " + m); } };
chk(/const OFFLINE_HTML = /.test(SW) && /new Response\(OFFLINE_HTML/.test(SW) && /ignoreSearch: true/.test(SW) && /rt\.put\('\/', r\)/.test(SW), "① 서비스워커: 안내 화면 · 첫 화면 사본 · 쿼리 무시");
chk(/function healTick\(\)/.test(NS) && /window\.__luxHeal\(\)/.test(NS) && /window\.__luxHeal = function/.test(H), "④ '로딩 중' 멈춘 칸 자가 복구(__luxHeal)");
chk(/<script src="\/net-status\.js\?v=[\d.]+" defer><\/script>/.test(H), "② net-status.js 가 실린다");
chk(/window\.luxErrHtml\(String\(msg\)\)/.test(H) && /window\.__luxRefreshAll = /.test(H) && /data-luxdiag="1"/.test(H), "② 토스트 설명 · 다시 연결 새로고침 · 메뉴 연결 진단");
// ③ 설명표 실제 실행
const win = { addEventListener() {}, location: { search: "", pathname: "/" }, navigator: { onLine: true }, CustomEvent: function () {} };
const doc = { documentElement: { classList: { add() {}, remove() {}, contains() { return false; } } }, readyState: "complete", head: { appendChild() {} }, createElement() { return { setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {} } }; }, addEventListener() {}, querySelectorAll() { return []; } };
const ctx = { window: win, document: doc, navigator: win.navigator, location: win.location, addEventListener() {}, setTimeout, clearTimeout, setInterval: () => 0, WeakMap, performance: { now: () => 0 } };
win.window = win; vm.createContext(ctx);
try { vm.runInContext(NS, ctx); } catch (e) { console.log("run err", e.message); }
const ex = win.luxErrExplain;
chk(typeof ex === "function", "③ luxErrExplain 내보냄");
if (typeof ex === "function") {
  const a = ex("조회 실패: HTTP 503"), b = ex("TypeError: Failed to fetch"), c = ex("SSL certificate error"), d = ex("뭔가 됨");
  chk(a && a.code === 503 && a.who === "both" && a.fix, "③ HTTP 503 → 번호·누구 쪽·해결");
  chk(b && b.who === "me" && /VPN|차단기/.test(b.fix), "③ Failed to fetch → 사용자 쪽 · 해결 방법");
  chk(c && /날짜|시간/.test(c.fix), "③ HTTPS/인증서 → 기기 시계 안내");
  chk(d === null, "③ 오류가 아니면 설명을 안 붙인다");
}
if (fails) { console.log("\n✗ " + fails + "건 실패"); process.exit(1); }
console.log("\n✓ 오프라인·오류 설명 계약 통과");
