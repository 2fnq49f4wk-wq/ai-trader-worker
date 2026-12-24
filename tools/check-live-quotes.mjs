/* [V33.984] 실시간 시세 공개 사본 계약 — D1 에 쓰지 않고(비용) 정규장·화면 열림일 때만 · 화면은 더 새 값만 덮는다 */
import { readFileSync } from "node:fs";
const S = readFileSync(new URL("../src/index.js", import.meta.url), "utf8"), H = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
let fails = 0; const chk = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) fails++; };
const fn = S.slice(S.indexOf("async function liveQuotePub("), S.indexOf("async function extQuoteSweep("));
chk(fn.length > 200 && /marketSessionNow\(m, now\) === "REGULAR"/.test(fn), "정규장만");
chk(/state_last_req/.test(fn) && /15 \* 60000/.test(fn), "15분 안에 화면을 본 사람이 있을 때만");
chk(!/DB\.prepare|setState\(|savePosition|fetchBatchQuotes\(tk, \{[^}]*DB/.test(fn), "D1 쓰기 없음(시세는 opts.DB 없이)");
chk(/pub\/f\/live\.js/.test(fn) && /__livePubAt/.test(fn), "R2 공개 사본 1개 · 45초 스로틀");
chk(/try \{ await liveQuotePub\(env\); \} catch \(e\) \{\}/.test(S), "크론 매분 호출(실패해도 사이클 계속)");
chk(/var liveApply = window\.__luxLiveApply = function/.test(H) && /window\.__luxLiveApply\(x\)/.test(H) && /v\[2\] <= w\.ts\) continue/.test(H) && /document\.hidden/.test(H), "화면: 보일 때만 · 더 새 값만 덮기");
chk(/window\.refreshAll = refreshAll/.test(H), "새 시세 받으면 바로 다시 그림");
console.log(fails ? "\n✗ " + fails + "건 실패" : "\n✓ 실시간 시세 계약 통과"); process.exit(fails ? 1 : 0);
