/* [V33.1013] 액면분할을 손실로 착각해 팔지 않는가 — 실제 함수를 떼어 돌린다 */
import fs from 'fs';
const src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
const grab = n => { const i = src.search(new RegExp('(async )?function ' + n + '\\(')); let d = 0; for (let k = src.indexOf('{', src.indexOf(')', i)); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && !--d) return src.slice(i, k + 1); } };
const splitRatio = new Function(grab('_dayNumOf') + '\nconst _num=(v,d)=>{const n=Number(v);return v!=null&&isFinite(n)?n:d};\n' + grab('splitRatio') + '\nreturn splitRatio')();
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  ✗    ') + m); if (!c) bad++; };
const now = Date.parse('2026-12-28T16:00:00Z'), T = Math.floor(now / 864e5), open = now - 10 * 864e5;
const D = (f, n = 40) => ({ days: Array.from({ length: n }, (_, i) => T - n + i), closes: Array.from({ length: n }, (_, i) => f(i, n)) });
const near = (a, b) => Math.abs(a / b - 1) < 0.06;
ok(near(splitRatio('us', 100, open, 25.2, D(() => 100), now), 0.252), '분할 당일(일봉은 옛 값 · 전일종가만 조정) 4:1 을 잡는다');
ok(near(splitRatio('us', 100, open, 25, D(() => 25), now), 0.25), '분할 다음 날(일봉 전체가 조정됨)도 평단으로 잡는다');
ok(near(splitRatio('kr', 100, open, 1000, D(() => 1000), now), 10), '감자(10:1 병합)를 이익으로 착각하지 않는다');
ok(splitRatio('us', 100, open, 100, D(() => 100), now) === 1, '오늘 진짜 −40% 폭락은 막지 않는다(손절 살아 있음)');
ok(splitRatio('us', 100, open, 60, D((i, n) => i === n - 1 ? 60 : 100), now) === 1, '어제 진짜 −40% 폭락도 막지 않는다');
ok(splitRatio('us', 100, open, 70, D((i, n) => 100 - Math.max(0, i - n + 7) * 5), now) === 1, '며칠에 걸친 −30% 하락도 막지 않는다');
ok(splitRatio('us', 50, now - 300 * 864e5, 120, D(() => 120), now) === 1, '일봉 범위보다 오래 들고 크게 오른 종목을 분할로 보지 않는다');
ok(/reason !== "MANUAL-CLOSE" && await splitSuspect\(/.test(grab('executeSell')), 'executeSell 이 팔기 전에 확인한다');
const as = grab('asiaStep'); ok(as.indexOf('액면분할·증자 반영') > 0 && as.indexOf('액면분할·증자 반영') < as.indexOf('재난 손절'), '일·중 계좌는 손절 판단 전에 수량·평단을 맞춘다');
if (bad) { console.error('✗ 분할 방어 실패 ' + bad); process.exit(1); } console.log('✓ 분할 방어 통과');
