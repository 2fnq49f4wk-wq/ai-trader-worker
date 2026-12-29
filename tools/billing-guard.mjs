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
if (process.argv[2]) {
  const r = judge(readFileSync(process.argv[2], "utf8"));
  console.log("요금제 포함분 대비: " + r.info.concat(r.warn, r.err).join(" · "));
  r.warn.forEach((m) => console.log("::warning::포함분에 가까움 — " + m)); r.err.forEach((m) => console.log("::error::추가 요금 위험 — " + m));
  if (r.err.length) process.exit(1);
}
