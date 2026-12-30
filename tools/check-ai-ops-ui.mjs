import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
let failures = 0;
function check(condition, pass, fail) {
  if (condition) console.log("  ok   " + pass);
  else { failures++; console.error("  FAIL " + fail); }
}

check(/id="nnvHealthbar"[^>]*role="status"[^>]*aria-live="polite"/.test(html),
  "연결 상태가 보조기술에도 실시간 상태로 전달된다",
  "관제실 연결 상태 영역의 status/live 접근성 계약이 없다");
for (const source of ["picks", "mode", "pipe"]) {
  check(new RegExp(`data-source="${source}"`).test(html),
    `${source} 데이터 소스가 독립 상태를 표시한다`,
    `${source} 장애를 다른 데이터 소스와 구분할 수 없다`);
}
check(/function liveFetchJSON\(url, source\)/.test(html) && /if\(!r\.ok\) throw new Error\('HTTP ' \+ r\.status\)/.test(html),
  "HTTP 오류를 성공 데이터로 오인하지 않는다",
  "HTTP 4xx/5xx 응답이 정상 응답처럼 렌더될 수 있다");
check(/AbortController/.test(html) && /15000/.test(html),
  "느린 관측 API는 15초 뒤 종료되어 무한 로딩하지 않는다",
  "관측 API 타임아웃 계약이 없다");
check(/PICKS\.lastError/.test(html) && /liveHealth\('picks', 'error'\)/.test(html),
  "캐시 폴백 중에도 최신 PICKS 요청 실패를 숨기지 않는다",
  "오래된 PICKS 캐시가 최신 정상 응답처럼 보일 수 있다");
check(/repeat\(auto-fit,minmax\(min\(100%,420px\),1fr\)\)/.test(html) && /repeat\(auto-fit,minmax\(90px,1fr\)\)/.test(html),
  "추가 미디어쿼리 없이 관제 요약이 가용 폭에 맞춰 재배치된다",
  "새 관제실의 유동형 모바일 레이아웃이 없다");
check(/class="ops-brief"/.test(html) && ["opsDecision", "opsTopSignal", "opsCommittee", "opsScanAge"].every(id => html.includes(`id="${id}"`)),
  "판정·최상위 신호·위원회·스캔 최신성을 한 눈에 보는 작동 요약이 있다",
  "AI 작동 화면의 핵심 요약 계층이 없다");
check(/function renderOpsBrief\(d\)/.test(html) && /renderOpsBrief\(d\)/.test(html),
  "작동 요약이 실제 응답으로 갱신된다",
  "작동 요약이 정적 장식이거나 렌더 경로에 연결되지 않았다");

// [Claude V33.317] Execute production functions. The hero card (#nlvTpChart 등) no longer
// mirrors the committee's rank-1 pick — it follows SCAN.list/SCAN.idx, the same rotation the
// scan filmstrip drives, per the user's explicit request ("최우선 후보 말고 실시간으로 스캔하는
// 종목 그래프랑 확률 ... 띄우라고"). renderOpsBrief's own top-signal summary is untouched.
const nodes = new Map();
const el = id => { if (!nodes.has(id)) nodes.set(id, { textContent:'', innerHTML:'', style:{},
  /* 가짜 차트('chart:')를 svg 로 본다 */ querySelector(sel){ return sel === 'svg' && /^chart:/.test(this.innerHTML) ? {} : null; } }); return nodes.get(id); };
const pending = new Map();
const ctx = vm.createContext({
  $id:el, ago:()=> '1m', quoteOf:()=> null, esc:String, console,
  fetch:url=>new Promise((resolve,reject)=>pending.set(new URL(url,'https://test.local').searchParams.get('symbol'),{resolve,reject})),
  drawLineChart:(box,cs,sym)=>{ box.innerHTML = 'chart:' + sym; }, TP:{ cache:{}, sym:null, wait:null },
  SCAN:{ idx:0, list:[] },
});
function evaluateBetween(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end,a);
  if (a < 0 || b < 0) throw Error('Production function missing: ' + start);
  vm.runInContext(html.slice(a,b),ctx);
}
evaluateBetween('  function rankedLivePicks(d){','  /* ══ [V33.144]');
evaluateBetween('  function verdictOf(pk){','  /* [V33.7]');
evaluateBetween('  function scanVerdict(pk){','  function renderScanCarousel(d){');
evaluateBetween('  function renderCore(){','  // 종가 선 그래프');
const data = { picks:[{symbol:'LOW',p:.53},{symbol:'HIGH',p:.75},{symbol:'SKIP',p:.99,abstain:true}],
  mode:{alt:{roster:[{state:'on'},{state:'prov'},{state:'off'}]}}, scan:{} };
ctx.renderOpsBrief(data);
ctx.SCAN.list = data.picks; ctx.SCAN.idx = 0;   // 'LOW' — 위원회 랭크1위(HIGH)와 일부러 다르게 둔다
ctx.renderCore();
check(el('opsTopName').textContent === 'HIGH' && el('nlvTpSym').textContent === 'LOW',
  '히어로는 위원회 랭크1위가 아니라 지금 스포트라이트 중인 실시간 스캔 대상을 따라간다',
  '히어로가 여전히 위원회 랭크1위에 고정되어 있다(실시간 스캔 연동 실패)');
check(el('opsCommittee').textContent === '2/3', '서버 on/prov 명부를 가동 인원으로 센다', '정상 위원회가 0명으로 보인다');
check(el('opsTopSignal').textContent === '0.75', '랭크 점수를 확률 퍼센트로 오인시키지 않는다', '랭크를 승률처럼 표시한다');
ctx.SCAN.idx = 2;   // 'SKIP' — abstain(기권)이어도 지금 스캔 중이면 "탈락"이라 보여야지 감추면 안 된다
ctx.renderCore();
check(el('nlvTpSym').textContent === 'SKIP' && el('nlvTpVd').innerHTML.includes('탈락'),
  '기권 종목도 지금 스캔 중이면 숨기지 않고 "탈락"이라 표시한다',
  '실시간 스캔 대상인 기권 종목을 히어로에서 감췄다');
ctx.SCAN.idx = 0;
ctx.TP.cache.CACHED = [{c:1},{c:2}];
ctx.loadTopPickChart('CACHED');
pending.get('LOW').reject(Error('late failure'));
await new Promise(resolve=>setImmediate(resolve));
check(el('nlvTpChart').innerHTML === 'chart:CACHED', '늦은 실패가 캐시에서 전환한 새 차트를 덮지 않는다', '이전 요청 실패가 새 차트를 덮었다');
ctx.loadTopPickChart('OLD');
ctx.loadTopPickChart('NEW');
pending.get('NEW').resolve({ok:true,json:async()=>({candles:[{c:3},{c:4}]})});
await new Promise(resolve=>setImmediate(resolve));
pending.get('OLD').resolve({ok:true,json:async()=>({candles:[]})});
await new Promise(resolve=>setImmediate(resolve));
check(el('nlvTpChart').innerHTML === 'chart:NEW', '늦은 빈 응답이 현재 차트를 지우지 않는다', '늦은 빈 응답이 현재 차트를 지웠다');
ctx.loadTopPickChart('ERROR');
pending.get('ERROR').resolve({ok:false,status:500,json:async()=>({candles:[{c:1},{c:2}]})});
await new Promise(resolve=>setImmediate(resolve));
check(el('nlvTpChart').innerHTML.includes('조회 실패'), '차트 HTTP 오류를 데이터로 그리지 않는다', 'HTTP 오류 응답을 차트로 그렸다');
ctx.TP.cache.KEEP = [{c:1},{c:2}];
ctx.loadTopPickChart('KEEP');
ctx.loadTopPickChart('SLOW');
check(el('nlvTpChart').innerHTML === 'chart:KEEP' && el('nlvTpChart').style.opacity === '.55',
  '새 종목 차트를 받는 동안 이전 차트를 흐리게 남긴다 — 카드 높이가 출렁이지 않는다',
  "새 종목을 받는 동안 차트를 짧은 '불러오는 중' 문구로 바꿨다 — 2.2초마다 카드 높이가 줄었다 늘어 화면이 출렁인다");
pending.get('SLOW').resolve({ok:true,json:async()=>({candles:[{c:5},{c:6}]})});
await new Promise(resolve=>setImmediate(resolve));
check(el('nlvTpChart').innerHTML === 'chart:SLOW' && el('nlvTpChart').style.opacity === '',
  '새 차트가 오면 흐림을 푼다', '새 차트가 왔는데 흐린 채로 남았다');
ctx.SCAN.list = []; ctx.SCAN.idx = 0;
ctx.renderCore();
check(el('nlvTpSym').textContent === '—', '스캔 결과가 비어 있으면 억지로 종목을 지어내지 않는다', '스캔 결과가 없는데도 종목을 표시한다');
const css = fs.readFileSync(new URL('../public/brain-console.css', import.meta.url),'utf8');
/* [V33.328] 캐시무효화 번호를 ★리터럴로 박지 않는다★ — 종전엔 '?v=33.327' 이 적혀 있어
   판을 올릴 때마다 이 게이트가 무관하게 깨졌다. 그렇게 깨지는 검사는 "게이트를 숫자만
   고쳐 통과시키는" 습관을 만들고, 그 습관이 진짜 계약까지 무디게 만든다.
   지켜야 할 것은 특정 숫자가 아니라 ★빌드 판과 캐시무효화가 함께 움직인다★ 는 것이다. */
const BUILDV = (html.match(/<meta name="lux-build" content="V(\d+)\.(\d+)">/) || []);
const VQ = BUILDV.length ? `?v=${BUILDV[1]}.${BUILDV[2]}` : '?v=<판을 못 읽음>';
check(html.includes('/brain-console.css' + VQ) && css.includes('prefers-reduced-motion'),
  `흑백 스타일과 모션 감소가 연결되어 있다(캐시무효화 ${VQ} 가 빌드 판과 같다)`,
  `흑백 콘솔 스타일 배선이 없거나 캐시무효화가 빌드 판(${VQ})과 어긋난다 — 옛 CSS 가 그대로 남는다`);
/* [V33.422] ★탭 개수를 손으로 적지 않는다.★ 퇴역(DNN·FLOW·XALPHA·STACK)과 신설(OMNI)로
   14 라는 숫자가 뜻을 잃었다 — 계약은 "탭이 살아 있고 전체 구조가 그 안에 있다" 이다. */
const _tabs = (html.match(/class="nnv-tab(?: active)?" data-model="([a-z_]+)"/g)||[]);
check(_tabs.length >= 5 && html.includes('data-model="overview"') && html.includes('data-model="omni"'),
  `모델 탭 ${_tabs.length}개가 살아 있다(전체 구조·OMNI 포함)`, '모델 탭이 사라졌다');

// [Codex V33.315] Unified workspaces, topology, and regressions found during integration.
const ui = fs.readFileSync(new URL('../public/workspace-ui.js', import.meta.url),'utf8');
new vm.Script(ui); // External script is not covered by the inline HTML syntax checker.
check(!ui.includes('brain.scrollTop = 0;') && ui.includes('keepY') && ui.includes('keepLocal'),
  '두뇌관측 탭 재렌더가 사용자의 스크롤 위치를 보존한다', '두뇌관측 탭 전환이 화면을 맨 위로 밀 수 있다');
const layoutCss = fs.readFileSync(new URL('../public/workspace-layout.css', import.meta.url),'utf8');
check(html.includes('/neural-observatory.js' + VQ) && html.includes('/neural-observatory.css' + VQ) && layoutCss.includes('prefers-reduced-motion'),
  'DNN/SEQ 관측 디자인은 새 렌더 훅과 모션 감소 가드를 가진다', `새 관측 디자인 훅이 없거나 캐시무효화가 빌드 판(${VQ})과 어긋난다`);
ctx.URL = URL;
evaluateBetween('  function newsSafeUrl(value)', '  function renderNews(data)');
check(ctx.newsSafeUrl('javascript:alert(1)') === null && ctx.newsSafeUrl('data:text/html,test') === null,
  '뉴스 링크가 실행 가능한 프로토콜을 거부한다', '뉴스 링크가 실행 가능한 URL을 허용한다');
check(ctx.newsSafeUrl('https://example.com/news?a=1&b=2') === 'https://example.com/news?a=1&b=2',
  '정상 원문 링크는 보존한다', '정상 뉴스 링크를 막았다');
evaluateBetween('  function _newsSplit(title, link)', '  function _newsHost(u)');
{ const g = 'https://news.google.com/rss/articles/x', J = ctx._newsJunk, S = ctx._newsSplit;   // [V33.1041]
  check(['(WFC) Trading Advice (WFC:CA) - Stock Traders Daily','NVDA Dec 2026 127.000 call (NVDA261230C00127000) Stock Price, News, Quote &amp; History - Yahoo! Finance Canada','AbbVie (ABBV) Up 0.6%: GF Value $232.61 vs $295.04 - GuruFocus','Wex (WEX) Stock Price, Chart &amp; Analysis - www.debelegger.nl'].every(J)
    && !['Nvidia Stock (NVDA) Falls 1.2% as Chip Stocks Slide (Dec 29) - Gotrade','JNJ Advances $5.5B Talc Settlement as Plaintiffs Agree - GuruFocus','Why Analysts Raised Their Tesla Stock Price Targets','Investors call (AAPL) earnings strong'].some(J)
    && S('Futures Rise; Five Stocks Near Buy Points - Investor&#39;s Business Daily', g).s === "Investor's Business Daily" && S('S&amp;P 500 falls - again', 'https://a.com/x').t === 'S&P 500 falls - again',
    '뉴스: 시세 페이지·자동 생성 글만 빼고 실제 언론사를 출처로 보인다', '★뉴스 거르기가 정상 기사를 버리거나 출처를 잘못 뗀다★'); }
check(html.includes('escapeHtml(pub)') && html.includes('rel="noopener noreferrer"'),
  '뉴스 날짜를 이스케이프하고 원문 탭을 분리한다', '뉴스 외부 데이터가 HTML/오프너 경계를 넘는다');
ctx.LUXR = {state:()=>'on'};
evaluateBetween('  function NNV_netSvg(d){','  function NNV_renderOverview(d){');
/* [V33.422] STACK 퇴역 — 구조도에서 '결합 대체' 칸이 빠지고 ★섀도우 OMNI★ 칸이 들어왔다.
   계약은 그대로다: 실제 차원을 적고, 모델을 누르면 그 탭으로 가고, 섀도우는 ★표가 없다★ 고 말한다. */
const topology=ctx.NNV_netSvg({inputDim:75,featVer:9,experts:[{name:'gbdt',valAcc:53},{name:'seq',valAcc:54}],
  omni:{nTrees:48,headsOk:[],heads:[{hz:'30m'},{hz:'60m'},{hz:'1d'},{hz:'5d'},{hz:'20d'}]},combine:{},dual:[]});
check(topology.includes('75차원') && topology.includes("switchNnModel('seq')") && topology.includes("switchNnModel('omni')"),
  '새 구조도는 실제 차원과 모델 이동(SEQ·OMNI)을 표현한다', '구조도가 실제 경로나 모델 연결을 잃었다');
check(/섀도우/.test(topology) && /표가 없다|선이 없다/.test(topology),
  '구조도가 섀도우 모델에 ★투표선이 없다★ 는 사실을 그린다',
  '섀도우 모델이 투표하는 위원처럼 그려진다');
check(!topology.includes('<svg') && topology.includes('brain-map-experts'),
  '고정폭 구조도를 반응형 모델 카드로 교체했다', '구조도가 여전히 고정폭 그림이다');
check(/if\(id === 'news' \|\| id === 'fx'\) id = 'macro'/.test(html),
  '뉴스와 환율의 기존 진입점이 통합 화면을 연다', '옛 진입점이 빈 페이지를 연다');
const fxStart = html.slice(html.indexOf('  function fxStartLive()'),html.indexOf('  function fxStopLive()'));
check(fxStart.includes("getElementById('page-macro')") && !fxStart.includes("getElementById('page-fx')"),
  '환율 폴링은 실제 통합 페이지를 확인한다', '환율 폴링이 삭제된 페이지를 확인한다');
for(const id of ['newsBody','newsStamp','fxBody','macroUsBody','macroKrBody','btnRefreshNews','btnFxRefresh','btnMacroRefresh']) {
  check(html.split('id="'+id+'"').length === 2, id+'는 한 개만 보존된다', id+'가 사라지거나 중복됐다');
}
check(!/--(?:acc|s1|s2|t1|t2|t3):/.test(css.slice(0,css.indexOf('body #page-nnviz'))) && !css.includes(':is(.topbar,.nav,.sidebar'),
  '두뇌 스타일이 왼쪽 메뉴의 토큰/필터를 변경하지 않는다', '두뇌 스타일이 사이드바까지 변경한다');

/* [V33.325] ★판정 로그가 그리드가 되면 글자가 세로로 흐른다★
   실제로 났던 사고: '스크롤 경계 페이드' 규칙에서 .nlv-toplist 를 빼면서 선언 블록만
   지우고 `#page-nnviz .nlv-feed,` 를 쉼표째 남겨, 그 쉼표가 바로 다음 "최우선 후보 카드"
   규칙(display:grid; grid-template-columns:repeat(3,1fr))까지 로그에 붙여 버렸다.
   로그 줄이 3열 그리드 칸(≈141px)에 갇히고 줄 안 본문 칸이 36px 로 짜부라져
   글자가 한 자씩 세로로 쌓였다. 눈으로 보기 전엔 아무 경고도 나지 않는 종류의 사고라,
   "판정 로그는 평범한 세로 스크롤 목록이다"를 계약으로 못박는다.
   @media 안쪽 규칙까지 보도록 중괄호 깊이를 세며 훑는다. */
function cssRules(src) {
  const out = [];
  let sel = '', i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') {
      let depth = 1, j = i + 1;
      while (j < src.length && depth > 0) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') depth--;
        j++;
      }
      const body = src.slice(i + 1, j - 1);
      if (body.includes('{')) out.push(...cssRules(body));      // @media 등 중첩
      else out.push({ sel: sel.trim(), body });
      sel = ''; i = j;
    } else if (ch === '}') { sel = ''; i++; }
    else { sel += ch; i++; }
  }
  return out;
}
const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
  .map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const feedGridRules = cssRules(inlineCss).filter(r =>
  /\.nlv-feed(?![\w-])/.test(r.sel) && /(?:^|[;{\s])display\s*:\s*grid|grid-template-columns/.test(r.body));
check(feedGridRules.length === 0,
  '판정 로그(.nlv-feed)는 그리드로 바뀌지 않는다 — 글자가 세로로 흐르지 않는다',
  '판정 로그가 그리드 규칙을 물려받았다(매달린 선택자 의심) — 로그 글자가 세로로 쌓인다: '
    + feedGridRules.map(r => r.sel.replace(/\s+/g, ' ')).join(' / '));

// [V33.446] 카드 줄 자동 넘김(2.2초)이 ★페이지 전체★ 를 되감으면 아래로 읽던 화면이 붙잡혀 "멈춘다" —
//   레일만 가로로 밀고(scrollIntoView 금지) · 두뇌 페이지가 떠 있고 보일 때만 넘긴다.
{
  const i0 = html.indexOf('  function scanHighlight(){'), i1 = html.indexOf('  function stopScan(){', i0);
  const body = i0 > 0 && i1 > i0 ? html.slice(i0, i1).replace(/\/\/[^\n]*/g, '') : '';
  check(!!body && !/scrollIntoView/.test(body) && /rail\.scrollTo\(|rail\.scrollLeft\s*=/.test(body),
    '스캔 카드 줄은 레일만 가로로 민다 — 페이지를 끌어당기지 않는다',
    'scanHighlight 가 scrollIntoView 를 쓰거나 레일만 미는 코드가 없다 — 2.2초마다 페이지가 되감긴다');
  // [V33.450] 보이는지는 IntersectionObserver 로(getBoundingClientRect 를 2.2초마다 부르면 요소 1만 개 페이지 배치를 억지로 계산 — 운영 126ms)
  const sv = (body.match(/function scanVisible\(el\)\{[\s\S]*?\n  \}/) || [""])[0];
  check(/document\.hidden/.test(sv) && /page-nnviz/.test(sv) && /IntersectionObserver/.test(sv) && !/getBoundingClientRect/.test(sv)
    && /setInterval\(function\(\)\{[\s\S]*?scanVisible\(/.test(body),
    '스캔 자동 넘김은 두뇌 페이지가 떠 있고 보일 때만 돈다',
    '스캔 자동 넘김이 보이지 않을 때도 돈다(차트·지표 요청·다시 그리기 낭비)');
}

if (failures) {
  console.error(`\n✗ AI 작동 관제실 계약 ${failures}건 실패`);
  process.exit(1);
}
console.log("\n✓ AI 작동 관제실 디자인·오류 계약 통과");
