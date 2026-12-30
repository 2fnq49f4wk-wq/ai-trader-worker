// [V33.1030] 비용 폭증 막이 — 사용자 12-29 "성능을 올려도 항상 최소 금액이여야해".
//   billing-probe 출력(bill.txt)의 ★Cloudflare 실측★으로 이번 청구 주기 끝까지의 예상 사용량을 요금제 포함분과 비교한다.
//   넘을 것 같으면(100%) 작업을 실패로 표시해 알리고, 90% 부터는 경고만. 서버 일 0 · 추가 비용 0(이미 있는 하루 4회 작업 안에서 돈다).
import { readFileSync } from "node:fs";
const NAME = { d1Read: "D1 읽은 행", d1Write: "D1 쓴 행", cpuMs: "CPU", req: "요청 수", r2A: "R2 쓰기 작업", r2B: "R2 읽기 작업" };
export function judge(text) {
  const L = String(text).split("\n"), get = (k) => L.filter((l) => l.startsWith("BILL " + k + " ")).map((l) => JSON.parse(l.slice(6 + k.length)));
  const err = [], warn = [], info = [];
  const add = (name, r, w = 0.9) => { const m = name + " " + (r * 100).toFixed(0) + "%"; (r > 1 ? err : r > w ? warn : info).push(m); };
  const p = get("plan")[0];
  if (p) for (const k of Object.keys(NAME)) add(NAME[k] + "(주기 끝 예상)", (p.proj[k] || 0) / p.included[k]);
  else err.push("청구 주기 예상값 없음 — 실측이 끊겼다");
  const gb = get("r2_total_gb")[0]; if (gb != null) add("R2 저장", gb / 10, 0.8);
  const d1 = [].concat(get("d1_size_bytes")[0] || []).reduce((a, b) => a + b, 0); if (d1) add("D1 저장", d1 / 5e9);
  const day = get("hour").slice(-24).reduce((s, r) => s + r.rowsReadM, 0); if (day > 600) err.push("최근 24시간 D1 읽은 행 " + Math.round(day) + "백만(하루 한도 6억) — 상위 쿼리(topq) 확인");
  return { err, warn, info };
}
/* [V33.1042] 청구 주기 끝 예상 — 남은 날(오늘 포함)은 7일 안의 같은 요일 값, 없으면 끝난 날 평균 */
export function projectCycle(byDay, cycle, now, cEnd, keys) {
  const D = 86400000, iso = (t) => new Date(t).toISOString().slice(0, 10), t0 = Date.parse(iso(now)), done = Object.keys(byDay).filter((d) => d < iso(now)).sort().slice(-7), out = {};
  for (const k of keys) {
    const today = (byDay[iso(now)] || {})[k] || 0, avg = done.length ? done.reduce((s, d) => s + (byDay[d][k] || 0), 0) / done.length : today;
    let v = cycle[k] - today;
    for (let t = t0; t < +cEnd; t += D) { let b = t; while (b >= t0) b -= 7 * D; const r = byDay[iso(b)], x = r ? r[k] || 0 : avg; v += t === t0 ? Math.max(x, today) : x; }
    out[k] = Math.round(v);
  }
  return out;
}
if (process.argv[2] && /billing-guard/.test(process.argv[1])) {
  const r = judge(readFileSync(process.argv[2], "utf8"));
  console.log("요금제 포함분 대비: " + r.info.concat(r.warn, r.err).join(" · "));
  r.warn.forEach((m) => console.log("::warning::포함분에 가까움 — " + m)); r.err.forEach((m) => console.log("::error::추가 요금 위험 — " + m));
  if (r.err.length) process.exit(1);
}
