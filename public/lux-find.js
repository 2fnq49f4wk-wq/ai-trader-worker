/* [V33.1053] 공용 종목 찾기 엔진 + 입력칸 아래 추천 목록(사용자 2027-01-01 "개떡같이 검색해도 나오게 · 구글처럼 아래에 비슷한 결과")
   이미 받은 시세와 CDN 목록만 쓴다 — 서버 요청 0.
   찾는 방법(점수): 코드 일치 100 > 이름 일치 90 > 이름 앞 70 > 코드 앞 60 > 단어 앞 50 > 줄임말 42(삼전) > 초성 40(ㅅㅅㅈㅈ) > 소리 36(마이크로소프트·samsung) > 포함 30 > 오타 24↓
   한/영 키를 안 바꾼 입력(tkatjd · ㅜㅍㅇㅁ)은 바꿔서도 찾는다. */
(function () {
  'use strict';
  var W = window, D = document;
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅗㅏ', 'ㅗㅐ', 'ㅗㅣ', 'ㅛ', 'ㅜ', 'ㅜㅓ', 'ㅜㅔ', 'ㅜㅣ', 'ㅠ', 'ㅡ', 'ㅡㅣ', 'ㅣ'],
    JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var SPLIT = { 'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ', 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ' };
  var KEY = { q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ', a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ', z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ' }, UP = { Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ' }, BACK = {};
  Object.keys(KEY).forEach(function (k) { BACK[KEY[k]] = k; }); Object.keys(UP).forEach(function (k) { BACK[UP[k]] = k.toLowerCase(); });
  /* 많이 쓰는 우리말 이름·별명(지수 구성 대형주 위주). 없는 종목은 소리로 찾는다 */
  var KO = 'MSFT:마이크로소프트,마소|GOOGL:알파벳,구글|GOOG:알파벳,구글|AAPL:애플|AMZN:아마존|NVDA:엔비디아,엔비댜|META:메타,페이스북,facebook|TSLA:테슬라|AVGO:브로드컴|WMT:월마트|LLY:일라이릴리,릴리|JPM:제이피모건,JP모건|MU:마이크론|XOM:엑슨모빌|V:비자|JNJ:존슨앤드존슨,존슨앤존슨|COST:코스트코|CSCO:시스코|MA:마스터카드|CAT:캐터필러|CVX:셰브론|NFLX:넷플릭스,넷플|ABBV:애브비|BAC:뱅크오브아메리카|UNH:유나이티드헬스|LRCX:램리서치|PG:프록터앤갬블,피앤지|AMAT:어플라이드머티리얼즈|MS:모건스탠리|HD:홈디포|PM:필립모리스|GE:지이에어로스페이스,제너럴일렉트릭|MRK:머크|TXN:텍사스인스트루먼트|GEV:지이버노바|RTX:레이시온|LIN:린데|KLAC:케이엘에이|WFC:웰스파고|QCOM:퀄컴|AXP:아메리칸익스프레스,아멕스|IBM:아이비엠|C:씨티그룹,시티은행|TMUS:티모바일|ADI:아날로그디바이스|PEP:펩시코,펩시|PANW:팔로알토네트웍스|MCD:맥도날드|VZ:버라이즌|NEE:넥스트에라에너지|DIS:월트디즈니,디즈니|ANET:아리스타네트웍스|BLK:블랙록|AMGN:암젠|T:에이티앤티|TJX:티제이맥스|STX:시게이트|APP:앱러빈|TMO:써모피셔|UNP:유니온퍼시픽|GILD:길리어드|SCHW:찰스슈왑|WDC:웨스턴디지털|CRWD:크라우드스트라이크|ISRG:인튜이티브서지컬|DELL:델|GLW:코닝|ABT:애보트|UBER:우버|DE:디어,존디어|COP:코노코필립스|APH:암페놀|ETN:이튼|CRM:세일즈포스|PFE:화이자|BX:블랙스톤|HON:하니웰|PLD:프로로지스|VRT:버티브|CB:처브|SPGI:에스앤피글로벌|MO:알트리아|LOW:로우스|LMT:록히드마틴|SBUX:스타벅스,스벅|BKNG:부킹홀딩스|SYK:스트라이커|NEM:뉴몬트|BMY:브리스톨마이어스|COF:캐피탈원|DHR:다나허|INTU:인튜이트|VRTX:버텍스|ACN:액센츄어|PH:파커하니핀|NOW:서비스나우|SO:서던컴퍼니|EQIX:에퀴닉스|ADBE:어도비|HWM:하우멧|MDT:메드트로닉|DUK:듀크에너지|SNPS:시놉시스|CDNS:케이던스|MAR:메리어트|CEG:컨스텔레이션에너지|CMI:커민스|MCK:맥케슨|FTNT:포티넷|GD:제너럴다이내믹스|CMCSA:컴캐스트|FDX:페덱스|FCX:프리포트맥모란|MNST:몬스터|BSX:보스턴사이언티픽|UPS:유피에스|ABNB:에어비앤비|MMM:쓰리엠|MDLZ:몬델리즈|NOC:노스롭그루먼|MCO:무디스|EOG:이오지리소시스|DDOG:데이터독|CIEN:시에나|NXPI:엔엑스피|MPWR:모놀리식파워|CVNA:카바나|HLT:힐튼|CL:콜게이트|COHR:코히런트|DASH:도어대시|HOOD:로빈후드|MSI:모토로라|RCL:로열캐리비안|GM:제너럴모터스,지엠|LITE:루멘텀|NKE:나이키|AFL:애플락|OXY:옥시덴탈|O:리얼티인컴|TGT:타겟|F:포드|ADSK:오토데스크|EBAY:이베이|TER:테라다인|MCHP:마이크로칩|COIN:코인베이스|VST:비스트라|DAL:델타항공|TTWO:테이크투|HPE:휴렛팩커드엔터프라이즈|GRMN:가민|CMG:치폴레|ON:온세미컨덕터,온세미|XYZ:블록,스퀘어|YUM:얌브랜즈|KR:크로거|PYPL:페이팔|HSY:허쉬|IBKR:인터랙티브브로커스|CCL:카니발|LVS:라스베이거스샌즈|ZTS:조에티스|AXON:액손|WDAY:워크데이|KMB:킴벌리클라크|UAL:유나이티드항공|EL:에스티로더|BIIB:바이오젠|DOW:다우|KHC:크래프트하인즈|FOXA:폭스|FICO:페어아이작|OTIS:오티스|EXPE:익스피디아|FSLR:퍼스트솔라|DXCM:덱스콤|DG:달러제너럴|ULTA:울타뷰티|ALB:앨버말|DD:듀폰|RL:랄프로렌|EMR:에머슨일렉트릭|HPQ:에이치피,휴렛팩커드|MRNA:모더나|LUV:사우스웨스트항공|SMCI:슈퍼마이크로|GIS:제너럴밀스|DLTR:달러트리|LULU:룰루레몬|DECK:데커스,호카|HAS:해즈브로|BBY:베스트바이|GDDY:고대디|CLX:클로락스|SKYD:스카이댄스,파라마운트|SWKS:스카이웍스|TTD:트레이드데스크|DPZ:도미노피자|WYNN:윈리조트|MGM:엠지엠리조트|NCLH:노르웨지안크루즈|CPB:캠벨수프,Campbell|TAP:몰슨쿠어스,Molson Coors|MOS:모자이크,Mosaic|CAG:콘아그라,Conagra|EPAM:이팸|BLDR:빌더스퍼스트소스,Builders FirstSource|ARE:알렉산드리아,Alexandria|TSM:티에스엠씨,대만반도체,TSMC Taiwan Semiconductor|MRVL:마벨|ASML:에이에스엠엘|ARM:암홀딩스,암|SKHY:하이닉스|NVO:노보노디스크|SAP:에스에이피|BABA:알리바바|TM:도요타,토요타|SONY:소니|PDD:핀둬둬,테무,Temu|JD:징둥,제이디닷컴|MELI:메르카도리브레|SE:씨리미티드,쇼피|SHOP:쇼피파이|SPOT:스포티파이|RBLX:로블록스|SNOW:스노우플레이크|NET:클라우드플레어|MDB:몽고디비|ZS:지스케일러|OKTA:옥타|TEAM:아틀라시안|DKNG:드래프트킹스|SOFI:소파이|RIVN:리비안|MSTR:스트래티지,마이크로스트래티지|SPCX:스페이스엑스,스페이스X,SpaceX|ANT:앤트로픽,엔트로픽,Anthropic|PLTR:팔란티어|INTC:인텔|ORCL:오라클|KO:코카콜라,코크|BA:보잉|GS:골드만삭스|BRK-B:버크셔해서웨이,버크셔|RKLB:로켓랩|SNDK:샌디스크|' +
    '005930.KS:삼전,Samsung|000660.KS:하닉,하이닉스,Hynix|373220.KS:엘지엔솔,엔솔|207940.KS:삼바|005380.KS:현차,Hyundai|323410.KS:카뱅|377300.KS:카페이|247540.KQ:에코비엠|012450.KS:한화에어로|034020.KS:두빌|009540.KS:한조양|042660.KS:한화오션,대우조선|105560.KS:국민은행|055550.KS:신한은행|086790.KS:하나은행|316140.KS:우리은행|017670.KS:에스케이텔레콤,스크|033780.KS:담배인삼공사|003490.KS:대한항공,칼|032830.KS:삼성생명|000270.KS:기아차,Kia|352820.KS:빅히트,BTS|035420.KS:네이버|035720.KS:카카오톡,Kakao|' +
    '7203.T:토요타|6758.T:소니그룹|7974.T:닌텐도|9984.T:소프트뱅크|9983.T:유니클로|600519.SS:마오타이|300750.SZ:닝더스다이,CATL|002594.SZ:비야디,BYD';
  var AL = {}; KO.split('|').forEach(function (x) { var i = x.indexOf(':'); if (i > 0) AL[x.slice(0, i)] = x.slice(i + 1).split(','); });
  var LET = [['에스케이', 'sk'], ['에이치디', 'hd'], ['에이치엘비', 'hlb'], ['에이치엠엠', 'hmm'], ['엔에이치엔', 'nhn'], ['엔에이치', 'nh'], ['케이티앤지', 'kt&g'], ['케이씨씨', 'kcc'], ['케이지', 'kg'], ['케이티', 'kt'], ['케이비', 'kb'], ['씨제이', 'cj'], ['시제이', 'cj'], ['지에스', 'gs'], ['엘에스', 'ls'], ['엘지', 'lg'], ['엘엑스', 'lx'], ['디비', 'db'], ['디엘', 'dl'], ['비지에프', 'bgf'], ['오씨아이', 'oci'], ['에스오일', 's-oil'], ['에스엠', 'sm'], ['제이와이피', 'jyp'], ['와이지', 'yg'], ['엔씨', 'nc'], ['네이버', 'naver'], ['포스코', 'posco'], ['에프앤에프', 'f&f'], ['제이비', 'jb'], ['비엔케이', 'bnk'], ['아이엠', 'im'], ['제이피', 'jp']];

  function norm(t) { return String(t || '').normalize('NFC').toLowerCase().replace(/[\s·.,&'’()\-_/]+/g, ''); }
  function jamo(t) { var o = ''; for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i) - 44032; o += c >= 0 && c < 11172 ? CHO[c / 588 | 0] + JUNG[(c % 588) / 28 | 0] + JONG[c % 28] : SPLIT[t[i]] || t[i]; } return o; }
  function cho(t) { var o = ''; for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i) - 44032; o += c >= 0 && c < 11172 ? CHO[c / 588 | 0] : t[i]; } return o; }
  function hasKo(t) { return /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(t); }
  /* 소리 뼈대 — 한글이든 영어든 자음만 같은 글자로 바꿔 비교(애플라이드 = Applied) */
  var RK = { 'ㄱ': 'k', 'ㄲ': 'k', 'ㅋ': 'k', 'ㄴ': 'n', 'ㄷ': 't', 'ㄸ': 't', 'ㅌ': 't', 'ㄹ': 'r', 'ㅁ': 'm', 'ㅂ': 'p', 'ㅃ': 'p', 'ㅍ': 'p', 'ㅅ': 's', 'ㅆ': 's', 'ㅈ': 's', 'ㅉ': 's', 'ㅊ': 's', 'ㅎ': 'h' };
  function skel(t) {
    var o = '', i;
    if (hasKo(t)) { for (i = 0; i < t.length; i++) { var c = t.charCodeAt(i) - 44032; if (c < 0 || c >= 11172) { if (/[a-z]/.test(t[i])) o += skel(t[i]); continue; } o += RK[CHO[c / 588 | 0]] || ''; var j = JONG[c % 28]; o += j === 'ㅇ' ? 'n' : j ? RK[j[0]] || '' : ''; } }
    else { t = t.replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/(sh|ch|tch|th)/g, 's').replace(/c(?=[eiy])/g, 's').replace(/x/g, 'ks').replace(/ng/g, 'n').replace(/wh/g, 'w').replace(/[^a-z]/g, ''); var M = { b: 'p', c: 'k', d: 't', f: 'p', g: 'k', h: 'h', j: 's', k: 'k', l: 'r', m: 'm', n: 'n', p: 'p', q: 'k', r: 'r', s: 's', t: 't', v: 'p', z: 's' }; for (i = 0; i < t.length; i++) o += M[t[i]] || ''; }
    return o.replace(/(.)\1+/g, '$1');
  }
  /* 글자 하나 빠짐·더함·바뀜·자리 바뀜을 1로 세는 거리. 이름이 더 길면 앞부분만 맞으면 된다 */
  function dist(a, b, lim) {
    var n = a.length, m = Math.min(b.length, n + lim), p2 = null, p = [], i, j; if (n - b.length > lim) return 99;
    for (j = 0; j <= m; j++) p[j] = j;
    for (i = 1; i <= n; i++) { var c = [i], lo = i; for (j = 1; j <= m; j++) { var v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < lo) lo = v; } if (lo > lim) return 99; p2 = p; p = c; }
    return Math.min.apply(null, p);
  }
  function toKo(t) { var o = ''; for (var i = 0; i < t.length; i++) o += UP[t[i]] || KEY[t[i].toLowerCase()] || t[i]; return o; }
  function toEn(t) { var j = jamo(t), o = ''; for (var i = 0; i < j.length; i++) o += BACK[j[i]] || j[i]; return o; }

  /* rows: [{q,mk,y,nm,names:[…],rank}] → 찾기용 줄 */
  function prep(r) {
    var ns = (r.names || [r.nm]).concat(AL[r.y] || []).filter(Boolean), seen = {};
    r.sy = r.y.toLowerCase(); r.cd = r.sy.replace(/\.(ks|kq|t|ss|sz)$/, ''); r.f = []; r.w = [];
    ns.forEach(function (n) {
      var k = norm(n); if (!k || seen[k]) return; seen[k] = 1; r.f.push({ t: k, h: String(n).toLowerCase().split(/[\s·.,&()\-]+/)[0], j: jamo(k), c: hasKo(k) ? cho(k) : '', s: skel(String(n).toLowerCase().replace(/\b(inc|corp|corporation|company|plc|group|holdings?|the|co)\b/g, '')) });
      String(n).toLowerCase().split(/[\s·.,&()\-]+/).slice(1).forEach(function (w) { if (w) r.w.push(w); });
    });
    return r;
  }
  function score(r, raw, t, j, isCho, sk, ko) {
    if (r.sy === raw || r.cd === raw) return 100;
    var sc = 0, i, k, f;
    for (i = 0; i < r.f.length; i++) {
      f = r.f[i]; if (f.t === t) return 90;
      if (f.h === t) { sc = Math.max(sc, 80); continue; }
      if (f.t.indexOf(t) === 0 || (ko && f.j.indexOf(j) === 0)) { sc = Math.max(sc, 70); continue; }
      if (isCho && f.c) { k = f.c.indexOf(t); if (k >= 0) sc = Math.max(sc, k ? (t.length > 1 ? 28 : 0) : f.c === t ? 46 : 40); }
      if (t.length > 1) {
        if (f.t.indexOf(t) > 0) sc = Math.max(sc, 30);
        if (ko && !isCho && sc < 42 && t.length <= 4 && f.t[0] === t[0]) { var p = 0; for (k = 0; k < t.length && p >= 0; k++) { p = f.t.indexOf(t[k], p); if (p >= 0) p++; } if (p > 0) sc = Math.max(sc, 42); }
      }
      if (sk.length >= 3 && sc < 36 && f.s && ko !== (f.c && f.c !== f.t) && (f.s === sk || (sk.length >= 4 && f.s.indexOf(sk) === 0))) sc = Math.max(sc, f.s === sk ? 37 : 36);
    }
    if (sc < 60 && raw.length && r.sy.indexOf(raw) === 0) sc = 60;
    if (sc < 50 && r.w.some(function (w) { return w.indexOf(t) === 0; })) sc = 50;
    return sc;
  }
  function find(rows, term, max) {
    var raw = String(term || '').normalize('NFC').trim(), low = raw.toLowerCase(), t = norm(raw); if (!t) return [];
    var V = [[low, t, 0]], add = function (s, c) { s = norm(s); if (s && !V.some(function (v) { return v[1] === s; })) V.push([s, s, c]); };
    var l = t; LET.forEach(function (x) { l = l.split(x[0]).join(norm(x[1])); }); if (l !== t) add(l, 0);
    if (hasKo(t)) add(toEn(t), 14);
    var best = {}, out = [];
    function run(v) {
      var ko = hasKo(v[1]), j = jamo(v[1]), isCho = /^[ㄱ-ㅎ]+$/.test(v[1]), sk = isCho ? '' : skel(v[1]);
      rows.forEach(function (r) { var s = score(r, v[0], v[1], j, isCho, sk, ko) - v[2]; if (s > 0 && !(best[r.y] >= s)) best[r.y] = s; });
    }
    V.forEach(run);
    /* 영어 자판으로 친 한글(tkatjd → 삼성): 자모 줄로 바꿔 이름의 자모와 앞을 맞춘다 */
    if (/^[a-z]{3,}$/i.test(raw)) { var kj = jamo(toKo(raw)); rows.forEach(function (r) { var s = r.f.some(function (f) { return f.c && f.j.indexOf(kj) === 0; }) ? 56 : 0; if (s && !(best[r.y] >= s)) best[r.y] = s; }); }
    /* 아직 확실한 답이 없을 때만 오타를 봐준다 */
    var sure = 0; for (var y in best) if (best[y] >= 40) sure++;
    if (sure < 3 && t.length > 1 && !/^\d+$/.test(t)) {
      var qj = jamo(t), lim = qj.length < 4 ? 0 : qj.length < 7 ? 1 : qj.length < 12 ? 2 : 3;
      if (lim) rows.forEach(function (r) { if (best[r.y] >= 40) return; var d = 99; r.f.forEach(function (f) { if (f.j[0] === qj[0] || f.j[1] === qj[1]) d = Math.min(d, dist(qj, f.j, lim)); }); if (d <= lim) { var s = d === 1 ? 38 : d === 2 ? 33 : 24; if (!(best[r.y] >= s)) best[r.y] = s; } });
    }
    rows.forEach(function (r) { if (best[r.y]) out.push({ r: r, sc: best[r.y] }); });
    return out.sort(function (a, b) { return b.sc - a.sc || a.r.rank - b.r.rank; }).slice(0, max || 40);
  }

  /* ── 입력칸 아래 추천 목록 ── */
  var box = null, cur = null, items = [], sel = -1;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mark(n, term) { var t = String(term).trim(), i = t ? n.toLowerCase().indexOf(t.toLowerCase()) : -1; return i < 0 ? esc(n) : esc(n.slice(0, i)) + '<mark>' + esc(n.slice(i, i + t.length)) + '</mark>' + esc(n.slice(i + t.length)); }
  function place() {
    if (!cur || !box || box.hidden) return; var r = cur.el.getBoundingClientRect(), vw = D.documentElement.clientWidth, vv = W.visualViewport, vh = vv ? vv.height + vv.offsetTop : W.innerHeight;
    if (!r.width || r.bottom < 0 || r.top > vh) { hide(); return; }
    var w = Math.min(vw - 16, Math.max(r.width, 320)), x = Math.max(8, Math.min(vw - w - 8, r.right - w < 8 ? r.left : r.left + w > vw - 8 ? r.right - w : r.left));
    box.style.width = w + 'px'; box.style.left = x + 'px'; box.style.top = (r.bottom + 6) + 'px'; box.style.maxHeight = Math.max(140, Math.min(460, vh - r.bottom - 14)) + 'px';
  }
  function hide() { if (box) box.hidden = true; if (cur) { cur.el.setAttribute('aria-expanded', 'false'); cur.el.removeAttribute('aria-activedescendant'); } sel = -1; }
  function paint() { [].forEach.call(box.children, function (e, i) { var on = i === sel; e.setAttribute('aria-selected', on); if (on) { cur.el.setAttribute('aria-activedescendant', e.id); e.scrollIntoView({ block: 'nearest' }); } }); }
  function show() {
    if (!cur) return; var v = cur.el.value; items = v.trim() && W.luxFind ? W.luxFind(v, 8) : [];
    if (!box) { box = D.createElement('div'); box.id = 'luxSug'; box.setAttribute('role', 'listbox'); box.hidden = true; D.body.appendChild(box);
      box.addEventListener('pointerdown', function (e) { e.preventDefault(); });   // 누르는 동안 입력칸이 포커스를 잃어 목록이 먼저 닫히지 않게
      box.addEventListener('click', function (e) { var d = e.target.closest('[data-i]'); if (d) pick(+d.getAttribute('data-i')); }); }
    if (!v.trim()) { hide(); return; }
    sel = -1; var FL = { us: '🇺🇸', kr: '🇰🇷', jp: '🇯🇵', cn: '🇨🇳' }, en = W.luxLang && W.luxLang.get() === 'en';
    box.innerHTML = items.length ? items.map(function (f, i) { var r = f.r, p = r.q && r.q.dayPct, up = p >= .005, dn = p <= -.005; var mk = /\.(KS|KQ)$/.test(r.y) ? 'kr' : r.mk;
      return '<div class="ls-i" role="option" id="luxSug' + i + '" data-i="' + i + '" aria-selected="false"><span class="ls-f">' + (FL[mk] || FL.us) + '</span><span class="ls-n"><b>' + mark(en && W.luxLang.t ? W.luxLang.t(r.nm) : r.nm, v) + '</b><small>' + (/=F$/.test(r.y) && ALT[r.y] ? ALT[r.y][en ? 0 : 1] : mark(r.y, v)) + '</small></span>' + (typeof p === 'number' ? '<span class="ls-p ' + (up ? 'pos' : dn ? 'neg' : '') + '">' + (up ? '+' : '') + (up || dn ? p.toFixed(2) : '0.00') + '%</span>' : '') + '</div>'; }).join('')
      : '<div class="ls-e">' + (en ? 'No matching stock' : '비슷한 종목이 없어요') + '</div>';
    box.hidden = false; cur.el.setAttribute('aria-expanded', 'true'); place();
  }
  function pick(i) { var f = items[i], c = cur; if (!f || !c) return; hide(); c.pick(f.r, c.el); }
  /* el 에 추천을 붙인다. pick(줄, 입력칸) = 골랐을 때 · go = 고르지 않고 Enter 를 쳤을 때(없으면 첫 줄을 고른다) */
  /* [V33.1057] 원자재는 코드(GC=F) 대신 한국어·영어 이름으로(사용자 1/1) */
  var ALT = { 'GC=F': ['금', 'Gold'], 'SI=F': ['은', 'Silver'], 'PL=F': ['백금', 'Platinum'], 'HG=F': ['구리', 'Copper'], 'CL=F': ['서부텍사스 원유', 'WTI crude oil'], 'BZ=F': ['브렌트 원유', 'Brent crude oil'], 'NG=F': ['천연가스', 'Natural gas'], 'ALI=F': ['알루미늄', 'Aluminum'], 'ZW=F': ['밀', 'Wheat'], 'ZC=F': ['옥수수', 'Corn'], 'ZS=F': ['대두(콩)', 'Soybeans'], 'KC=F': ['커피', 'Coffee'],
    IAU: ['금 ETF', 'Gold ETF'], BCI: ['원자재 묶음 ETF', 'Commodity mix ETF'], SGOV: ['초단기 미국 국채', 'US T-bills'], TLT: ['미국 장기국채', 'US long Treasury'], IEF: ['미국 중기국채', 'US 7-10Y Treasury'], SHY: ['미국 단기국채', 'US short Treasury'], GOVT: ['미국 종합국채', 'US Treasuries'], BND: ['미국 종합채권', 'US aggregate bonds'], TIP: ['미국 물가연동국채', 'US TIPS'], LQD: ['미국 우량 회사채', 'US IG corporates'], HYG: ['미국 고금리 회사채', 'US high yield'],
    '148070.KS': ['국고채 10년', 'Korea 10Y Treasury'], '114260.KS': ['국고채 3년', 'Korea 3Y Treasury'], '152380.KS': ['국채선물 10년', 'Korea 10Y futures'], '273130.KS': ['한국 종합채권', 'Korea aggregate bonds'], '153130.KS': ['한국 단기채권', 'Korea short-term bonds'] };
  W.luxAltName = function (s) { return ALT[s] || null; };
  function attach(el, pickFn, opt) {
    if (!el || el.__sug) return; el.__sug = 1; opt = opt || {};
    el.setAttribute('role', 'combobox'); el.setAttribute('aria-autocomplete', 'list'); el.setAttribute('aria-controls', 'luxSug'); el.setAttribute('aria-expanded', 'false'); el.setAttribute('autocomplete', 'off'); el.setAttribute('spellcheck', 'false');
    var me = { el: el, pick: pickFn };
    el.addEventListener('focus', function () { cur = me; try { if (W.luxEtc) W.luxEtc.want(true, 'sug', 'all'); } catch (e) {} if (W.luxFindReady) W.luxFindReady(); if (el.value.trim() && !opt.quiet) show(); });
    el.addEventListener('input', function () { cur = me; show(); });
    el.addEventListener('blur', function () { if (cur === me) { hide(); try { if (W.luxEtc) W.luxEtc.want(false, 'sug'); } catch (e) {} } });
    el.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229) return; var open = cur === me && box && !box.hidden;
      if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : sel < 0 ? 0 : -1) + items.length) % items.length; paint(); }
      else if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
      else if (e.key === 'Enter') { if (open && sel >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pick(sel); } else if (open) { if (opt.first && items.length) { e.preventDefault(); e.stopImmediatePropagation(); pick(0); } else hide(); } }
    }, true);
  }
  W.addEventListener('scroll', function (e) { if (box && !box.hidden && e.target !== box) place(); }, { capture: true, passive: true });
  W.addEventListener('resize', place, { passive: true }); if (W.visualViewport) W.visualViewport.addEventListener('resize', place, { passive: true });
  W.addEventListener('lux:etc', function () { if (cur && box && !box.hidden && sel < 0) { if (W.luxFindReady) W.luxFindReady(); show(); } });
  W.luxSearch = { prep: prep, find: find, attach: attach };
})();
