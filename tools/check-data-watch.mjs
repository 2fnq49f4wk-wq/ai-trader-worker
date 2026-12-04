// [V33.912] 데이터 밀림 감시 계약 — 사용자 12/4 "비슷한 데이터 밀리는 것도 해결". V33.910 공개 피드 7시간 멈춤을 감시가 못 봤다.
import { readFileSync } from "node:fs";
const s = readFileSync("src/index.js", "utf8");
let bad = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) bad++; };
const i = s.indexOf("async function dataHealthRun(env)"), blk = s.slice(i, i + 9000);
ok(i > 0, "dataHealthRun 있음");
ok(/J\.pubfeeds = \{ ok: st\.length === 0/.test(blk) && /feedPubWrite\(env, _noCtx, 8000\)/.test(blk), "① 공개 피드 낡음 판정 + 다시 쓰기");
ok(/env\.PUB\.head\("pub\/state\.js"\)/.test(blk) && /await statePubWrite\(env\)/.test(blk), "② 화면 상태 사본 나이 판정 + 다시 쓰기");
ok(/J\.news = \{ ok: ag <= 75 \* 60000/.test(blk) && /updateSectorNewsSentiment\(DB, cfg, true\)/.test(blk), "③ 뉴스 75분 판정 + 다시 모음");
ok(/due\("news", 15 \* 60000\)/.test(blk) && /due\("pubfeeds", DATA_HEAL_GAP_MS\)/.test(blk), "복구 간격(외부 한도 보호)");
const f = s.indexOf("async function feedPubWrite("), fb = s.slice(f, f + 4000);
ok(/await _save\(\);\s*\n\s*\}/.test(fb) && !/if \(n\) \{ try \{ await setState\(env\.DB, "pub_feed_ts", ts\)/.test(fb), "공개 피드 기록 = 쓸 때마다 저장(회차 끝 한 번 저장 금지)");
ok(/if \(why\) \{ ts\[u\] = Date\.now\(\)/.test(fb), "실패 피드도 한 주기 뒤로(굶김 방지)");
ok(/path === "\/api\/pub-feeds"/.test(s), "/api/pub-feeds 상태 주소");
if (bad) { console.log("\n데이터 감시 계약 위반 " + bad + "건 — 배포 차단"); process.exit(1); }
console.log("✓ 데이터 밀림 감시 계약 통과");
