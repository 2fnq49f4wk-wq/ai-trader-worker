// [V33.1030] 비용 폭증 막이 계약 — 예상치가 포함분을 넘으면 실패, 90% 면 경고, 실측이 끊겨도 실패
import { readFileSync } from "node:fs";
import { judge, projectCycle } from "./billing-guard.mjs";
let f = 0; const ok = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) f++; };
const inc = { d1Read: 25e9, d1Write: 50e6, cpuMs: 30e6, req: 10e6, r2A: 1e6, r2B: 10e6 };
const T = (cpu, gb, hour) => "BILL plan " + JSON.stringify({ included: inc, proj: { d1Read: 4e8, d1Write: 1e7, cpuMs: cpu, req: 1e5, r2A: 2e5, r2B: 4e5 } }) + "\nBILL r2_total_gb " + gb + "\nBILL d1_size_bytes [2194813000]\n" + "BILL hour {\"rowsReadM\":" + hour + "}\n".repeat(1);
let r = judge(T(25.7e6, 5.4, 31)); ok(!r.err.length && !r.warn.length && r.info.length === 8, "지금 수준 = 정상");
r = judge(T(28e6, 5.4, 31)); ok(!r.err.length && r.warn.length === 1 && /CPU/.test(r.warn[0]), "CPU 93% = 경고만");
r = judge(T(31e6, 5.4, 31)); ok(r.err.length === 1 && /CPU/.test(r.err[0]), "CPU 포함분 초과 예상 = 실패");
r = judge(T(25e6, 10.2, 31)); ok(r.err.length === 1 && /R2 저장/.test(r.err[0]), "R2 저장 10GB 초과 = 실패");
r = judge(T(25e6, 5, 700)); ok(r.err.length === 1 && /6억/.test(r.err[0]), "하루 D1 6억 행 초과 = 실패");
ok(judge("BILL skip \"x\"").err.length >= 1, "실측이 끊기면 실패(조용히 지나가지 않음)");
{ // 요일별 예상: 평일 100 · 주말 10 인 2주 → 월요일 아침에 봐도, 토요일에 봐도 같은 값
  const by = {}, S = Date.UTC(2026, 11, 7), E = S + 28 * 864e5, v = (t) => ([0, 6].includes(new Date(t).getUTCDay()) ? 10 : 100), at = (n) => { const b = {}; let c = 0; for (let i = 0; i < n; i++) { b[new Date(S + i * 864e5).toISOString().slice(0, 10)] = { cpuMs: v(S + i * 864e5) }; c += v(S + i * 864e5); } return projectCycle(b, { cpuMs: c }, new Date(S + (n - 0.5) * 864e5), new Date(E), ["cpuMs"]).cpuMs; };
  ok(at(15) === 2080 && at(13) === 2080 && at(20) === 2080, "예상은 보는 요일에 흔들리지 않는다(" + [at(13), at(15), at(20)] + ")"); }
const W = readFileSync(new URL("../.github/workflows/billing-probe.yml", import.meta.url), "utf8"), P = readFileSync(new URL("./billing-probe.mjs", import.meta.url), "utf8");
ok(/run: node tools\/billing-guard\.mjs bill\.txt/.test(W) && /out\("plan", /.test(P), "하루 4회 청구 감시 작업에 연결");
console.log(f ? "\n비용 막이 계약 위반 " + f + "건" : "✓ 비용 막이 계약 통과"); process.exit(f ? 1 : 0);
