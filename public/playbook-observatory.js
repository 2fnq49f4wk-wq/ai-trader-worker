/* [V33.609·610] 매매법 AI 관측창 — 두뇌 페이지 '00 매매법 AI' 탭. 옛 MISSION CONTROL 과 같은 콘솔 문법(NOW · DECISION STATE · 스캔 순회 · 판정 깔때기).
   보여 주는 것: 이번 사이클 후보(OMNI-Q 상위 20%) 하나하나에서 ★지금 뜬 매매법★ 과 ★고른 매매법(또는 안 산 이유)★ ·
   작동 구조 · 시장별 검증/주력 전환 · 실전 보유·매수·청산 · 매매법 사전.
   데이터: GET /api/playbook (live = 워커가 매 사이클 남기는 후보별 판정). 읽기 전용 — 주문·학습을 건드리지 않는다. */
(function () {
  'use strict';
  var NAMES = {
    TREND_ALIGN: '추세 정렬', TR_BREAKOUT: '20일 돌파', RS_LEADER: '상대강도 상위', VT_TREND: '저변동 추세',
    TR_PULLBACK: '추세 눌림목', MA_PULLBACK: '20일선 지지', SN_RSI2: 'RSI2 반등', HA_REV: '하이킨아시 전환',
    BB_LOW: '볼린저 하단', STOCH_CROSS: '스토캐스틱 교차', STOCH_OS_EXIT: '스토캐스틱 과매도 이탈',
    VOL_BREAKOUT: '거래량 돌파', VOL_REVERT: '거래량 급락 반등', SQUEEZE: '스퀴즈 돌파', XS_ARB: '5일 낙폭 과대',
    DUAL_MOM: '듀얼 모멘텀', HERD_REBOUND: '거래량 2차 파동',
    OS_DEEP: '깊은 과매도 반등', CAPIT_REV: '투매 반등',
    ICHIMOKU: '이치모쿠 구름 돌파', KELTNER: '켈트너 채널 돌파', DONCHIAN: '돈치안 55일 돌파', MACD_X: 'MACD 교차', ENVELOPE: '이격도 반등',
    ELDER_RAY: '엘더 레이', WILLR: '윌리엄스 %R', CCI_REV: 'CCI 반등', PSAR: '파라볼릭 SAR', TRIPLE_SCR: '삼중창',
    IBS_LOW: 'IBS 저가 마감 반등', HI52_NEAR: '52주 고가 근접',
  GAP_FILL: '갭 메우기', PIVOT_BNC: '피봇 지지 반등',
    ORB: '시가 범위 돌파', DIP_REV: '장중 눌림 반등', STOCH5: '5분 스토캐스틱', MOM3: '5분 3봉 상승', VWAP_RE: 'VWAP 회복'
  };
  function nm(id) { return NAMES[id] || id || '—'; }
  var CSS = [
    '#pbObs{--k-bg:#0d1117;--k-panel:#11161e;--k-line:rgba(230,233,238,.10);--k-ink:#e6e9ee;--k-sub:#8b95a5;--k-dim:#5d6676;--k-acc:#39d0ff;--k-good:#3ddc97;--k-bad:#ff5d6c;--k-warn:#f5c451;',
    '--k-mono:"JetBrains Mono","SFMono-Regular",ui-monospace,Menlo,Consolas,monospace;display:flex;flex-direction:column;gap:12px;padding:2px 0 24px;color:var(--k-ink);font-size:13px}',
    'html[data-theme="light"] #pbObs{--k-bg:#f4f6f9;--k-panel:#fff;--k-line:#dde2ea;--k-ink:#141a22;--k-sub:#5a6474;--k-dim:#8a93a1;--k-acc:#0a6fb3;--k-good:#0d8a5c;--k-bad:#c8323f;--k-warn:#9a6a00}',
    '#pbObs .k-panel{background:var(--k-panel);border:1px solid var(--k-line);border-radius:12px;min-width:0}',
    '#pbObs .k-uq .uq-lead{margin:0;padding:10px 14px 4px;color:var(--k-sub);font-size:12.5px;line-height:1.55}#pbObs .uq-t{padding:6px 14px 14px;display:flex;flex-direction:column}',
    '#pbObs .uqr{display:grid;grid-template-columns:minmax(80px,.7fr) minmax(0,2.2fr) minmax(0,1.4fr) minmax(150px,1fr);gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--k-line);font-size:12.5px}',
    '#pbObs .uqr.hd{font-family:var(--k-mono);font-size:10.5px;letter-spacing:1.2px;color:var(--k-sub);padding-top:4px}#pbObs .uqr .e small{display:block;color:var(--k-sub);font-size:11.5px;margin-top:2px}',
    '#pbObs .uqr .g{font-variant-numeric:tabular-nums;color:var(--k-sub);display:flex;flex-direction:column;gap:2px}#pbObs .uqr .g i{font-style:normal;font-size:11.5px}#pbObs .uqr .g i.ok{color:var(--k-good);font-weight:700}#pbObs .uqr .g em{font-style:normal;color:var(--k-dim);font-weight:400}#pbObs .uqr .s{text-align:right;color:var(--k-dim)}#pbObs .uqr.on .s{color:var(--k-good);font-weight:700}#pbObs .uqr.on b{color:var(--k-good)}',
    /* [V33.976] 종합 판단 AI 구조 화면 */
    '#pbObs .k-comp .ko-why em{font-style:normal;color:var(--k-acc);font-family:var(--k-mono);font-size:11px;margin-left:6px}',
    '#pbObs .kcf{display:grid;grid-template-columns:minmax(0,1.25fr) auto minmax(0,1fr) auto minmax(0,1.1fr) auto minmax(0,1fr);gap:8px;align-items:stretch;padding:12px 14px 14px}',
    '#pbObs .kcf-b{min-width:0;border:1px solid var(--k-line);border-radius:12px;padding:10px 12px;background:linear-gradient(160deg,rgba(57,208,255,.07),transparent 70%)}#pbObs .kcf-b.ex{background:linear-gradient(160deg,rgba(61,220,151,.09),transparent 70%)}',
    '#pbObs .kcf-b b{display:block;font-size:14px;margin:2px 0 6px}#pbObs .kcf-b ul{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:4px;color:var(--k-sub);font-size:12px;line-height:1.45}#pbObs .kcf-b li{overflow-wrap:anywhere}',
    '#pbObs .kcf-a{align-self:center;color:var(--k-acc);font-style:normal;font-size:18px;font-weight:700}',
    '@container (max-width:900px){#pbObs .kcf{grid-template-columns:minmax(0,1fr)}#pbObs .kcf-a{transform:rotate(90deg);justify-self:center;line-height:1}}',
    '#pbObs .kcm{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:10px;padding:12px 14px 14px}',
    '#pbObs .kcm-c{min-width:0;border:1px solid var(--k-line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}#pbObs .kcm-c.live{border-color:rgba(61,220,151,.45);box-shadow:inset 0 0 0 1px rgba(61,220,151,.12)}',
    '#pbObs .kcm-h{display:flex;justify-content:space-between;align-items:center;gap:8px}#pbObs .kcm-h b{font-size:14px}#pbObs .kcm-p{font-family:var(--k-mono);font-size:10.5px;letter-spacing:1px;padding:2px 8px;border-radius:999px;border:1px solid var(--k-line);color:var(--k-sub);white-space:nowrap}',
    '#pbObs .kcm-c.live .cm-p{color:var(--k-good);border-color:rgba(61,220,151,.5)}#pbObs .kcm-c.shadow .cm-p{color:var(--k-warn)}',
    '#pbObs .kcm-m{color:var(--k-sub);font-size:11.5px;font-variant-numeric:tabular-nums}#pbObs .kcm-n{color:var(--k-dim);font-size:11px;line-height:1.45}#pbObs .kcm table{width:100%;font-size:11.5px}',
    '#pbObs .k-bt td small,#pbObs .k-pb td small{display:block;color:var(--k-sub);font-size:10.5px}#pbObs .k-bt td.hl{font-weight:700;color:var(--k-good)}#pbObs .bt-n{margin:8px 0 0;color:var(--k-sub);font-size:11.5px;line-height:1.5}',
    /* [V33.979] 고급 디자인 */
    '#pbObs .k-panel{border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 40%),var(--k-panel);box-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 18px 40px -28px rgba(0,10,30,.55)}html[data-theme="light"] #pbObs .k-panel{background:linear-gradient(180deg,#fff,#fbfcfe);box-shadow:0 1px 0 #fff inset,0 18px 40px -30px rgba(20,40,80,.28)}',
    '#pbObs .kx-h{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 18px 12px;border-bottom:1px solid var(--k-line)}#pbObs .kx-h h3{margin:3px 0 0;font-size:17px;font-weight:650;letter-spacing:-.3px}#pbObs .kx-h small{color:var(--k-sub);font-size:11px;font-family:var(--k-mono);max-width:100%}',
    '#pbObs .kx-kick{font-family:var(--k-mono);font-size:10px;letter-spacing:2.4px;color:var(--k-acc);text-transform:uppercase}',
    '#pbObs .kx-hero{padding-top:0}#pbObs .kx-rib{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 -16px 8px;padding:14px 18px;border-bottom:1px solid var(--k-line);background:linear-gradient(90deg,rgba(57,208,255,.08),rgba(61,220,151,.05) 50%,transparent)}',
    '#pbObs .kx-st{display:flex;align-items:center;gap:10px;min-width:0}#pbObs .kx-st b{font-size:13px;letter-spacing:.2px}#pbObs .kx-st span{font-family:var(--k-mono);font-size:11px;color:var(--k-sub)}',
    '#pbObs .kx-dot{width:9px;height:9px;border-radius:50%;background:var(--k-dim);flex:0 0 auto}#pbObs .kx-dot.on{background:var(--k-good);box-shadow:0 0 0 0 rgba(61,220,151,.5);animation:kxPulse 2.4s ease-out infinite}@keyframes kxPulse{70%{box-shadow:0 0 0 9px rgba(61,220,151,0)}100%{box-shadow:0 0 0 0 rgba(61,220,151,0)}}',
    '#pbObs .kx-kpis{display:flex;gap:0;flex-wrap:wrap}#pbObs .kx-kpi{display:flex;flex-direction:column;gap:1px;padding:0 16px;border-left:1px solid var(--k-line);min-width:96px}#pbObs .kx-kpi span{font-size:10.5px;color:var(--k-sub);letter-spacing:.3px}#pbObs .kx-kpi b{font-family:var(--k-mono);font-size:19px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.2}#pbObs .kx-kpi b em,#pbObs .kx-k dd em{font-style:normal;font-size:.55em;color:var(--k-sub);margin-left:3px;font-weight:500}#pbObs .kx-kpi small{font-size:10.5px;color:var(--k-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}',
    '#pbObs .kx-k{position:relative;border-radius:16px;padding:14px 16px 13px;background:linear-gradient(150deg,rgba(255,255,255,.06),rgba(255,255,255,.01));overflow:hidden}html[data-theme="light"] #pbObs .kx-k{background:linear-gradient(150deg,#fff,#f6f8fc)}#pbObs .kx-k:before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:2px;border-radius:2px;background:linear-gradient(var(--k-acc),transparent)}#pbObs .kx-k.on:before{background:linear-gradient(var(--k-good),transparent)}',
    '#pbObs .kx-no{position:absolute;right:14px;top:10px;font-family:var(--k-mono);font-size:22px;font-weight:700;color:var(--k-line);letter-spacing:-1px}#pbObs .kx-k dd{font-size:30px;letter-spacing:-.5px}',
    '#pbObs .kcf{grid-template-columns:minmax(0,1.25fr) 22px minmax(0,1fr) 22px minmax(0,1.1fr) 22px minmax(0,1fr);gap:6px;padding:16px 18px 18px}#pbObs .kcf-b{border-radius:16px;padding:14px 14px 12px;position:relative}#pbObs .kcf-t{display:flex;align-items:center;gap:8px}',
    '#pbObs .kcf-n{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:8px;font-family:var(--k-mono);font-size:11px;font-weight:700;color:var(--k-acc);border:1px solid rgba(57,208,255,.35);background:rgba(57,208,255,.08)}#pbObs .kcf-b.ex .kcf-n{color:var(--k-good);border-color:rgba(61,220,151,.4);background:rgba(61,220,151,.08)}#pbObs .kcf-b b{font-size:15px;margin:8px 0 8px}',
    '#pbObs .kcf-a{position:relative;align-self:center;height:2px;width:100%;background:linear-gradient(90deg,var(--k-line),var(--k-acc))}#pbObs .kcf-a:after{content:"";position:absolute;right:-1px;top:-3px;border:4px solid transparent;border-left:6px solid var(--k-acc);border-right:0}',
    '@container (max-width:900px){#pbObs .kcf{grid-template-columns:minmax(0,1fr)}#pbObs .kcf-a{transform:none;width:2px;height:18px;justify-self:center;background:linear-gradient(var(--k-line),var(--k-acc))}#pbObs .kcf-a:after{right:-3px;top:auto;bottom:-2px;border:4px solid transparent;border-top:6px solid var(--k-acc);border-bottom:0}}',
    '#pbObs .kcm{grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr));gap:12px;padding:16px 18px 18px}#pbObs .kcm-c{border-radius:16px;padding:14px 14px 12px;gap:8px;background:linear-gradient(160deg,rgba(255,255,255,.04),transparent 60%)}#pbObs .kcm-c.live{border-color:rgba(61,220,151,.4)}#pbObs .kcm-c.shadow{border-style:dashed}',
    '#pbObs .kcm-p{display:inline-flex;align-items:center;gap:6px}#pbObs .kcm-p i{width:6px;height:6px;border-radius:50%;background:var(--k-dim)}#pbObs .kcm-c.live .kcm-p{color:var(--k-good);border-color:rgba(61,220,151,.45)}#pbObs .kcm-c.live .kcm-p i{background:var(--k-good);animation:kxPulse 2.4s ease-out infinite}#pbObs .kcm-c.shadow .kcm-p{color:var(--k-warn)}#pbObs .kcm-c.shadow .kcm-p i{background:var(--k-warn)}',
    '#pbObs .kcm-th,#pbObs .kcm-l li{display:grid;grid-template-columns:16px minmax(0,1.1fr) minmax(40px,1fr) 38px 52px 40px;gap:6px;align-items:center}#pbObs .kcm-th{font-size:10px;color:var(--k-dim);letter-spacing:.4px;padding:4px 0 2px;border-bottom:1px solid var(--k-line)}',
    '#pbObs .kcm-l{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}#pbObs .kcm-l li{font-size:11.5px;padding:5px 0;border-bottom:1px dashed var(--k-line);font-variant-numeric:tabular-nums}#pbObs .kcm-l li:last-child{border-bottom:0}#pbObs .kcm-i{font-family:var(--k-mono);font-size:10px;color:var(--k-dim)}#pbObs .kcm-s{font-family:var(--k-mono);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#pbObs .kcm-w{color:var(--k-sub)}',
    '#pbObs .kcm-bar{height:5px;border-radius:5px;background:var(--k-line);overflow:hidden}#pbObs .kcm-bar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,var(--k-acc),var(--k-good))}#pbObs .kcm-l .num,#pbObs .kcm-th .num{text-align:right}',
    '#pbObs .kbt{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px;padding:16px 18px 10px}#pbObs .kbt-c{border:1px solid var(--k-line);border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:7px}',
    '#pbObs .kbt-h{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:2px}#pbObs .kbt-h b{font-size:14px}#pbObs .kbt-h span{font-size:10.5px;color:var(--k-dim);font-family:var(--k-mono)}',
    '#pbObs .kbt-r{display:grid;grid-template-columns:86px minmax(0,1fr) 52px;grid-template-areas:"l t v" ". s s";gap:1px 8px;align-items:center;font-size:11.5px}#pbObs .kbt-l{grid-area:l;color:var(--k-sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#pbObs .kbt-t{grid-area:t;height:7px;border-radius:7px;background:var(--k-line);overflow:hidden}#pbObs .kbt-r b{grid-area:v;text-align:right;font-variant-numeric:tabular-nums}#pbObs .kbt-r small{grid-area:s;font-size:10px;color:var(--k-dim)}',
    '#pbObs .kbt-t i{display:block;height:100%;border-radius:7px;background:var(--k-dim)}#pbObs .kbt-r.k1 .kbt-t i,#pbObs .kbt-r.k2 .kbt-t i{background:rgba(57,208,255,.55)}#pbObs .kbt-r.k3 .kbt-t i{background:repeating-linear-gradient(90deg,var(--k-dim) 0 4px,transparent 4px 7px)}#pbObs .kbt-r.hl .kbt-t i{background:linear-gradient(90deg,var(--k-acc),var(--k-good))}#pbObs .kbt-r.hl b,#pbObs .kbt-r.hl .kbt-l{color:var(--k-good);font-weight:700}',
    '@container (max-width:640px){#pbObs .kx-rib{margin:0 -12px 8px;padding:12px 14px}#pbObs .kx-kpis{width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px 0}#pbObs .kx-kpi{padding:0 10px;min-width:0}#pbObs .kx-h{padding:14px 14px 10px}#pbObs .kcf,#pbObs .kcm,#pbObs .kbt{padding:12px 12px 14px}#pbObs .kx-k dd{font-size:24px}#pbObs .kx-no{display:none}#pbObs .kx-hero .kx-rib{grid-row:1}#pbObs .kx-hero .ko-c{grid-row:2}}',
    '@media (max-width:700px){#pbObs .kx-no{display:none}#pbObs .kx-hero .kx-rib{grid-row:1}#pbObs .kx-hero .ko-c{grid-row:2}}',
    '#pbObs .kbt-u{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px;padding-top:8px;border-top:1px solid var(--k-line,rgba(128,128,128,.22));font-size:11.5px;color:var(--k-sub)}#pbObs .kbt-u b{font-weight:600}#pbObs .kbt-u em{font-style:normal}#pbObs .kbt-u em.kbt-lo{color:var(--k-warn)}',
    '#pbObs .k-bt,#pbObs .k-uq,#pbObs .k-pb{content-visibility:auto;contain-intrinsic-size:auto 560px}',   /* [V33.991] 화면 밖 표는 다가올 때 그린다 */
    '#pbObs .k-pb tr.sig td:first-child{color:var(--k-acc);font-weight:600}#pbObs .k-pb .k-h{flex-wrap:wrap;gap:8px}',
    '@media (max-width:760px){#pbObs{padding-bottom:calc(96px + env(safe-area-inset-bottom,0px))}}',
    '@container (max-width:640px){#pbObs .uqr{grid-template-columns:1fr auto;row-gap:3px}#pbObs .uqr .e,#pbObs .uqr .g{grid-column:1/-1}#pbObs .uqr .s{grid-row:1;grid-column:2}#pbObs .uqr.hd{display:none}}',
    '#pbObs .k-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid var(--k-line)}',
    '#pbObs .k-h b{font-family:var(--k-mono);font-size:12px;letter-spacing:1.6px;font-weight:700}',
    '#pbObs .k-h b:before{content:"";display:inline-block;width:14px;height:1px;background:currentColor;margin-right:8px;vertical-align:middle}',
    '#pbObs .k-h small{color:var(--k-sub);font-size:11px;margin-left:auto;font-family:var(--k-mono)}',
    '#pbObs .k-lab{font-family:var(--k-mono);font-size:10.5px;letter-spacing:1.8px;color:var(--k-sub);text-transform:uppercase}',
    '#pbObs .k-tag{font-family:var(--k-mono);font-size:10.5px;padding:2px 8px;border-radius:999px;border:1px solid var(--k-line);color:var(--k-sub);white-space:nowrap}',
    '#pbObs .k-tag.good{color:var(--k-good);border-color:currentColor}#pbObs .k-tag.warn{color:var(--k-warn);border-color:currentColor}#pbObs .k-tag.bad{color:var(--k-bad);border-color:currentColor}#pbObs .k-tag.acc{color:var(--k-acc);border-color:currentColor}',
    '#pbObs .k-orbit{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,1.5fr) minmax(0,1fr);align-items:center;gap:6px 10px;padding:16px 16px 12px;position:relative;overflow:hidden;background:radial-gradient(120% 90% at 50% 40%,rgba(57,208,255,.07),transparent 60%),var(--k-panel)}',
    '#pbObs .ko-side{display:flex;flex-direction:column;gap:10px;min-width:0}#pbObs .ko-k{border:1px solid var(--k-line);border-radius:14px;padding:12px 14px;background:rgba(255,255,255,.02);backdrop-filter:blur(6px)}#pbObs .ko-k.on{border-color:rgba(61,220,151,.45);box-shadow:0 0 0 1px rgba(61,220,151,.15) inset}',
    '#pbObs .ko-k dd{margin:6px 0 2px;font-family:var(--k-mono);font-size:26px;font-weight:600}#pbObs .ko-k small{color:var(--k-sub);font-size:11.5px}',
    '#pbObs .ko-c{position:relative;height:340px;min-width:0}#pbObs .ko-slot{position:absolute;inset:0;contain:strict}',
    '#pbObs .ko-omni{position:absolute;inset:0;display:grid;place-items:center;opacity:0;transition:opacity .6s}#pbObs .ko-omni.ready{opacity:1}',
    '#pbObs .ko-spin{position:relative;display:grid;place-items:center;max-width:100%;max-height:100%;cursor:crosshair;animation:koSpin 140s linear infinite;will-change:transform;border-radius:50%}#pbObs .ko-omni.sel .ko-spin{animation-play-state:paused}#pbObs .ko-mark{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:2px solid #ffcfb6;box-shadow:0 0 0 4px rgba(255,207,182,.25),0 0 14px #ffcfb6;pointer-events:none}',
    /* [V33.886] 사용자 11/29 "가운데 홀로그램 조금 더 구체·지구본 느낌·3D 아주 살짝" — 돌지 않는 겹(빛은 고정 · 구체만 돈다): 왼쪽 위 빛 + 오른쪽 아래 그늘 + 가장자리 대기 빛 */
    '#pbObs .ko-shade{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border-radius:50%;pointer-events:none;background:radial-gradient(circle at 34% 28%,rgba(170,215,255,.24),rgba(90,150,255,.08) 38%,transparent 64%),radial-gradient(circle at 50% 50%,transparent 58%,rgba(2,8,24,.32) 86%,rgba(2,8,24,.5) 100%);box-shadow:inset 0 0 22px 2px rgba(110,180,255,.22),inset -18px -22px 40px rgba(0,6,20,.35),0 0 38px -6px rgba(70,140,255,.35)}',
    '#pbObs .ko-cv{display:block;max-width:100%;max-height:100%;border-radius:50%}#pbObs .ko-ring{display:none!important}',
    '#pbObs .ko-ring{position:absolute;left:50%;top:50%;border:1px solid rgba(150,200,255,.2);border-radius:50%;pointer-events:none}#pbObs .ko-ring.r1{width:min(100%,440px);aspect-ratio:3.1;transform:translate(-50%,-50%) rotate(-20deg)}#pbObs .ko-ring.r2{width:min(112%,500px);aspect-ratio:3.1;transform:translate(-50%,-50%) rotate(14deg)}',
    '#pbObs .ko-ring i{position:absolute;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(180,210,255,.35)}#pbObs .ko-ring i.on.f{background:#f5c451;box-shadow:0 0 8px #f5c451}#pbObs .ko-ring i.on.c{background:#3ddc97;box-shadow:0 0 8px #3ddc97}',
    '#pbObs{container-type:inline-size}@container (max-width:640px){#pbObs .k-orbit{grid-template-columns:1fr 1fr}#pbObs .ko-c{grid-column:1/-1;grid-row:1;height:250px}#pbObs .ko-k{padding:10px 12px}#pbObs .ko-k dd{font-size:22px}}',
    '#pbObs .k-orbit.off .ko-spin{animation-play-state:paused}@keyframes koSpin{to{transform:rotate(1turn)}}@media (prefers-reduced-motion:reduce){#pbObs .ko-spin{animation:none}}',
    '#pbObs .ko-core{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);text-align:center;width:min(92%,340px);pointer-events:none}#pbObs .ko-core strong{display:block;font-size:16px;margin-top:4px;letter-spacing:-.2px;text-shadow:0 2px 12px rgba(0,0,0,.6)}',
    '#pbObs .ko-dslot{grid-column:1/-1;min-width:0}#pbObs .ko-dos{margin-top:10px;border:1px solid var(--k-line);border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.015));box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}',
    '#pbObs .kd-top{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;justify-content:space-between}#pbObs .kd-sum{font-family:var(--k-mono);font-size:11px;color:var(--k-sub)}',
    '#pbObs .kd-grp{display:flex;flex-wrap:wrap;gap:6px}#pbObs .kd-grp button{font:inherit;font-size:12px;color:var(--k-sub);background:rgba(255,255,255,.04);border:1px solid var(--k-line);border-radius:999px;padding:5px 11px;cursor:pointer}#pbObs .kd-grp button b{font-family:var(--k-mono);font-weight:600;margin-left:4px;color:var(--k-ink)}#pbObs .kd-grp button[aria-pressed=true]{color:var(--k-ink);border-color:rgba(255,207,182,.55);background:rgba(255,207,182,.12)}',
    '#pbObs .kd-sel{font:inherit;font-size:12.5px;color:var(--k-ink);background:rgba(255,255,255,.05);border:1px solid var(--k-line);border-radius:10px;padding:7px 10px;max-width:100%}#pbObs .kd-sel option{background:#10131a;color:#eef}',
    '#pbObs .kd-card{border:1px solid rgba(255,207,182,.3);border-radius:14px;padding:12px 14px;background:rgba(255,207,182,.05)}#pbObs .kd-name{display:flex;align-items:center;gap:8px}#pbObs .kd-name i{width:9px;height:9px;border-radius:50%;background:#ffcfb6;box-shadow:0 0 8px #ffcfb6}#pbObs .kd-name b{font-family:var(--k-mono);font-size:15px;flex:1;min-width:0;overflow-wrap:anywhere}#pbObs .kd-name button{font:inherit;font-size:16px;line-height:1;color:var(--k-sub);background:none;border:0;cursor:pointer;padding:2px 6px}',
    '#pbObs .kd-kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0 0}#pbObs .kd-kv div{min-width:0}#pbObs .kd-kv dt{font-family:var(--k-mono);font-size:10px;letter-spacing:1.2px;color:var(--k-sub)}#pbObs .kd-kv dd{margin:3px 0 0;font-family:var(--k-mono);font-size:14px;overflow-wrap:anywhere}#pbObs .kd-desc,#pbObs .kd-role{margin:10px 0 0;font-size:12.5px;line-height:1.6;color:var(--k-sub)}#pbObs .kd-role{color:var(--k-ink)}#pbObs .kd-empty{font-size:12.5px;color:var(--k-sub);line-height:1.6}',
    '@container (max-width:560px){#pbObs .kd-kv{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '#pbObs .ko-why{grid-column:1/-1;margin:4px 0 0;color:var(--k-sub);font-size:12.5px;line-height:1.55;text-align:center}',
    '@media (max-width:700px){#pbObs .k-orbit{grid-template-columns:1fr 1fr}#pbObs .ko-c{grid-column:1/-1;grid-row:1;height:240px}#pbObs .ko-side{flex-direction:column}}',
    '#pbObs .k-brief{display:grid;grid-template-columns:minmax(0,1.6fr) repeat(4,minmax(0,1fr))}',
    '#pbObs .k-brief>div{padding:14px;border-left:1px solid var(--k-line);min-width:0}#pbObs .k-brief>div:first-child{border-left:0}',
    '#pbObs .k-brief strong{display:block;font-size:20px;margin:6px 0 4px;letter-spacing:-.3px}',
    '#pbObs .k-brief p{margin:0;color:var(--k-sub);font-size:12px;line-height:1.5}',
    '#pbObs .k-brief dd{margin:6px 0 2px;font-family:var(--k-mono);font-size:24px;font-weight:600}#pbObs .k-brief small{color:var(--k-sub);font-size:11px}',
    '#pbObs .k-mkt{display:flex;gap:6px;margin-left:auto}#pbObs .k-mkt button{font-family:var(--k-mono);font-size:11px;padding:4px 10px;border-radius:7px;border:1px solid var(--k-line);background:transparent;color:var(--k-sub);cursor:pointer}',
    '#pbObs .k-mkt button[aria-pressed="true"]{background:var(--k-ink);color:var(--k-bg);border-color:var(--k-ink)}',
    '#pbObs .k-strip{display:flex;gap:8px;overflow-x:auto;padding:10px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch}',
    '#pbObs .k-card{flex:0 0 200px;scroll-snap-align:start;border:1px solid var(--k-line);border-radius:10px;padding:10px;cursor:pointer;background:transparent;color:inherit;text-align:left;font:inherit}',
    '#pbObs .k-card.sel{border-color:var(--k-acc);box-shadow:0 0 0 1px var(--k-acc) inset}',
    '#pbObs .k-card .t{display:flex;justify-content:space-between;align-items:center;gap:6px}#pbObs .k-card .t b{font-family:var(--k-mono);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#pbObs .k-card .n{color:var(--k-sub);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}',
    '#pbObs .k-card svg{display:block;width:100%;height:34px;margin:6px 0}',
    '#pbObs .k-card .r{font-family:var(--k-mono);font-size:11px;display:flex;justify-content:space-between;color:var(--k-sub)}',
    '#pbObs .k-card .p{margin-top:6px;font-size:12px;font-weight:600;min-height:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#pbObs .k-card .f{display:flex;gap:4px;flex-wrap:wrap;margin-top:5px;min-height:18px}',
    '#pbObs .k-chip{font-size:10.5px;padding:1px 6px;border-radius:5px;border:1px solid var(--k-line);color:var(--k-sub);white-space:nowrap}#pbObs .k-chip.on{color:var(--k-acc);border-color:var(--k-acc)}',
    '#pbObs .k-detail{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);border-top:1px solid var(--k-line)}',
    '#pbObs .k-detail>div{padding:14px;min-width:0}#pbObs .k-detail>div+div{border-left:1px solid var(--k-line)}',
    '#pbObs .k-big{display:flex;align-items:baseline;justify-content:space-between;gap:8px}#pbObs .k-big b{font-family:var(--k-mono);font-size:22px}#pbObs .k-big span{font-family:var(--k-mono);font-size:26px;color:var(--k-acc)}',
    '#pbObs .k-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--k-line);font-size:12px}#pbObs .k-row span:first-child{color:var(--k-sub)}#pbObs .k-row span:last-child{font-family:var(--k-mono);text-align:right}',
    '#pbObs .k-steps{display:flex;flex-direction:column;gap:0;margin-top:8px}#pbObs .k-step{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px;padding:6px 0;font-size:12px}',
    '#pbObs .k-step i{width:20px;height:20px;border-radius:50%;border:1px solid var(--k-line);display:grid;place-items:center;font-style:normal;font-family:var(--k-mono);font-size:10px;color:var(--k-sub)}',
    '#pbObs .k-step.ok i{border-color:var(--k-good);color:var(--k-good)}#pbObs .k-step.no i{border-color:var(--k-bad);color:var(--k-bad)}#pbObs .k-step small{display:block;color:var(--k-sub);font-size:11px}',
    '#pbObs .k-funnel{padding:12px 14px;display:flex;flex-direction:column;gap:8px}',
    '#pbObs .k-fs{display:grid;grid-template-columns:170px minmax(0,1fr) 60px;gap:10px;align-items:center;font-size:12px}#pbObs .k-fs i{display:block;height:8px;border-radius:4px;background:var(--k-acc);opacity:.8}#pbObs .k-fs span:last-child{font-family:var(--k-mono);text-align:right}',
    '#pbObs .k-flow{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:0}',
    '#pbObs .k-flow>div{padding:12px;border-left:1px solid var(--k-line);min-width:0}#pbObs .k-flow>div:first-child{border-left:0}',
    '#pbObs .k-flow b{display:block;font-size:12.5px;margin:4px 0}#pbObs .k-flow p{margin:0;font-size:11.5px;color:var(--k-sub);line-height:1.5}#pbObs .k-flow em{display:block;margin-top:6px;font-style:normal;font-family:var(--k-mono);font-size:11px;color:var(--k-ink)}',
    '#pbObs .k-loop{padding:9px 14px;border-top:1px dashed var(--k-line);font-size:11.5px;color:var(--k-sub)}',
    '#pbObs .k-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
    '#pbObs .k-kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-bottom:1px solid var(--k-line)}#pbObs .k-kv div{padding:10px 12px;border-left:1px solid var(--k-line)}#pbObs .k-kv div:first-child{border-left:0}',
    '#pbObs .k-kv dd{margin:4px 0 0;font-family:var(--k-mono);font-size:17px;font-weight:600}',
    '#pbObs .k-body{padding:10px 14px}',
    '#pbObs table{width:100%;border-collapse:collapse;font-size:11.5px}#pbObs th,#pbObs td{text-align:left;padding:5px 6px;border-bottom:1px solid var(--k-line);white-space:nowrap}',
    '#pbObs th{color:var(--k-sub);font-weight:500;font-family:var(--k-mono);font-size:10.5px;letter-spacing:.6px}#pbObs td.num,#pbObs th.num{text-align:right;font-family:var(--k-mono)}#pbObs tr.sel td{color:var(--k-acc);font-weight:700}',
    '#pbObs .k-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}',
    '#pbObs .k-dict{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;padding:10px 14px}#pbObs .k-dict div{border:1px solid var(--k-line);border-radius:8px;padding:7px 9px;font-size:11.5px}#pbObs .k-dict b{display:block;font-size:12px}#pbObs .k-dict small{color:var(--k-sub);line-height:1.45;display:block}',
    '#pbObs .k-empty{color:var(--k-sub);font-size:12px;padding:12px 14px}',
    '#pbObs .pos{color:var(--k-good)}#pbObs .neg{color:var(--k-bad)}',
    /* [V33.620] AI 스캔 · 매매법 판정(옛 위원회 스캔 순회를 합침) */
    '#pbObs .k-scan{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) minmax(0,1.1fr);border-top:1px solid var(--k-line)}',
    '#pbObs .k-scan>div{padding:14px;min-width:0}#pbObs .k-scan>div+div{border-left:1px solid var(--k-line)}',
    '#pbObs .k-chart{display:block;width:100%;height:150px;margin:8px 0 10px}',
    '#pbObs .k-ind{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}#pbObs .k-ind div{border:1px solid var(--k-line);border-radius:8px;padding:6px 8px;min-width:0}',
    '#pbObs .k-ind span{display:block;font-size:10.5px;color:var(--k-sub);white-space:nowrap}#pbObs .k-ind b{font-family:var(--k-mono);font-size:14px}',
    '#pbObs .k-prog{height:2px;background:var(--k-line);position:relative;overflow:hidden}#pbObs .k-prog i{position:absolute;inset:0;background:var(--k-acc);transform-origin:0 50%;animation:kprog 4.5s linear}',
    '@keyframes kprog{from{transform:scaleX(0)}to{transform:scaleX(1)}}#pbObs .k-prog.off i{display:none}',
    '#pbObs .k-altw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin-top:6px}#pbObs .k-alt td:first-child{white-space:normal;min-width:110px}',
    '#pbObs .k-alt td.on{color:var(--k-acc);font-weight:700}#pbObs .k-alt tr.off td{color:var(--k-dim);text-decoration:line-through}',
    '#pbObs .k-live{display:inline-flex;align-items:center;gap:6px}#pbObs .k-live:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--k-good);box-shadow:0 0 6px rgba(61,220,151,.7);animation:kpulse 1.6s infinite}',
    '@keyframes kpulse{0%,100%{opacity:1}50%{opacity:.45}}',
    '@media (max-width:1100px){#pbObs .k-scan{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#pbObs .k-scan>div:last-child{grid-column:1/-1;border-left:0;border-top:1px solid var(--k-line)}}',
    '@container (max-width:860px){#pbObs .k-scan{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#pbObs .k-scan>div:last-child{grid-column:1/-1;border-left:0;border-top:1px solid var(--k-line)}}',
    '@container (max-width:560px){#pbObs .k-scan{grid-template-columns:minmax(0,1fr)}#pbObs .k-scan>div+div{border-left:0;border-top:1px solid var(--k-line)}#pbObs .k-ind{grid-template-columns:repeat(2,minmax(0,1fr))}#pbObs .k-detail,#pbObs .k-grid2{grid-template-columns:minmax(0,1fr)}#pbObs .k-detail>div+div{border-left:0;border-top:1px solid var(--k-line)}}',
    '#pbObs>*{flex-shrink:0}',
    '@media (max-width:700px){#pbObs .k-scan{grid-template-columns:minmax(0,1fr)}#pbObs .k-scan>div+div{border-left:0;border-top:1px solid var(--k-line)}#pbObs .k-ind{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '@media (max-width:900px){#pbObs .k-brief{grid-template-columns:repeat(2,minmax(0,1fr))}#pbObs .k-brief>div:first-child{grid-column:1/-1}#pbObs .k-brief>div:nth-child(2){border-left:0}',
    '#pbObs .k-brief>div{border-top:1px solid var(--k-line)}#pbObs .k-brief>div:first-child{border-top:0}#pbObs .k-flow{grid-template-columns:repeat(2,minmax(0,1fr))}#pbObs .k-flow>div:nth-child(odd){border-left:0}#pbObs .k-flow>div{border-top:1px solid var(--k-line)}',
    '#pbObs .k-detail,#pbObs .k-grid2{grid-template-columns:minmax(0,1fr)}#pbObs .k-detail>div+div{border-left:0;border-top:1px solid var(--k-line)}#pbObs .k-kv{grid-template-columns:repeat(2,minmax(0,1fr))}#pbObs .k-fs{grid-template-columns:110px minmax(0,1fr) 44px}}'
  ].join('\n');

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(v, d) { return v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + Number(v).toFixed(d == null ? 2 : d) + '%'; }
  function cls(v) { return v == null || !isFinite(v) ? '' : v > 0 ? 'pos' : v < 0 ? 'neg' : ''; }
  function ago(ts) {
    if (!ts) return '—';
    var m = Math.round((Date.now() - ts) / 60000);
    return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전';
  }
  function spark(a) {
    if (!Array.isArray(a) || a.length < 2) return '<svg viewBox="0 0 100 34"></svg>';
    var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a), r = hi - lo || 1;
    var pts = a.map(function (v, i) { return (i / (a.length - 1) * 100).toFixed(1) + ',' + (32 - (v - lo) / r * 30).toFixed(1); }).join(' ');
    var up = a[a.length - 1] >= a[0];
    return '<svg viewBox="0 0 100 34" preserveAspectRatio="none"><polyline fill="none" stroke="' + (up ? 'var(--k-good)' : 'var(--k-bad)') + '" stroke-width="1.4" vector-effect="non-scaling-stroke" points="' + pts + '"/></svg>';
  }
  function chart(a) {   // [V33.620] 60일 종가 + 20일선
    if (!Array.isArray(a) || a.length < 5) return '<svg class="k-chart" viewBox="0 0 300 150"></svg>';
    var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a), r = hi - lo || 1, n = a.length;
    var X = function (i) { return (i / (n - 1) * 296 + 2).toFixed(1); }, Y = function (v) { return (140 - (v - lo) / r * 128).toFixed(1); };
    var pts = a.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' ');
    var ma = [], s = 0;
    for (var i = 0; i < n; i++) { s += a[i]; if (i >= 20) s -= a[i - 20]; if (i >= 19) ma.push(X(i) + ',' + Y(s / 20)); }
    var up = a[n - 1] >= a[0], col = up ? 'var(--k-good)' : 'var(--k-bad)';
    return '<svg class="k-chart" viewBox="0 0 300 150" preserveAspectRatio="none">' +
      '<polygon fill="' + col + '" opacity=".08" points="2,142 ' + pts + ' 298,142"/>' +
      (ma.length > 1 ? '<polyline fill="none" stroke="var(--k-sub)" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke" points="' + ma.join(' ') + '"/>' : '') +
      '<polyline fill="none" stroke="' + col + '" stroke-width="1.6" vector-effect="non-scaling-stroke" points="' + pts + '"/>' +
      '<circle cx="' + X(n - 1) + '" cy="' + Y(a[n - 1]) + '" r="3" fill="' + col + '"/>' +
      '<text x="4" y="12" fill="var(--k-sub)" font-size="9">' + Number(hi).toLocaleString() + '</text><text x="4" y="148" fill="var(--k-sub)" font-size="9">' + Number(lo).toLocaleString() + '</text></svg>';
  }
  function ind(it) {
    var x = it.ind || {}, f = function (v, d, suf) { return v == null ? '—' : (+v).toFixed(d) + (suf || ''); };
    var cells = [['RSI14', f(x.rsi, 0), x.rsi != null && (x.rsi < 30 ? 'pos' : x.rsi > 70 ? 'neg' : '')], ['RSI2', f(x.rsi2, 0), x.rsi2 != null && (x.rsi2 <= 10 ? 'pos' : '')],
      ['20일선', x.g20 == null ? '—' : pct(x.g20, 1), cls(x.g20)], ['5일 수익', x.r5 == null ? '—' : pct(x.r5, 1), cls(x.r5)],
      ['거래량 배수', f(x.vr, 2, '×'), ''], ['ATR', f(x.atr, 1, '%'), ''], ['200일선', x.ma200 == null ? '—' : pct(x.ma200, 0), cls(x.ma200)], ['OMNI-Q', '상위 ' + Math.max(1, Math.round((1 - it.q) * 100)) + '%', '']];
    return '<div class="k-ind">' + cells.map(function (c) { return '<div><span>' + c[0] + '</span><b class="' + (c[2] || '') + '">' + c[1] + '</b></div>'; }).join('') + '</div>';
  }
  function altTable(it) {
    var alt = it.alt || [], bench = it.bench || [];
    var seen = {}; alt.forEach(function (r) { seen[r[0]] = 1; });
    (it.fired || []).forEach(function (f) { if (!seen[f]) alt.push([f, null, null, 0, null]); });
    if (!alt.length) return '<div class="k-empty">지금 뜬 매매법이 없습니다 — 진입 조건이 뜰 때까지 기다립니다.</div>';
    alt = alt.slice().sort(function (a, b) { return (b[4] == null ? -99 : b[4]) - (a[4] == null ? -99 : a[4]); });
    return '<div class="k-altw"><table class="k-alt"><thead><tr><th>뜬 매매법</th><th class="num">닮은 과거 평균</th><th class="num">승률</th><th class="num">표본</th></tr></thead><tbody>' + alt.map(function (r) {
      var on = r[0] === it.pb, off = bench.indexOf(r[0]) >= 0;
      return '<tr class="' + (off ? 'off' : '') + '"><td class="' + (on ? 'on' : '') + '">' + (on ? '✓ ' : '') + esc(nm(r[0])) + (off ? ' · 최근 성적으로 쉼' : '') + (r[5] ? ' · ' + esc(r[5]) : '') + '</td>' +
        '<td class="num ' + cls(r[1]) + '">' + (r[1] == null ? '표 없음' : pct(r[1])) + '</td><td class="num">' + (r[2] == null ? '—' : Math.round(r[2] * 100) + '%') + '</td><td class="num">' + (r[3] || '—') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function candPct(j, mk) { var r = (j.markets || {})[mk], q = r && r.daily && r.daily.val && r.daily.val.candQ; return Math.round((1 - (typeof q === 'number' ? q : 0.8)) * 100); }   // [V33.620] 검증이 고른 후보 폭
  function state(it) {   // 카드 배지
    if (it.act) return ['매수 후보', 'good'];
    if (it.why === '보유 중') return ['보유 중', 'acc'];
    if (it.pb) return ['선택(기록)', 'warn'];
    return ['대기', ''];
  }
  function exitTxt(it) {
    if (!it.pb) return '—';
    if (it.kind === 'intra') return (it.tpPct != null ? '+' + it.tpPct + '% 익절 · ' : '') + '−' + (it.stop || '—') + '% 손절 · ' + (it.bars ? it.bars * 5 + '분' : '장 끝까지');
    return '−' + (it.stop || '—') + '% 손절 · ' + (it.tpR ? it.tpR + 'R 익절 · ' : '익절 없음 · ') + (it.hold || '—') + '거래일';
  }

  var root = null, timer = null, busy = false, data = null, mkSel = null, symSel = null, rot = null, pauseUntil = 0, rootVis = true, rootIO = null;
  function advance() {   // [V33.620] 스포트라이트 자동 순회(옛 'AI 스캔 순회' 처럼) — 누르면 30초 멈춤
    if (!root || !data || !rootVis || root.offsetParent === null || document.hidden || pauseUntil > Date.now()) return;   // [V33.850] 화면 밖(아래 OMNI 를 볼 때)이면 패널을 다시 그리지 않는다
    if (!root.querySelector('.k-strip')) return;   // [V33.976] 판정 띠가 없는 화면(종합 판단 구조)에선 순회·다시 그리기 없음
    var lv = (data.live || {})[mkSel], items = (lv && lv.items) || [];
    if (items.length < 2) return;
    var k = items.map(function (x) { return x.s; }).indexOf(symSel);
    symSel = items[(k + 1) % items.length].s;
    /* [V33.860] 폰 렉(사용자 11/21 "AI 작동원리 렉 심함") — 4.5초마다 root.innerHTML 전체(패널 4개 · 카드 수십 장 · 유리 흐림 칸)를 새로 만들어
       폰 CPU4× 실측 한 번 150~250ms 멈췄다. 순회는 고른 종목만 바뀌므로 카드 표시(.sel)·순번 글자·진행 막대·아래 판정 칸만 바꾼다. */
    if (!stepStrip(items, k + 1)) render();
    var c = root.querySelector('.k-card.sel'), s = root.querySelector('.k-strip');
    if (c && s) s.scrollTo({ left: Math.max(0, c.offsetLeft - s.offsetLeft - 20), behavior: 'smooth' });
  }

  function stepStrip(items, pos) {
    var strip = root.querySelector('.k-strip'), scan = root.querySelector('.k-scan'), it = items.filter(function (x) { return x.s === symSel; })[0];
    if (!strip || !scan || !it) return false;
    var cards = strip.querySelectorAll('.k-card'); if (cards.length !== items.length) return false;
    for (var i = 0; i < cards.length; i++) { var on = cards[i].getAttribute('data-pbsym') === symSel; if (cards[i].classList.contains('sel') !== on) cards[i].classList.toggle('sel', on); }
    var lv = strip.parentNode.querySelector('.k-live'); if (lv) lv.textContent = '순회 중 ' + (((pos - 1) % items.length) + 1) + '/' + items.length;
    var pg = strip.parentNode.querySelector('.k-prog'); if (pg) { pg.classList.remove('off'); var bar = pg.firstElementChild; if (bar) pg.replaceChild(bar.cloneNode(false), bar); }   // 막대 애니메이션 처음부터
    var t = document.createElement('div'); t.innerHTML = scanHtml(it); if (!t.firstElementChild) return false;
    scan.parentNode.replaceChild(t.firstElementChild, scan);
    return true;
  }
  function brief(j, mk) {
    var lv = (j.live || {})[mk], r = (j.markets || {})[mk];
    var items = (lv && lv.items) || [];
    var fired = lv && lv.f != null ? lv.f : items.filter(function (x) { return x.fired && x.fired.length; }).length, chosen = lv && lv.c != null ? lv.c : items.filter(function (x) { return x.pb; }).length, act = lv && lv.a != null ? lv.a : items.filter(function (x) { return x.act; }).length;
    /* [V33.656] 상태 4가지 — 종전엔 '검증 통과(시험 매수)' 칸이 없어 통과한 시장도 '검증 전 — 그림자 판정' 으로 보였다 · 퇴역한 AI_PRIMARY 문구 제거 */
    var dPass = !!(r && r.pass && r.pass.daily), aPass = !dPass && !!(r && r.pass && r.pass.absTrial);   // [V33.669] 미국 절대 성적 기준 시험 매수
    var tPass = !dPass && !aPass && !!(r && r.pass && r.pass.trialWhy === 'trade');   // [V33.680] (나) 종전 기준 시험 매수 — 종전엔 이 경우 '그림자 판정 · 사지 않음' 으로 잘못 보였다
    var head = !r ? '매매법 표 대기' : (r.brake && r.brake.on) ? '실전 손실 제동 — 신규 매수 멈춤' : r.primary ? '매매법 AI 주력 운용' : dPass ? '검증 통과 — 시험 매수(절반 크기)' : aPass ? '절대 성적 기준 — 시험 매수(절반 크기)' : tPass ? '종전 기준 통과 — 시험 매수(절반 크기)' : '검증 미통과 — 그림자 판정';
    var why = !r ? '학습기(GitHub Actions)가 아직 이 시장 표를 올리지 않았습니다.'
      : (r.brake && r.brake.on) ? '최근 30일 실제 청산 ' + r.brake.n + '건 평균 ' + r.brake.mean + '% — 시뮬과 실전이 갈라져 새로 사지 않습니다(보유 청산은 그대로).'
      : r.primary ? '겹치지 않는 판정 구간 두 곳에서 검증을 통과해 매매법 AI 가 정규 크기(×1.0)로 삽니다.'
      : dPass ? '최근 학습의 판정 구간을 통과해 정규장 마감 전 30분 · 프리·애프터마켓(종가 ±2% 안)에 절반 크기로 삽니다(하루 최대 3건 · 동시 6종목). 겹치지 않는 판정 구간 두 곳에서 통과하면 주력(×1.0)이 됩니다 — 독립 통과 ' + (r.indep || 0) + '/2 · 연속 통과 ' + (r.passStreak || 0) + '회.'
      : aPass ? '판정 구간에서 수익(평균 > 0 · t ≥ 2)이지만 무작위로 골랐을 때보다는 낫지 않아, 사용자 승인(10/25)에 따라 절대 성적 기준으로 절반 크기만 삽니다. 주력(×1.0)은 무작위보다 나음을 독립 구간 두 번 통과해야 합니다.'
      : tPass ? '종전 기준(뜬 신호 전부 · 무작위보다 나음 · t ≥ 2)은 통과해 절반 크기로 삽니다(사용자 선택 (나) 10/26). 주력(×1.0)은 새 기준 — 실전 상한 · 같은 달 무작위 대비 달 묶음 t ≥ 2 · 10/27 이후 전진 구간 60일 통과 — 이 필요합니다.'
      : '최근 학습의 판정 구간을 통과하지 못해 후보마다 무엇을 골랐을지 계산만 하고 사지 않습니다(독립 통과 ' + (r.indep || 0) + '/2).';
    /* [V33.843] ★오빗 배치★(사용자 11/16 인스타 'Orbit' 대시보드처럼) — 가운데 입자 구체(AI 코어 · 신호가 뜰수록 밝고 빠르게 돈다) · 둘레에 숫자 카드 4개 · 아래 판정 설명 */
    var sa = esc(lv ? ago(lv.ts).replace(' 전', '') : '—'), rg = esc((lv && lv.regime) || (r && r.regime) || '—');
    orbitLv = { n: (lv && lv.n) || 0, f: fired, c: chosen, a: act };
    var card = function (lab, val, sub, cls) { return '<div class="ko-k' + (cls ? ' ' + cls : '') + '"><span class="k-lab">' + lab + '</span><dd>' + val + '</dd><small>' + sub + '</small></div>'; };
    return '<section class="k-panel k-orbit">' +
      '<div class="ko-side">' + card('CANDIDATES · 후보', (lv && lv.n) || 0, 'OMNI-Q 상위 ' + candPct(j, mk) + '% 평가') + card('FIRED · 뜬 신호', fired, '지금 매매법 신호 뜸', fired ? 'on' : '') + '</div>' +
      '<div class="ko-c"><div class="ko-slot"></div><div class="ko-core"><span class="k-lab">PLAYBOOK · DECISION STATE</span><strong>' + esc(head) + '</strong></div></div>' +
      '<div class="ko-side">' + card('CHOSEN · 고름', chosen + (act ? '<small class="pos"> · 매수 ' + act + '</small>' : ''), '고른 매매법 있음', chosen ? 'on' : '') + card('SCAN AGE · 마지막 판정', sa, '국면 ' + rg + (r && r.panic ? ' · 공황' : '')) + '</div>' +
      '<p class="ko-why">' + esc(why) + '</p><div class="ko-dslot"></div></section>';
  }
  /* [V33.850] ★AI 코어 = OMNI 코어★(사용자 11/17 "ai코어에서 돌아가는거 omni코어 보는걸로 대체 · 렉 없이") — 예전 입자 구체는 900점을 30fps 로
     메인 스레드에서 계속 그렸다. 이제 OMNI 구조(/api/omni-structure · CDN 5분 · 두뇌 스튜디오와 같은 응답)를 한 번만 받아
     뉴런·가중치를 한 장에 나눠 긋고(장면당 3천 줄 · 쉬는 틈에), 회전은 CSS 가 그 한 장을 돌린다(합성기 · 메인 스레드 0).
     4.5초마다 패널을 새로 그려도 같은 캔버스를 옮겨 끼운다 — 다시 그리지 않는다.
     [V33.851] ★노드·역할은 여기서★(사용자 11/17) — 구체의 점을 누르거나 묶음·목록에서 고르면 그 뉴런의 선만 밝게 다시 긋고(누를 때 한 번),
     아래 노드 카드에 이름·묶음·세기·닿은 선·역할을 보인다. 클릭 좌표는 CSS 회전각을 되돌려 원래 그림 좌표로 바꿔 가장 가까운 점을 고른다. */
  var orbitLv = null, orbitWrap = null, orbitBusy = false, orbitDone = false, orbitIO = null;
  var orbitSc = null, orbitV = null, orbitG = null, orbitS = 0, orbitDos = null, orbitSel = -1, orbitTok = 0, orbitGrp = 0;
  function orbitMount() {
    var slot = root && root.querySelector('.ko-slot'); if (!slot) return;
    if (!orbitWrap) {
      orbitWrap = document.createElement('div'); orbitWrap.className = 'ko-omni';
      orbitWrap.innerHTML = '<div class="ko-spin" role="button" tabindex="-1" aria-label="UNIFIED-Q 통합 모델 — 점을 눌러 노드 역할 보기"><canvas class="ko-cv"></canvas><i class="ko-mark" hidden></i></div><i class="ko-shade" aria-hidden="true"></i><span class="ko-ring r1"></span><span class="ko-ring r2"></span>';
      orbitWrap.querySelector('.ko-spin').addEventListener('click', orbitPick);
      /* [V33.955] 선택 풀기 — 구 밖(설명 칸 제외)을 누르거나 Esc */
      document.addEventListener('click', function (e) { if (orbitSel < 0 || !orbitWrap) return; var t = e.target; if (orbitWrap.contains(t) || (orbitDos && orbitDos.contains(t))) return; orbitSelect(-1); }, true);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && orbitSel >= 0) orbitSelect(-1); });
    }
    if (orbitWrap.parentNode !== slot) slot.appendChild(orbitWrap);
    var ds = root.querySelector('.ko-dslot');
    if (ds) { if (!orbitDos) { orbitDos = document.createElement('div'); orbitDos.className = 'ko-dos'; orbitDos.addEventListener('click', orbitDosClick); orbitDos.addEventListener('change', function (e) { if (e.target.matches('select')) orbitSelect(+e.target.value); }); orbitDosFill(); } if (orbitDos.parentNode !== ds) ds.appendChild(orbitDos); }
    orbitSat();
    if (!orbitDone && !orbitBusy) orbitBuild();
    var sec = slot.closest('.k-orbit');   // 화면 밖이면 회전도 멈춘다(합성기 일도 0)
    if (sec && window.IntersectionObserver) { if (!orbitIO) orbitIO = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('off', !e.isIntersecting); }); }); orbitIO.disconnect(); orbitIO.observe(sec); }
  }
  function orbitSat() {   // 위성: 뜬 신호(금) · 고른 매매법(초록) — 점 몇 개만 바꾼다(그리기 없음)
    if (!orbitWrap) return; var lv = orbitLv || {}, f = Math.min(12, lv.f || 0), c = Math.min(8, lv.c || 0);
    var key = f + ':' + c; if (orbitWrap.__sat === key) return; orbitWrap.__sat = key;
    [['r1', f, Math.max(f, 3), 'f'], ['r2', c, Math.max(c, 1), 'c']].forEach(function (o) {
      var el = orbitWrap.querySelector('.' + o[0]), h = '';
      for (var q = 0; q < o[2]; q++) { var an = q * Math.PI * 2 / o[2] + (o[3] === 'c' ? 0.6 : 0.2); h += '<i class="' + (q < o[1] ? 'on ' + o[3] : '') + '" style="left:' + (50 + 50 * Math.cos(an)).toFixed(1) + '%;top:' + (50 + 50 * Math.sin(an)).toFixed(1) + '%"></i>'; }
      el.innerHTML = h;
    });
  }
  /* [V33.856] ★OMNI 코어 다시 그리기 — 푸른 홀로그램 구체★(사용자 11/17 "장난감 같다 · 선과 점 · 푸른 색감 · 지금처럼 복잡하게 · 노드 보기 유지").
     NeuralObservatory 의 분홍 그림 대신 같은 구조(omniCore 의 점·선·묶음)를 여기서 직접 투영해 긋는다:
       ① 짙은 남색 빛무리 + 위도·경도 격자(홀로그램 구면) ② 가중치 선 3.7만 줄 = 세기 7단 · 앞쪽일수록 밝게 · 푸른→하늘색(가산 합성)
       ③ 뉴런 점 = 묶음별 크기·색(입력 하늘 · 몸통 파랑 · 머리 흰 빛 고리 · 나무 청록) ④ 바깥 눈금 고리(HUD).
     한 번 긋고(쉬는 틈에 나눠서) CSS 가 돌린다 — 메인 스레드는 고를 때만 다시 긋는다. */
  function orbitProject(sc, S) {
    var n = sc.n, P = sc.P, yaw = .4, pitch = .32, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var mx = 1; for (var i = 0; i < n; i++) { var r0 = sc.ring[i]; if (r0 >= 0) { mx = Math.max(mx, sc.rings[r0].R); continue; } mx = Math.max(mx, Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); }
    var scale = S * 0.43 / mx, ox = S / 2, oy = S / 2;
    sc.SX = new Float32Array(n); sc.SY = new Float32Array(n); sc.SZ = new Float32Array(n); sc._mx = mx; sc._sc = scale;
    var rot = function (x, y, z, o) { var xr = x * cy + z * sy, zr = -x * sy + z * cy, yr = y * cp - zr * sp, dp = y * sp + zr * cp, k = 900 / (900 + dp * 400 / mx); o[0] = xr * k * scale + ox; o[1] = yr * k * scale + oy; o[2] = dp / mx; return o; };
    var o = [0, 0, 0];
    for (var j = 0; j < n; j++) { var x, y, z, r = sc.ring[j]; if (r >= 0) { var R = sc.rings[r], a = sc.ang[j], c = Math.cos(a) * R.R, s = Math.sin(a) * R.R; x = R.e1[0] * c + R.e2[0] * s; y = R.e1[1] * c + R.e2[1] * s; z = R.e1[2] * c + R.e2[2] * s; } else { x = P[j * 3]; y = P[j * 3 + 1]; z = P[j * 3 + 2]; }
      rot(x, y, z, o); sc.SX[j] = o[0]; sc.SY[j] = o[1]; sc.SZ[j] = o[2]; }
    sc._rot = rot;
  }
  function orbitDraw() {
    var g = orbitG, sc = orbitSc, S = orbitS, tok = ++orbitTok; if (!g || !sc) return;
    if (!sc.SX || sc._S !== S) { orbitProject(sc, S); sc._S = S; }
    if (!sc._role) { sc._role = new Uint8Array(sc.n); sc.groups.forEach(function (gr) { var lb = String(gr.label), k = lb === '입력' ? 1 : lb.indexOf('몸통') === 0 ? 2 : lb === '머리' ? 3 : lb === '나무' ? 4 : 5; gr.ids.forEach(function (id) { sc._role[id] = k; }); }); }
    var sel = orbitSel, cx = S / 2, rot = sc._rot, mx = sc._mx, SX = sc.SX, SY = sc.SY, SZ = sc.SZ, la = sc.la, lb = sc.lb, ls = sc.ls, m = la.length;
    /* [V33.860] ★점 누르기 렉★(사용자 11/21 폰 "AI 작동원리 렉") — 누를 때마다 가중치 선 3.7만 줄을 처음부터 다시 그어(가산 합성) 폰 CPU4× 실측
       다음 화면까지 1.4~2.6초 멈췄다. 처음 다 그린 그림(고른 것 없음)을 한 장 보관해 두고, 고르면 그 그림을 옅게 깐 뒤 고른 뉴런의 선·점만 밝게 긋는다(수백 줄). */
    if (sc._base && sc._baseS === S && sc._base.width === g.canvas.width) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.globalAlpha = sel >= 0 ? .72 : 1; g.drawImage(sc._base, 0, 0);   /* [V33.955] .42 → .72 — 고르면 구 전체가 너무 연해졌다 */ g.restore();
      if (sel >= 0) {
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(220,240,255,.75)'; g.lineWidth = 1.1; g.beginPath();
        for (var he = 0; he < m; he++) { if (la[he] === sel || lb[he] === sel) { g.moveTo(SX[la[he]], SY[la[he]]); g.lineTo(SX[lb[he]], SY[lb[he]]); } }
        g.stroke(); g.globalCompositeOperation = 'source-over';
        var rk = sc._role[sel], fz = (1 - (SZ[sel] + 1) * .5), al0 = .35 + .65 * fz, r0 = rk === 3 ? 3.4 : rk === 2 ? 1.5 : rk === 4 ? 1.1 : 1.3;
        g.fillStyle = 'rgba(235,248,255,' + al0 + ')'; g.beginPath(); g.arc(SX[sel], SY[sel], r0 + 1, 0, Math.PI * 2); g.fill();
      }
      orbitBusy = false; orbitDone = true; return;
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
    // ① 빛무리 + 홀로그램 격자
    var halo = g.createRadialGradient(cx, cx, S * .05, cx, cx, S * .5); halo.addColorStop(0, 'rgba(40,110,255,.22)'); halo.addColorStop(.55, 'rgba(14,40,110,.18)'); halo.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = halo; g.fillRect(0, 0, S, S);
    g.lineWidth = .6; var o = [0, 0, 0], Rg = mx * 1.02;
    /* [V33.886] 격자에 앞뒤 깊이: 앞면(가까움) 선은 밝게 · 뒷면은 옅게 → 지구본처럼 둥근 입체가 읽힌다 */
    var gF = [], gB = [], pv = [0, 0, 0];
    var poly = function (pts) { for (var q = 0; q < pts.length; q++) { rot(pts[q][0], pts[q][1], pts[q][2], o); if (q) { (o[2] + pv[2] < 0 ? gF : gB).push(pv[0], pv[1], o[0], o[1]); } pv[0] = o[0]; pv[1] = o[1]; pv[2] = o[2]; } };
    for (var la_ = -75; la_ <= 75; la_ += 15) { var ph = la_ * Math.PI / 180, pts = []; for (var t = 0; t <= 72; t++) { var th = t / 72 * Math.PI * 2; pts.push([Math.cos(ph) * Math.cos(th) * Rg, Math.sin(ph) * Rg, Math.cos(ph) * Math.sin(th) * Rg]); } poly(pts); }
    for (var lo = 0; lo < 180; lo += 15) { var l2 = lo * Math.PI / 180, pm = []; for (var u = 0; u <= 72; u++) { var a2 = u / 72 * Math.PI * 2; pm.push([Math.cos(a2) * Math.cos(l2) * Rg, Math.sin(a2) * Rg, Math.cos(a2) * Math.sin(l2) * Rg]); } poly(pm); }
    [[gB, 'rgba(90,160,255,.06)', .5], [gF, 'rgba(130,195,255,.34)', .75]].forEach(function (q) { var A = q[0]; g.strokeStyle = q[1]; g.lineWidth = q[2]; g.beginPath(); for (var w = 0; w < A.length; w += 4) { g.moveTo(A[w], A[w + 1]); g.lineTo(A[w + 2], A[w + 3]); } g.stroke(); });
    // ④ 바깥 눈금 고리(HUD) — 회전과 함께 돈다
    g.strokeStyle = 'rgba(120,190,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cx, S * .475, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(120,190,255,.18)'; g.setLineDash([2, 5]); g.beginPath(); g.arc(cx, cx, S * .455, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.beginPath(); for (var tk = 0; tk < 120; tk++) { var aa = tk / 120 * Math.PI * 2, l1 = tk % 10 === 0 ? S * .445 : S * .462; g.moveTo(cx + Math.cos(aa) * l1, cx + Math.sin(aa) * l1); g.lineTo(cx + Math.cos(aa) * S * .475, cx + Math.sin(aa) * S * .475); } g.strokeStyle = 'rgba(120,190,255,.28)'; g.stroke();
    g.lineWidth = 2.2; g.strokeStyle = 'rgba(140,210,255,.55)'; [[.15, .55], [1.9, 2.35], [3.6, 4.4], [5.2, 5.5]].forEach(function (ar) { g.beginPath(); g.arc(cx, cx, S * .487, ar[0], ar[1]); g.stroke(); });
    // ② 가중치 선 — 세기 7단(앞쪽 밝게) · 고른 뉴런이 있으면 나머지는 어둡게
    var L = 7, buckets = []; for (var b = 0; b < L; b++) buckets.push([]);
    var hi = [], dim = sel >= 0 ? .35 : 1, KW = [1.25, 1.4, 1.6, .9, .9, .5], kk;   // 종류별 무게: 0 입력→몸통 · 1 몸통→몸통 · 2 머리 · 3 나무 분기(1.4만 줄 — 고리 사이를 가로질러 판처럼 보여 강한 것만 옅게) · 4 장식
    for (var e = 0; e < m; e++) { var A = la[e], B = lb[e]; if (sel >= 0 && (A === sel || B === sel)) { hi.push(e); continue; }
      var dep = 1 - ((SZ[A] + SZ[B]) * .5 + 1) * .5, kk = sc.lk[e], v = Math.pow(Math.max(0, Math.min(1, ls[e] * KW[kk])), .8) * (.3 + .7 * dep) * dim; if (kk === 3) { if (ls[e] < .5) continue; v *= .2; } var lv = Math.min(L - 1, Math.floor(v * L)); buckets[lv].push(e); }
    var ex = 1, cols = [.012, .02, .032, .05, .08, .13, .22].map(function (a, q) { var c = ['40,90,210', '45,105,225', '55,125,240', '70,145,250', '90,170,255', '125,200,255', '175,228,255'][q]; return 'rgba(' + c + ',' + (a * ex * (q > 3 ? 1.8 : 1)).toFixed(4) + ')'; });
    g.globalCompositeOperation = 'lighter'; g.lineWidth = .6;
    var lvl = 0, idx = 0;
    var step = function () {
      if (tok !== orbitTok) return;
      var t0 = performance.now(), n0 = 0;
      /* [V33.867] 시간(12ms)만 보면 '기록'만 재고 실제 그리기(래스터)는 재지 못한다 — 캔버스 2D 는 선을 모아 두었다가 화면에 낼 때·마지막 보관본 복사(drawImage) 때
         한꺼번에 칠해, 폰 CPU4× 실측 AI 원리 첫 진입 뒤 944ms 긴 작업 하나가 됐다. 한 번에 800줄까지만 긋고 다음 쉬는 틈으로 넘긴다(프레임마다 조금씩 칠해진다). */
      while (lvl < L && performance.now() - t0 < 12 && n0 < 800) {
        var arr = buckets[lvl], end = Math.min(arr.length, idx + 800); g.strokeStyle = cols[lvl]; g.beginPath();   // [V33.860] 4000 → 800: 한 묶음이 12ms 예산을 크게 넘어(폰 CPU4× 50~100ms) 긴 작업이 됐다
        for (; idx < end; idx++) { var ee = arr[idx]; g.moveTo(SX[la[ee]], SY[la[ee]]); g.lineTo(SX[lb[ee]], SY[lb[ee]]); }
        n0 += 800; g.stroke(); if (idx >= arr.length) { lvl++; idx = 0; }
      }
      if (lvl < L) { requestAnimationFrame(function () { (window.requestIdleCallback || function (f) { return setTimeout(f, 16); })(step, { timeout: 200 }); }); return; }   // 한 프레임에 한 묶음 — 그사이 그 묶음이 칠해진다
      if (hi.length) { g.strokeStyle = 'rgba(220,240,255,.75)'; g.lineWidth = 1.1; g.beginPath(); hi.forEach(function (ee) { g.moveTo(SX[la[ee]], SY[la[ee]]); g.lineTo(SX[lb[ee]], SY[lb[ee]]); }); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
      // ③ 뉴런 점 — 뒤에서 앞으로
      var role = sc._role, ord = []; for (var i = 0; i < sc.n; i++) if (role[i]) ord.push(i); ord.sort(function (p, q) { return SZ[q] - SZ[p]; });
      ord.forEach(function (i) { var k = role[i], f = (1 - (SZ[i] + 1) * .5), al = (.35 + .65 * f) * (sel >= 0 && i !== sel ? .55 : 1), r = k === 3 ? 3.4 : k === 2 ? 1.5 : k === 4 ? 1.1 : 1.3;
        g.fillStyle = k === 3 ? 'rgba(235,248,255,' + al + ')' : k === 1 ? 'rgba(125,215,255,' + al + ')' : k === 2 ? 'rgba(80,150,255,' + al + ')' : k === 4 ? 'rgba(90,230,215,' + (al * .8) + ')' : 'rgba(160,190,255,' + al + ')';
        g.beginPath(); g.arc(SX[i], SY[i], r, 0, Math.PI * 2); g.fill();
        if (k === 3) { g.strokeStyle = 'rgba(140,210,255,' + (al * .7) + ')'; g.lineWidth = 1; g.beginPath(); g.arc(SX[i], SY[i], 7, 0, Math.PI * 2); g.stroke(); } });
      if (sel < 0 && !sc._base) { try { var bc = document.createElement('canvas'); bc.width = g.canvas.width; bc.height = g.canvas.height; bc.getContext('2d').drawImage(g.canvas, 0, 0); sc._base = bc; sc._baseS = S; } catch (e) {} }
      orbitBusy = false; orbitDone = true;
    };
    orbitWrap.classList.add('ready'); step();
  }
  var UQ_HN = ['5일 순위', '5·20일 평균', '20일 순위'], UQ_MK = { us: '미국', kr: '한국', jp: '일본', cn: '중국', alt: '채권·원자재' };
  function uqCore(u, uq) {   // 통합 모델 구조 → omniCore 입력 모양(nnViz: 입력 층 + 머리 층 · 나무 = [잎, gain, 분기 피처…])
    var g = u.gain || [], mx = Math.max.apply(null, g.concat([1e-9])), n = u.feat.length;
    var top = g.map(function (v, i) { return [v, i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 60);
    var edges = []; top.forEach(function (t) { for (var k = 0; k < 3; k++) edges.push([t[1], k, Math.max(.05, t[0] / mx) * (k === 0 ? 1 : k === 1 ? .8 : .6)]); });
    var mk = (uq && uq.markets) || {}, sp = Object.keys(mk).filter(function (k) { return mk[k].gate && mk[k].gate.speak; });
    return { __uq: true, u: u, uq: uq, speak: sp,
      d: { feats: u.feat, horizons: ['5d', 'yb', '20d'], nnViz: { layers: [{ names: u.feat, size: n, strength: g.map(function (v) { return v / mx; }) }, { size: 3, strength: [.05, .04, .03] }], edges: [edges] } },
      st: { ok: true, feats: u.feat, horizons: ['5d', 'yb', '20d'], seeds: 4, trees: (u.trees || []).slice(0, 240).map(function (t) { return [u.leaves || 63, 0].concat(t); }) } };
  }
  function uqScene(NO, x) {
    var sc = NO.omniCore(x.d, x.st);
    sc.groups = sc.groups.filter(function (gr) { return gr.ids && gr.ids.length; });   // 통합 모델엔 몸통(숨은 층)이 없다 — 빈 묶음은 뺀다
    var hd = sc.groups.filter(function (gr) { return gr.label === '머리'; })[0];
    if (hd) hd.ids.forEach(function (id, k) { sc.name[id] = '머리 · ' + UQ_HN[k] + ' — ' + (k === 0 ? '관문을 재는 머리 · 매수에 쓰는 시장: ' + (x.speak.map(function (m) { return UQ_MK[m]; }).join(' · ') || '없음') : k === 1 ? '한국·일본 처방 라벨' : '20일 머리(기록)'); });
    var u = x.u, sp = 0; (u.trees || []).forEach(function (t) { sp += t.length; });
    sc.info = { full: true, uq: true, sizes: [u.feat.length, 3], params: 0, trees: u.nTrees || (u.trees || []).length, splits: sp };
    sc.__uqRole = function (kind, base) {
      if (kind === 3) return '머리 「' + base.split(' — ')[0] + '」 — 미·한·일·중·채권·원자재를 한 모델로 배운 뒤, 같은 날·같은 시장 안 순위를 낸다. 표본 밖 관문(상위 10% 승률 하한 > 50% · 연도 75% 이상 비용 뺀 초과 > 0)을 넘은 시장만 매수에 쓴다.';
      if (kind === 4) return '나무 「' + base + '」 — LightGBM 나무 한 그루. 피처 몇 개를 "피처 ≤ 문턱?" 으로 가르고 잎 값을 더한다(통합 5일 머리 실제 분기).';
      if (kind === 0) { var nm = base.split(' — ')[0], i = u.feat.indexOf(nm), gs = i >= 0 ? (100 * (u.gain[i] || 0)).toFixed(2) : '—';
        var grp = /^(rk_|raw_)?(pb5_|pbf_|pbd_)/.test(nm) ? '매매법 신호' : /^rk_/.test(nm) ? '종목 순위(같은 날·같은 시장 안)' : /^(raw_|is_bond)/.test(nm) ? '종목 원값' : /^g_/.test(nm) ? '시장 원핫' : '국면(금리·달러·유가·금·변동성)';
        return grp + ' 피처 · gain 비중 ' + gs + '%' + (i >= 0 && u.split ? ' · 분기 ' + u.split[i] + '회' : ''); }
      return null;
    };
    return sc;
  }
  function orbitBuild() {
    var NO = window.NeuralObservatory; if (!NO || !NO.omniCore) { setTimeout(function () { if (orbitWrap && orbitWrap.isConnected) orbitMount(); }, 1500); return; }
    orbitBusy = true;
    /* [V33.967] ★구체 = UNIFIED-Q(통합 모델)★ — 사용자 12/13 "OMNI-Q 보여주는 구체를 새 모델 구체로 · 기능·디자인 같게 · 세부 내용만".
       같은 omniCore 그림에 통합 모델의 실제 구조(/api/unified-q-struct · swrJson)를 넣는다: 입력 껍질 = 피처(세기 = gain 비중) · 머리 3(5일·5·20일 평균·20일) · 나무 = 실제 분기.
       구조를 못 받으면 종전 OMNI 구조로 그린다. */
    Promise.all([fetch('/api/unified-q-struct').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
                 fetch('/api/unified-q').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })]).then(function (rr) {
      var u = rr[0], uq = rr[1];
      if (u && Array.isArray(u.feat) && u.feat.length) return uqCore(u, uq);
      return fetch('/api/omni-structure').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }).then(function (st) { return new Promise(function (ok) { requestAnimationFrame(function () { setTimeout(function () { ok(st); }, 0); }); }); }).then(function (st) {   // [V33.991] 화면을 한 번 그린 뒤 크기를 잰다(바로 재면 문서 전체 배치를 강제 — 폰 실측 250ms)
      var cv = orbitWrap.querySelector('canvas'), box = orbitWrap.getBoundingClientRect();
      var S = Math.max(220, Math.round(Math.min(box.width || 300, box.height || 300))), dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(S * dpr); cv.height = Math.round(S * dpr); cv.style.width = cv.style.height = S + 'px'; var shd = orbitWrap.querySelector('.ko-shade'); if (shd) shd.style.width = shd.style.height = Math.round(S * .9) + 'px';
      try { orbitSc = st && st.__uq ? uqScene(NO, st) : NO.omniCore({}, st && st.ok ? st : null); } catch (e) { orbitBusy = false; return; }
      orbitG = cv.getContext('2d'); orbitG.setTransform(dpr, 0, 0, dpr, 0, 0); orbitS = S;
      orbitV = { yaw: .4, pitch: .32, zoom: 1.08, panX: 0, panY: 0, selected: -1, motion: false, spin: false, glow: false, small: null, lite: false, lod: false, fit: S, fxOut: true, budget: 3000 };
      orbitDraw(); orbitDosFill();
    });
  }
  function orbitPick(e) {   // 화면 좌표 → CSS 회전 되돌림 → 그림 좌표 → 가장 가까운 점
    var sc = orbitSc; if (!sc || !sc.SX) return;
    var sp = e.currentTarget, rc = sp.getBoundingClientRect(), cv = sp.querySelector('canvas'), k = (cv.clientWidth || orbitS) / orbitS;
    var m = getComputedStyle(sp).transform, a = 1, b = 0; if (m && m !== 'none') { var p = m.match(/matrix\(([^)]+)\)/); if (p) { var q = p[1].split(','); a = +q[0]; b = +q[1]; } }
    var th = Math.atan2(b, a), dx = e.clientX - (rc.left + rc.width / 2), dy = e.clientY - (rc.top + rc.height / 2);
    var x = orbitS / 2 + (dx * Math.cos(th) + dy * Math.sin(th)) / k, y = orbitS / 2 + (-dx * Math.sin(th) + dy * Math.cos(th)) / k;
    var best = -1, bd = Math.pow(14 / k, 2);
    if (!sc.__pick) { sc.__pick = new Uint8Array(sc.n); sc.groups.forEach(function (g) { g.ids.forEach(function (id) { sc.__pick[id] = 1; }); }); }   // 장식 점(고리·눈금)은 고르지 않는다 — 묶음에 든 뉴런만
    for (var i = 0; i < sc.n; i++) { if (!sc.__pick[i]) continue; var ddx = sc.SX[i] - x, ddy = sc.SY[i] - y, d2 = ddx * ddx + ddy * ddy - (sc.SZ[i] < 0 ? 4 : 0); if (d2 < bd) { bd = d2; best = i; } }
    orbitSelect(best >= 0 && best === orbitSel ? -1 : best);   // [V33.955] 같은 점을 다시 누르면 해제(사용자 12/9 "노드를 한 번 누르면 취소가 안 된다")
  }
  function orbitKind(id) { var sc = orbitSc, gk = sc.groups.find(function (x) { return x.ids.indexOf(id) >= 0; }), lb = gk ? String(gk.label) : ''; return [lb, lb === '입력' ? 0 : lb.indexOf('몸통') === 0 ? 1 : lb === '머리' ? 3 : lb === '나무' ? 4 : -1]; }
  function orbitSelect(id) {
    if (!orbitSc) return; orbitSel = id >= 0 ? id : -1;
    var mk = orbitWrap.querySelector('.ko-mark');
    if (orbitSel >= 0 && orbitSc.SX) { mk.hidden = false; mk.style.left = (orbitSc.SX[orbitSel] / orbitS * 100).toFixed(2) + '%'; mk.style.top = (orbitSc.SY[orbitSel] / orbitS * 100).toFixed(2) + '%'; var gi = orbitSc.groups.findIndex(function (x) { return x.ids.indexOf(orbitSel) >= 0; }); if (gi >= 0) orbitGrp = gi; }
    else mk.hidden = true;
    orbitWrap.classList.toggle('sel', orbitSel >= 0);
    orbitDraw(); orbitDosFill();
  }
  function orbitDosClick(e) {
    var b = e.target.closest('[data-kg]'); if (b) { orbitGrp = +b.getAttribute('data-kg'); var g = orbitSc && orbitSc.groups[orbitGrp]; orbitSelect(g && g.ids.length ? g.ids[0] : -1); return; }
    if (e.target.closest('[data-kclr]')) orbitSelect(-1);
  }
  function orbitDosFill() {
    var el = orbitDos, sc = orbitSc; if (!el) return;
    if (!sc) { el.innerHTML = '<div class="kd-empty">UNIFIED-Q 구조 불러오는 중…</div>'; return; }
    var NO = window.NeuralObservatory, f = function (x) { return Number(x || 0).toLocaleString('ko-KR'); }, I = sc.info || {};
    var h = '<div class="kd-top"><span class="k-lab">NODE DOSSIER · 노드 역할</span><span class="kd-sum">' + (I.uq ? 'UNIFIED-Q 통합 모델 · 피처 ' + f((I.sizes || [])[0]) + ' → 머리 3 · 나무 ' + f(I.trees) + '그루 · 분기 ' + f(I.splits) : I.full ? '신경망 ' + esc((I.sizes || []).join('→')) + ' · 가중치 ' + f(I.params) + ' · 나무 ' + f(I.trees) + '그루 · 분기 ' + f(I.splits) : '대표 연결만') + '</span></div>';
    h += '<div class="kd-grp">' + sc.groups.map(function (g, q) { return '<button type="button" data-kg="' + q + '" aria-pressed="' + (q === orbitGrp) + '">' + esc(g.label) + ' <b>' + f(g.ids.length) + '</b></button>'; }).join('') + '</div>';
    var g = sc.groups[orbitGrp] || sc.groups[0];
    h += '<select class="kd-sel" aria-label="노드 고르기"><option value="-1">' + esc(g ? g.label : '') + ' — 노드 고르기</option>' + (g ? g.ids.slice(0, 600).map(function (id) { return '<option value="' + id + '"' + (id === orbitSel ? ' selected' : '') + '>' + esc(String(sc.name[id] || '').split(' — ')[0]) + '</option>'; }).join('') : '') + '</select>';
    if (orbitSel >= 0) {
      var id = orbitSel, k = orbitKind(id), vv = sc.val[id], cnt = 0, base = String(sc.name[id] || ''), role = '';
      for (var j = 0; j < sc.la.length; j++) if (sc.la[j] === id || sc.lb[j] === id) cnt++;
      try { role = (sc.__uqRole && sc.__uqRole(k[1], base)) || NO.NODE_ROLE.omniRole(k[1], base); } catch (e) {}
      h += '<div class="kd-card"><div class="kd-name"><i></i><b>' + esc(base.split(' — ')[0]) + '</b><button type="button" data-kclr aria-label="선택 지우기">×</button></div>' +
        '<dl class="kd-kv"><div><dt>묶음</dt><dd>' + esc(k[0] || '—') + '</dd></div><div><dt>세기</dt><dd>' + (vv === vv ? (vv * 100).toFixed(0) + '%' : '—') + '</dd></div><div><dt>닿은 선</dt><dd>' + f(cnt) + '</dd></div><div><dt>번호</dt><dd>#' + id + '</dd></div></dl>' +
        (base.indexOf(' — ') > 0 ? '<p class="kd-desc">' + esc(base.split(' — ').slice(1).join(' — ')) + '</p>' : '') +
        (role ? '<p class="kd-role">' + esc(role) + '</p>' : '') + '</div>';
    } else h += '<div class="kd-empty">구체의 점을 누르거나 위 묶음·목록에서 고르면 그 뉴런의 연결만 밝게 남고 역할이 여기 나옵니다.</div>';
    el.innerHTML = h;
  }

  function strip(j, mk) {
    var lv = (j.live || {})[mk], items = (lv && lv.items) || [];
    var pos = items.length ? Math.max(0, items.map(function (x) { return x.s; }).indexOf(symSel)) + 1 : 0;
    var h = '<section class="k-panel"><div class="k-h"><b>AI 스캔 · 매매법 판정</b><span class="k-tag">' + (mk === 'us' ? '미국' : '한국') + '</span>' +
      '<span class="k-live" style="font-size:11px;color:var(--k-sub)">' + (pauseUntil > Date.now() ? '고정(30초 뒤 다시 순회)' : '순회 중 ' + pos + '/' + items.length) + '</span>' +
      '<small>' + (lv ? '최근 사이클 ' + esc(ago(lv.ts)) + (lv.mtc != null ? ' · 마감까지 ' + lv.mtc + '분' : ' · 장 밖') : '아직 기록 없음') + '</small></div>' +
      '<div class="k-prog' + (pauseUntil > Date.now() ? ' off' : '') + '"><i></i></div>';
    if (!items.length) return h + '<div class="k-empty">이번 사이클에 OMNI-Q 상위 ' + candPct(j, mk) + '% 후보가 평가되지 않았습니다(장 밖이거나 OMNI-Q 점수가 낡음).</div></section>';
    if (!symSel || !items.some(function (x) { return x.s === symSel; })) symSel = items[0].s;
    h += '<div class="k-strip">' + items.map(function (it) {
      var st = state(it);
      return '<button type="button" class="k-card' + (it.s === symSel ? ' sel' : '') + '" data-pbsym="' + esc(it.s) + '">' +
        '<div class="t"><b>' + esc(it.s) + '</b><span class="k-tag ' + st[1] + '">' + st[0] + '</span></div><div class="n">' + esc(it.nm || '') + '</div>' + spark(it.sp) +
        '<div class="r"><span>OMNI-Q 상위 ' + Math.max(1, Math.round((1 - it.q) * 100)) + '%</span><span class="' + cls(it.dp) + '">' + pct(it.dp) + '</span></div>' +
        '<div class="p">' + (it.pb ? '→ ' + esc(nm(it.pb)) : '<span style="color:var(--k-dim)">' + esc(it.why || '대기') + '</span>') + '</div>' +
        '<div class="f">' + (it.fired || []).slice(0, 4).map(function (f) { return '<span class="k-chip' + (f === it.pb ? ' on' : '') + '">' + esc(nm(f)) + '</span>'; }).join('') + '</div></button>';
    }).join('') + '</div>';
    var it = items.filter(function (x) { return x.s === symSel; })[0];
    return h + scanHtml(it) + '</section>';
  }
  function scanHtml(it) {   // [V33.860] 아래 판정 칸만 따로 — 4.5초 순회 때 패널 전체(카드 수십 장·OMNI 칸)를 다시 만들지 않고 이 칸만 바꾼다
    var h = '';
    if (it) {
      var steps = [
        [true, '후보', 'OMNI-Q 5일 상위 ' + Math.max(1, Math.round((1 - it.q) * 100)) + '% (점수 ' + it.q + ')'],
        [(it.fired || []).length > 0, '지금 뜬 매매법', (it.fired || []).length ? it.fired.map(nm).join(' · ') : '없음 — 진입 조건이 뜨기 전엔 사지 않습니다'],
        [!!it.pb, '닮은 과거 칸에서 선택', it.pb ? nm(it.pb) + ' · 모의 성공 ' + (it.w != null ? Math.round(it.w * 100) + '%' : '—') + ' · 평균 ' + pct(it.m) + ' · 표본 ' + (it.n || '—') : (it.why || '성적 기준을 넘는 매매법 없음')],
        [!!it.act, '매수', it.act ? it.act : (it.why || '—')]
      ];
      h += '<div class="k-scan"><div><div class="k-big"><b>' + esc(it.s) + '</b><span class="' + cls(it.dp) + '" style="font-size:18px">' + Number(it.px).toLocaleString() + ' · ' + pct(it.dp) + '</span></div>' +
        '<div style="color:var(--k-sub);font-size:12px">' + esc(it.nm || '') + '</div>' + chart(it.sp) + ind(it) + '</div>' +
        '<div><span class="k-lab">판정 단계</span><div class="k-steps">' + steps.map(function (s, i) { return '<div class="k-step ' + (s[0] ? 'ok' : 'no') + '"><i>' + (i + 1) + '</i><div>' + esc(s[1]) + '<small>' + esc(s[2]) + '</small></div></div>'; }).join('') + '</div>' +
        '<div class="k-row" style="margin-top:6px"><span>매도 규칙</span><span>' + esc(exitTxt(it)) + '</span></div><div class="k-row"><span>상태</span><span>' + esc(it.act || it.why || '—') + '</span></div></div>' +
        '<div><span class="k-lab">왜 이 매매법인가 — 뜬 매매법 비교</span>' + altTable(it) + '</div></div>';
    }
    return h;
  }

  function funnel(j, mk) {
    var lv = (j.live || {})[mk], items = (lv && lv.items) || [];
    var n = (lv && lv.n) || 0, f = lv && lv.f != null ? lv.f : items.filter(function (x) { return x.fired && x.fired.length; }).length,
        c = lv && lv.c != null ? lv.c : items.filter(function (x) { return x.pb; }).length, a = lv && lv.a != null ? lv.a : items.filter(function (x) { return x.act; }).length;
    var mx = Math.max(1, n);
    var rows = [['① 후보(OMNI-Q 상위 ' + candPct(j, mk) + '%)', n], ['② 매매법 신호 뜸', f], ['③ 매매법 선택', c], ['④ 매수 후보', a]];
    return '<section class="k-panel"><div class="k-h"><b>판정 깔때기</b><small>' + '이번 사이클 · 평가 ' + n + '종목' + '</small></div><div class="k-funnel">' +
      rows.map(function (r) { return '<div class="k-fs"><span>' + r[0] + '</span><i style="width:' + Math.max(2, Math.round(r[1] / mx * 100)) + '%"></i><span>' + r[1] + '</span></div>'; }).join('') + '</div></section>';
  }

  /* [V33.865] ★AI 자기 교정 칸★(사용자 11/21 "멈추지 말고 AI 가 스스로 구조적으로 해결 · 호가창도") — 실전 결과로 갱신하는 차선·매매법별 기대수익(베이즈 사후)과
     지금 매수 크기(분수 켈리 · 음수면 ×0.1 학습 크기) · 호가창 판단(체결 보호 · 알파 근거 n/60). 자료 = /api/perf-gate · /api/orderbook-ai (둘 다 공용 사본 1분) · 5분마다 · 화면에 보일 때만. */
  var fx = { pg: null, ob: null, am: null, at: 0, busy: false };   // [V33.907] am = /api/ai-mode krRisk(위험 관문)
  function fxLoad() {
    if (fx.busy || (Date.now() - fx.at < 300000 && fx.pg)) return;
    fx.busy = true; fx.at = Date.now();
    Promise.all([fetch('/api/perf-gate').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
                 fetch('/api/orderbook-ai').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
                 fetch('/api/ai-mode').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })])
      .then(function (a) { fx.pg = a[0]; fx.ob = a[1]; fx.am = a[2]; fx.busy = false; var el = root && root.querySelector('.k-selffix'); if (el && data) { var t = document.createElement('div'); t.innerHTML = selfFix(mkSel); if (t.firstElementChild) el.parentNode.replaceChild(t.firstElementChild, el); } })
      .catch(function () { fx.busy = false; });
  }
  var FX_LANE = { core: '정식', probe: '시험', inv: '인버스', pb: '매매법' }, FX_TAG = { 'AI-Q': 'OMNI-Q', AI: 'AI', RULE: '규칙', INV: '인버스', PANIC: '공황', SURGE: '급등', 'AI-SCALP': 'AI 단타', SROUTE: '매매법' }, FX_ST = { TREND: '추세', SCALP: '단타', SNAP: '스냅', HEDGE: '헤지', 'CM-SWING': '스윙' };
  function fxName(k) {
    var p = k.split(':'), lane = FX_LANE[p[1]] || p[1];
    if (p[1] === 'pb') return '매매법 · ' + nm(p.slice(2).join(':'));
    return lane + (p[2] ? ' · ' + (FX_TAG[p[2]] || p[2]) : '') + (p[3] ? ' ' + (FX_ST[p[3]] || p[3]) : '');
  }
  // 베이즈 크기가 실제로 걸리는 곳: 시험·인버스·매매법 차선 + 정식 OMNI-Q·매매법 라우트(executeBuy) — 그 밖은 참고 수치
  function fxApplied(k) { var p = k.split(':'); return p[1] !== 'core' || p[2] === 'AI-Q' || p[2] === 'SROUTE'; }
  function selfFix(mk) {
    try { if (rootVis) fxLoad(); } catch (e) {}
    var h = '<section class="k-panel k-selffix"><div class="k-h"><b>AI 자기 교정</b><small>실전 결과로 기대수익을 갱신해 크기를 스스로 조절 · 멈추지 않고 학습 크기(×0.1)로 계속</small></div>';
    var L = (fx.pg && fx.pg.lanes) || {}, ks = Object.keys(L).filter(function (k) { return k.indexOf(mk + ':') === 0 && L[k].post && L[k].post.n > 0; });
    ks.sort(function (a, b) { return (L[b].post.n - L[a].post.n) || (a < b ? -1 : 1); });
    if (!fx.pg) h += '<div class="k-empty" style="padding:4px 0">불러오는 중…</div>';
    else if (!ks.length) h += '<div class="k-empty" style="padding:4px 0">이 시장은 아직 실전 표본이 없습니다.</div>';
    else h += '<table><thead><tr><th>차선 · 매매법</th><th class="num">표본</th><th class="num">기대 수익/건</th><th class="num">이길 확률</th><th class="num">지금 크기</th></tr></thead><tbody>' +
      ks.slice(0, 8).map(function (k) { var q = L[k].post, km = q.kellyMult;
        return '<tr><td>' + esc(fxName(k)) + '</td><td class="num">' + q.n + '</td><td class="num ' + cls(q.mu) + '">' + (q.mu >= 0 ? '+' : '') + Number(q.mu).toFixed(2) + '% <small style="opacity:.6">±' + Number(q.sd).toFixed(2) + '</small></td><td class="num">' + Math.round((q.pPos || 0) * 100) + '%</td><td class="num">' + (fxApplied(k) ? '<b class="' + (km >= .9 ? 'pos' : km <= .1001 ? 'neg' : '') + '">×' + Number(km).toFixed(2) + '</b>' : '<span style="opacity:.55" title="이 차선은 베이즈 크기를 적용하지 않습니다(참고 수치)">참고 ×' + Number(km).toFixed(2) + '</span>') + '</td></tr>'; }).join('') + '</tbody></table>';
    var ev = fx.ob && fx.ob.ev && fx.ob.ev[mk], rc = ((fx.ob && fx.ob.recent) || []).filter(function (r) { return r.mkt === mk; });
    var cnt = {}; rc.forEach(function (r) { cnt[r.act || 'ok'] = (cnt[r.act || 'ok'] || 0) + 1; });
    var minN = (fx.ob && fx.ob.ev && fx.ob.ev.rule && fx.ob.ev.rule.minN) || 60;
    h += '<div class="k-row" style="margin-top:8px"><span>호가창</span><span>체결 보호 켜짐(호가 간격·쫓아 사기·잔량) · 최근 ' + rc.length + '건' + (rc.length ? ' — ' + Object.keys(cnt).map(function (k) { return ({ ok: '그대로', shrink: '수량 줄임', exempt: '면제', neutral: '자료 이상' })[k] + ' ' + cnt[k]; }).join(' · ') : '') + '</span></div>' +
      '<div class="k-row"><span>호가 알파</span><span>' + (ev ? (ev.live ? '<b class="pos">켜짐</b> · 잔량 쏠림으로 크기 ×0.70~×1.15' : '기록만(그늘) · 결과 붙은 표본 ' + (ev.n || 0) + '/' + minN + ' — 통계로 맞으면 자동으로 켜짐') : '—') + '</span></div>';
    h += riskLine(mk);
    return h + '</section>';
  }
  /* [V33.907] 위험 관문 한 줄 — 한국 회전 상한(30일 매수 ÷ 자본) · ATR 갭 크기 예산 · 자투리 문턱 · 한국 장 시작 손절 대기. 자료 = /api/ai-mode krRisk */
  function riskLine(mk) {
    var r = fx.am && fx.am.krRisk; if (!r) return '';
    var won = mk === 'kr', money = function (v) { return v == null ? '—' : (won ? '₩' : '$') + Number(v).toLocaleString(); };
    var parts = [];
    if (won && r.krTurnover) { var t = r.krTurnover; parts.push('30일 회전 <b class="' + (t.blocked ? 'neg' : '') + '">' + (t.ratio != null ? t.ratio.toFixed(1) : '—') + '배</b> / 상한 ' + t.x + '배' + (t.blocked ? ' — <b class="neg">한국 신규 매수 멈춤</b>' : ' — 열림')); }
    if (r.atrGap) parts.push('갭 손실 예산 ' + money(r.atrGap.budget && r.atrGap.budget[mk]) + '(' + r.atrGap.atrMult + '×ATR)');
    if (r.stub) parts.push('자투리 문턱 ' + money(r.stub.min && r.stub.min[mk]) + ' 미만 정리');
    if (won) parts.push('장 시작 ' + r.openGraceMin + '분 손절 대기');
    if (r.gatesOpen) parts.unshift('<b class="neg">성적 관문 열림</b>(12/4 · 실전 데이터 수집 · 손절·노출 상한은 유지)');
    return '<div class="k-row"><span>위험 관문</span><span>' + parts.join(' · ') + '</span></div>';
  }
  function live(j) {
    var open = j.open || [], rec = j.recent || [], ex = j.exits || [];
    var h = '<section class="k-panel"><div class="k-h"><b>실전 기록</b><small>보유 ' + open.length + ' · 최근 매수 ' + rec.length + ' · 청산 ' + ex.length + '</small></div><div class="k-body k-scroll">';
    if (!open.length && !rec.length && !ex.length) return h + '<div class="k-empty" style="padding:4px 0">아직 매매법 AI 거래가 없습니다 — 검증을 통과한 시장에서만 삽니다.</div></div></section>';
    if (open.length) h += '<table><thead><tr><th>보유</th><th>매매법</th><th class="num">진입가</th><th class="num">손절</th><th>진입</th></tr></thead><tbody>' + open.map(function (p) {
      var s = p.sr || {}; return '<tr><td>' + esc(p.symbol) + '</td><td>' + esc(nm(s.sid)) + (s.primary ? ' ★' : '') + '</td><td class="num">' + Number(p.avg).toLocaleString() + '</td><td class="num">−' + (s.stop || '—') + '%</td><td>' + esc(ago(p.opened)) + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (ex.length) h += '<table style="margin-top:8px"><thead><tr><th>청산</th><th>종목</th><th class="num">손익</th><th>사유</th></tr></thead><tbody>' + ex.map(function (t) {
      return '<tr><td>' + esc(ago(t.ts)) + '</td><td>' + esc(t.symbol) + '</td><td class="num ' + cls(t.pnl_pct) + '">' + pct(t.pnl_pct) + '</td><td>' + esc(String(t.reason || '').slice(0, 50)) + '</td></tr>';
    }).join('') + '</tbody></table>';
    return h + '</div></section>';
  }
  /* [V33.968] ★통합 AI 운용 현황★(사용자 12/13 "AI 작동원리 UI·글귀를 신규 AI 에 맞게") — 시장마다 지금 실제로 사고파는 엔진과 UNIFIED-Q 관문을 한 표로.
     값은 /api/unified-q(swrJson 10분) 그대로 · 엔진 이름은 코드에 실제로 연결된 것만(지어내지 않는다). */
  var UQS = null, UQS_AT = 0;
  function uqPull() { if (Date.now() - UQS_AT < 600000) return; UQS_AT = Date.now();
    fetch('/api/unified-q').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.markets) { UQS = j; if (root && data) render(); } }).catch(function () {}); }
  var UQ_ENG = {   // [V33.976] UNIFIED-Q 는 이제 종합 판단 AI 의 1층 입력(머리 점수 → 메타 학습기)
    us: ['종합 판단 AI 1층 입력 → 실전', '통과 머리 점수가 메타 학습기로 들어가 순위·비중을 정한다(단독 거르기 아님)'],
    kr: ['종합 판단 AI 1층 입력 → 실전', '통과 머리 점수가 메타 학습기로 들어가 순위·비중을 정한다(단독 거르기 아님)'],
    jp: ['종합 판단 AI 1층 입력 → 그림자', '종합 판단은 목록만 기록 · 아시아 엔진은 통과 머리로 하위 절반 제외'],
    cn: ['종합 판단 AI 1층 입력 → 실전', '주간 교체 매수 목록의 입력 · T+1·로트 100·호가 확인 그대로'],
    alt: ['대체 슬리브(원자재·미국채·한국채) 규칙', '통합 모델이 아직 어느 머리도 관문을 못 넘어 기록만(넘으면 하위 절반 거르기가 자동으로 켜짐)']
  }, UQ_NM = { us: '🇺🇸 미국', kr: '🇰🇷 한국', jp: '🇯🇵 일본', cn: '🇨🇳 중국', alt: '채권·원자재' }, UQ_HD = [['h5', '단기 5일'], ['h20', '20일'], ['h60', '장기 60일']];
  function uqPanel() {
    uqPull();
    var m = (UQS && UQS.markets) || {}, pc = function (v) { return v == null ? '—' : (v * 100).toFixed(1) + '%'; };
    var rows = ['us', 'kr', 'jp', 'cn', 'alt'].map(function (k) { var g = (m[k] && m[k].gate) || {}, on = !!g.speak;
      var G = (m[k] && m[k].gates) || { h5: g }, sp = UQ_HD.filter(function (h) { return G[h[0]] && G[h[0]].speak; }); on = sp.length > 0;
      var hs = UQ_HD.map(function (h) { var x = G[h[0]]; return x ? '<i class="' + (x.speak ? 'ok' : '') + '">' + h[1] + ' ' + (x.speak ? '✓' : '✗') + ' <em>하한 ' + pc(x.lb) + ' · ' + (x.yrs ? x.yrsPos + '/' + x.yrs + '년' : '—') + '</em></i>' : ''; }).join('');
      return '<div class="uqr' + (on ? ' on' : '') + '"><b>' + UQ_NM[k] + '</b><span class="e">' + esc(UQ_ENG[k][0]) + '<small>' + esc(UQ_ENG[k][1]) + '</small></span>' +
        '<span class="g">' + (m[k] ? hs : '—') + '</span><span class="s">' + (on ? '통과 · ' + sp.slice().sort(function (a, b) { return (+(G[b[0]].lb) || 0) - (+(G[a[0]].lb) || 0); })[0][1] + ' 사용' + (sp.length > 1 ? '<small>통과 ' + sp.map(function (h) { return h[1]; }).join('·') + ' 중 하한 최고</small>' : '') : '기록만') + '</span></div>'; }).join('');
    return '<section class="k-panel k-uq"><div class="k-h"><b>' + L('1층 · UNIFIED-Q 머리별 관문', 'Layer 1 · UNIFIED-Q gates by head') + '</b><small>' + (UQS && UQS.trainedAt ? '학습 ' + new Date(UQS.trainedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '불러오는 중') + '</small></div>' +
      '<p class="uq-lead">미국·한국·일본·중국 주식과 채권·원자재를 한 번에 배운 순위 모델이 시장마다 같은 날 순위를 냅니다(워커 CPU 0). 머리는 단기 5일 · 20일 · 장기 60일 셋이고, 표본 밖 관문(상위 10% 승률 하한 &gt; 50% · 연도 75% 이상 비용 뺀 초과 &gt; 0 · 씨앗 3개 평균)을 넘은 머리만 실제 매수에 씁니다. 학습은 이 서비스 밖(학습 컨테이너)에서 하고 동결한 모델로 매일 채점합니다. 모든 매수는 알라딘식 리스크 엔진(종목 15% · 섹터 35% 집중 한도 · VaR)을 거칩니다.</p>' +
      (UQS && UQS.markets ? '<p class="uq-lead" style="padding-top:0">채점 범위(시장별 종목 수): ' + ['us', 'kr', 'jp', 'cn', 'alt'].filter(function (k) { return m[k]; }).map(function (k) { return UQ_NM[k] + ' ' + m[k].n; }).join(' · ') + ' — 범위 밖 종목은 거르기 없이 종전 엔진 판단(전 종목으로 넓히는 학습 진행 중)</p>' : '') +
      '<div class="uq-t"><div class="uqr hd"><b>시장</b><span class="e">매수 엔진</span><span class="g">통합 모델 관문(머리별 · 씨앗 3개 평균)</span><span class="s">상태</span></div>' + rows + '</div></section>';
  }
  /* [V33.976] ★AI 작동원리 = 종합 판단 AI(스택 3층) 구조★ — 사용자 12/14 "실전 전환하고 작동원리 창 다시 디자인 · 영어버전도".
     한·영 문장을 여기서 직접 고른다(사전 번역으로 섞이지 않게). 값: /api/uq-composite(10분 swrJson) · /api/uq-composite-pb(1시간) · /api/unified-q.
     백테스트 표는 학습 컨테이너 보고(2020-01~2026-12 표본 밖 · 비용·로트·중국 T+1) 그대로 — 지어내지 않는다. */
  function EN() { try { return !!(window.luxLang && window.luxLang.get && window.luxLang.get() === 'en'); } catch (e) { return false; } }
  function L(ko, en) { return EN() ? en : ko; }
  var CPS = null, CPS_AT = 0, CPB = null, CPB_AT = 0;
  /* [V33.988] 공개 사본(CDN · 워커 안 깸)을 먼저 — 채점 직후 바로 새 값. /api/uq-composite 는 swr 사본이 몇 시간 옛 채점을 줄 때가 있었다(12-24 실측: 사본 12-24 · API 12-23 16:04 판). 실패하면 API. */
  function pubGet(k, api) { return fetch((window.LUX_PUB_BASE || (location.protocol + '//data.' + location.hostname.replace(/^www\./, ''))) + '/pub/f/' + k + '.js', { mode: 'cors', credentials: 'omit', cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); })['catch'](function () { return fetch(api).then(function (r) { return r.ok ? r.json() : null; }); }); }
  function compPull() {
    if (Date.now() - CPS_AT > 600000) { CPS_AT = Date.now(); pubGet('uq_comp', '/api/uq-composite').then(function (j) { if (j && j.markets && Object.keys(j.markets).length) { CPS = j; if (root && data) render(); } else CPS_AT = Date.now() - 540000; }).catch(function () { CPS_AT = Date.now() - 540000; }); }   // [V33.978] 빈 응답이면 1분 뒤 다시(종전: 10분·1시간 동안 '불러오는 중')
    if (Date.now() - CPB_AT > 3600000) { CPB_AT = Date.now(); pubGet('uq_pb', '/api/uq-composite-pb').then(function (j) { if (j && j.pb && Object.keys(j.pb).length) { CPB = j; if (root && data) render(); } else CPB_AT = Date.now() - 3540000; }).catch(function () { CPB_AT = Date.now() - 3540000; }); }
  }
  var CMK = ['us', 'kr', 'cn', 'jp', 'alt'];
  function cmName(k) { return { us: L('🇺🇸 미국', '🇺🇸 US'), kr: L('🇰🇷 한국', '🇰🇷 Korea'), cn: L('🇨🇳 중국', '🇨🇳 China'), jp: L('🇯🇵 일본', '🇯🇵 Japan'), alt: L('채권·원자재', 'Bonds & commodities') }[k]; }
  function cmPol(p) { return p === 'switch' ? ['live', L('실전', 'LIVE')] : p === 'shadow' ? ['shadow', L('그림자', 'SHADOW')] : ['keep', L('현행 유지', 'UNCHANGED')]; }
  var BT = {   // CAGR % / 샤프 / MDD % — 현행 근사 · 종합 판단(동일가중) · 종합 판단 + 위험층 v2 · 지수
    us: [[15.3, 1.09, -21], [35.7, 0.98, -56], [27.8, 1.18, -30], [12.0, 0.66, null], 'v2'],
    kr: [[7.9, 0.87, -20], [51.7, 1.38, -50], [36.2, 1.40, -27], [14.1, 0.60, null], 'v2'],
    cn: [[9.0, 0.49, -40], [28.5, 1.14, -32], [18.8, 0.99, -20], [2.7, 0.25, null], 'eq'],
    jp: [[20.9, 0.95, -33], [32.0, 1.26, -36], [20.4, 1.09, -24], [14.8, 0.70, null], 'shadow'],
    alt: [[4.8, 1.00, -11], [2.4, 0.22, -44], [1.4, 0.17, -26], [4.2, null, null], 'keep']
  };
  /* [V33.993] 처음 보는 종목 검증(12-27) — 같은 모델·위험층·기간, 개발에 안 쓴 종목 두 묶음의 연복리 %. 미·한은 원래 종목보다 크게 낮다 → 높은 수치만 보여 주지 않는다. */
  /* [V33.1007] 독립 평가(12-27 · trainer/research/blind): 같은 종목 명단을 고르게 샀을 때 연복리 % · 매달 그때의 대형주 명단으로 다시 배우고 쟀을 때 명단 평균 대비 연 %p(t) */
  var BTE = { us: [22.5, 2.9, 0.5], kr: [30.6, 4.2, 0.8], cn: [18.2, 10.3, 1.5], jp: [24.2, 9.2, 1.4] };
  var BTU = { us: [13.1, 17.0], kr: [7.6, 21.2], cn: [30.2, 34.8], jp: [16.1, 27.4] };
  /* [V33.979] 고급 디자인 — 위 띠(실전 상태·핵심 숫자) · 1~3층 번호 카드 · 판단 흐름 레일 · 시장 카드 순위 막대 · 백테스트 막대 비교 */
  function kh(kick, title, sub) { return '<div class="kx-h"><div><span class="kx-kick">' + kick + '</span><h3>' + title + '</h3></div>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function compRibbon(M, live, heads) {
    var nb = 0; live.forEach(function (k) { nb += (M[k].buy || []).length; });
    var day = live.length ? M[live[0]].day : null, nd = 0; for (var k in M) nd = Math.max(nd, M[k].news_days || 0);
    var kp = function (lab, val, sub) { return '<div class="kx-kpi"><span>' + lab + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
    return '<div class="kx-rib"><div class="kx-st"><i class="kx-dot' + (live.length ? ' on' : '') + '"></i><b>' + (live.length ? L('실전 운용 중', 'LIVE') : L('채점 대기', 'STANDBY')) + '</b><span>composite-v1' + (day ? ' · ' + esc(L('채점 ', 'scored ') + day) : '') + '</span></div>' +
      '<div class="kx-kpis">' + kp(L('실전 시장', 'Live markets'), live.length + '<em>/5</em>', esc(live.map(function (k) { return cmName(k).split(' ').pop(); }).join(' · ') || '—')) +
        kp(L('1층 통과 머리', 'L1 heads passing'), heads, 'UNIFIED-Q') +
        kp(L('담을 종목', 'Target names'), nb, L('실전 시장 합계', 'across live markets')) +
        kp(L('교체 주기', 'Rotation'), '6.5<em>' + L('일', 'd') + '</em>', L('재난 손절 −15%', 'disaster stop −15%')) +
        kp(L('뉴스 이력', 'News history'), nd + '<em>/250</em>', L('250일 전 가중 0', 'weight 0 until 250')) + '</div></div>';
  }
  /* [V33.1003] 미·한 = AI 주식 + 지수 ETF(합 100%) · 중국 = 노출 배수 */
  function cmPolOf(k) { return k === 'us' || k === 'kr' ? (CPS && CPS.pol && CPS.pol[k]) || (k === 'kr' ? { ai: .7936, etf: .2064 } : { ai: .7653, etf: .2347 }) : null; }
  function cmExpo(k, m) { var p = cmPolOf(k); return p ? 'AI ' + Math.round(p.ai * 100) + '% · ETF ' + Math.round(p.etf * 100) + '%' : L('노출 ×', 'exposure ×') + m.exposure; }
  function compHero() {
    compPull();
    var M = (CPS && CPS.markets) || {}, live = CMK.filter(function (k) { return M[k] && M[k].policy === 'switch'; });
    var U = (UQS && UQS.markets) || {}, heads = 0; for (var k in U) { var G = U[k].gates || {}; for (var h in G) if (G[h] && G[h].speak) heads++; }
    var exp = live.map(function (k) { var p = cmPolOf(k); return cmName(k).split(' ').pop() + ' ' + Math.round((p ? p.ai : M[k].exposure) * 100); }).join(' · ') || '—';
    orbitLv = { n: 0, f: Math.min(12, heads), c: live.length, a: 0 };
    var card = function (no, lab, val, unit, sub, cls) { return '<div class="ko-k kx-k' + (cls ? ' ' + cls : '') + '"><span class="kx-no">' + no + '</span><span class="k-lab">' + lab + '</span><dd>' + val + (unit ? '<em>' + unit + '</em>' : '') + '</dd><small>' + sub + '</small></div>'; };
    var day = live.length ? M[live[0]].day : null;
    return '<section class="k-panel k-orbit k-comp kx-hero">' + compRibbon(M, live, heads) +
      '<div class="ko-side">' + card('01', 'LAYER 1 · ' + L('입력', 'INPUTS'), heads, L('머리', 'heads'), L('UNIFIED-Q 통과 머리 + OMNI-Q 대용', 'UNIFIED-Q passing heads + OMNI-Q proxy'), heads ? 'on' : '') +
        card('02', 'LAYER 2 · ' + L('메타', 'META'), '3', L('씨앗', 'seeds'), L('메타 학습기 → 순위·승률·기대 초과', 'meta learner → rank · win prob · expected excess')) + '</div>' +
      '<div class="ko-c"><div class="ko-slot"></div><div class="ko-core"><span class="k-lab">COMPOSITE · ' + L('종합 판단 AI', 'STACKED AI') + '</span><strong>' +
        esc(live.length ? L(live.map(function (k) { return cmName(k).split(' ').pop(); }).join('·') + ' 실전', live.map(function (k) { return cmName(k).split(' ').pop(); }).join(' · ') + ' live') : L('채점 대기', 'Awaiting scores')) + '</strong></div></div>' +
      '<div class="ko-side">' + card('03', 'LAYER 3 · ' + L('위험층', 'RISK'), '15', '%', L('종목 상한 · 낙폭 −15% ×0.5', 'per-name cap · −15% drawdown ×0.5')) +
        card('04', 'EXPOSURE · ' + L('AI 주식 비중', 'AI STOCKS'), live.length ? Math.round(100 * live.reduce(function (a, k) { var p = cmPolOf(k); return a + (p ? p.ai : (+M[k].exposure || 0)); }, 0) / live.length) : '—', live.length ? '%' : '', esc(exp), live.length ? 'on' : '') + '</div>' +
      '<p class="ko-why">' + esc(L('고르는 방법과 성적은 03 AI 성능 탭에 있습니다.', 'How it picks and how it performs: see tab 03.')) +
        (day ? ' <em>' + esc(L('채점일 ', 'Scored ') + day) + '</em>' : '') + '</p><div class="ko-dslot"></div></section>';
  }
  function compFlow() {
    var M = (CPS && CPS.markets) || {}, nd = 0; for (var k in M) nd = Math.max(nd, M[k].news_days || 0);
    var box = function (no, tag, title, items, cls) { return '<div class="kcf-b ' + (cls || '') + '"><div class="kcf-t"><span class="kcf-n">' + no + '</span><span class="k-lab">' + tag + '</span></div><b>' + title + '</b><ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>'; };
    return '<section class="k-panel k-cflow">' + kh('DECISION FLOW', L('판단 흐름 · 3층 스택', 'Decision flow · 3-layer stack'), L('채점 = GitHub Actions(워커 CPU 0) · 매일 장 마감 뒤', 'Scoring = GitHub Actions (worker CPU 0) · daily after the close')) + '<div class="kcf">' +
      box('01', 'LAYER 1', L('입력 모델', 'Input models'), [
        L('UNIFIED-Q — 미·한·일·중·채권·원자재 통합 LightGBM · 머리 5일·20일·60일', 'UNIFIED-Q — one LightGBM across US/KR/JP/CN/bonds/commodities · 5/20/60-day heads'),
        L('OMNI-Q 대용 — 일봉 팩터 261개(qlib158 · academic · alpha101) LightGBM', 'OMNI-Q proxy — LightGBM on 261 daily factors (qlib158 · academic · alpha101)'),
        L('매매법 55종 — 발화·국면별 성적은 설명·청산 근거(메타 가중 0: 표본 밖 기여 없음)', '55 playbooks — fires and per-regime stats for explanation and exits (meta weight 0: no out-of-sample gain)'),
        L('뉴스 감성 — 매일 채점·축적 중 · 이력 ' + nd + '/250일 전까지 가중 0', 'News sentiment — scored and stored daily · weight 0 until 250 days of history (' + nd + ' now)')]) +
      '<i class="kcf-a" aria-hidden="true"></i>' +
      box('02', 'LAYER 2', L('메타 학습기', 'Meta learner'), [
        L('씨앗 3개 LightGBM 평균 · 시장 안 순위 q', '3-seed LightGBM average · within-market rank q'),
        L('보정표 → 승률 p(초과 > 0) · 기대 5일 초과 e5', 'Calibration → win probability p(excess > 0) · expected 5-day excess e5'),
        L('위험조정 = e5 ÷ 20일 변동성', 'Risk-adjusted = e5 ÷ 20-day volatility')]) +
      '<i class="kcf-a" aria-hidden="true"></i>' +
      box('03', 'LAYER 3', L('위험층 v2', 'Risk layer v2'), [
        L('상위 K(미 15 · 한·중 12) 동일 비중 · 종목 15% 상한', 'Top K (US 15 · KR/CN 12) equal weight · 15% per-name cap'),
        L('미·한 AI 주식 : 지수 ETF 비중을 매일 새로 계산(고정 비율 없음)', 'US/KR: AI stocks vs index ETF mix recomputed daily (no fixed split)'),
        L('계좌 낙폭 −15% → ×0.5 · −7.5% 회복 시 해제', 'Account drawdown −15% → ×0.5 · released above −7.5%'),
        L('알라딘식 리스크 엔진 · 섹터 35% · 호가 확인은 그대로', 'Aladdin-style risk engine · 35% sector cap · order-book check kept')]) +
      '<i class="kcf-a" aria-hidden="true"></i>' +
      box('04', 'EXECUTION', L('실행', 'Execution'), [
        L('정규장 시작 10분 뒤 매수 · 6.5일마다 교체·비중 맞춤', 'Buys 10 min after the open · rotates and resizes every 6.5 days'),
        L('유지 띠: 순위 q ≥ 1 − 2K/N 이면 보유', 'Keep band: hold while rank q ≥ 1 − 2K/N'),
        L('재난 손절 −15% · 미·한 신규 매수는 이 경로만', 'Disaster stop −15% · the only new-buy path in US/KR')], 'ex') +
      '</div></section>';
  }
  function compMarkets() {
    var M = (CPS && CPS.markets) || {};
    var cards = CMK.map(function (k) {
      var m = M[k], pl = cmPol(m ? m.policy : (k === 'jp' ? 'shadow' : k === 'alt' ? 'keep_current' : 'switch'));
      var top = m && m.buy ? m.buy.slice(0, 5) : [];
      var eMx = top.reduce(function (a, b) { return Math.max(a, +b.e5 || 0); }, 0) || 1;
      var rows = top.map(function (b, i) { return '<li><span class="kcm-i">' + (i + 1) + '</span><span class="kcm-s" title="' + esc(b.s) + ' · ' + L('순위 상위 ', 'rank top ') + Math.max(1, Math.round((1 - b.q) * 100)) + '%">' + esc(String(b.s).replace(/\.(KS|KQ|SS|SZ|T)$/, '')) + '</span><span class="kcm-bar"><i style="width:' + Math.max(4, Math.min(100, Math.round(100 * Math.max(0, +b.e5 || 0) / eMx))) + '%"></i></span><span class="num">' + Math.round(b.p * 100) + '%</span><span class="num ' + cls(b.e5) + '">' + pct(b.e5) + '</span><span class="num kcm-w">' + ((cmPolOf(k) ? Math.min(.15, cmPolOf(k).ai / m.buy.length) : b.w) * 100).toFixed(1) + '%</span></li>'; }).join('');
      return '<div class="kcm-c ' + pl[0] + '"><div class="kcm-h"><b>' + cmName(k) + '</b><span class="kcm-p"><i></i>' + pl[1] + '</span></div>' +
        '<div class="kcm-m">' + (m ? esc(L('채점 ', 'Scored ') + m.day + ' · ' + cmExpo(k, m) + (m.bear ? L(' · 지수 200일선 아래', ' · index below 200-day') : '') + ' · ' + m.n + L('종목', ' symbols')) : esc(L('채점 대기', 'Awaiting scores'))) + '</div>' +
        (rows ? '<div class="kcm-th"><span>#</span><span>' + L('상위 종목', 'Top picks') + '</span><span>' + L('기대 강도', 'Strength') + '</span><span class="num">' + L('승률', 'Win') + '</span><span class="num">e5</span><span class="num">' + L('비중', 'Wt') + '</span></div><ol class="kcm-l">' + rows + '</ol>' : '') +
        '<small class="kcm-n">' + esc(k === 'jp' ? L('표본 밖 t 1.0 — 전환 기준 미달 · 12/15 개선안 17종 재검증(2024–26 보류 구간) 모두 미달 · 목록만 기록', 'Out-of-sample t 1.0 — below the switch bar · 17 improvement variants re-tested 12/15 (2024–26 holdout) all failed · list only') : k === 'alt' ? L('스택 샤프 0.22 < 현행 1.00 — 12/15 추세·역변동성·현금 대체 등 12종 재검증도 현행 미달 · 종전 규칙 유지', 'Stack Sharpe 0.22 < current 1.00 — 12 variants (trend, inverse-vol, cash fallback) re-tested 12/15 also below current · previous rules kept') : k === 'cn' ? L('규칙 매수·−3%/+6%/7일 청산 대신 주간 교체 · T+1 · 로트 100', 'Weekly rotation replaces rule buys and −3%/+6%/7-day exits · T+1 · 100-share lots') : L('다른 신규 매수 차단 · 기존 보유는 각자 청산 규칙대로 정리', 'Other new buys blocked · existing holdings exit by their own rules')) + '</small></div>';
    }).join('');
    return '<section class="k-panel">' + kh('MARKETS', L('시장별 운용', 'By market'), L('막대 = 기대 5일 초과(시장 안 1위 대비) · 승률 = 보정된 P(5일 초과 > 0)', 'Bar = expected 5-day excess (vs the market\'s top pick) · Win = calibrated P(5-day excess > 0)')) + '<div class="kcm">' + cards + '</div></section>';
  }
  function compBT() {
    var f = function (x) { return x == null ? '—' : x; };
    var mx = 0; CMK.forEach(function (k) { BT[k].slice(0, 4).forEach(function (a) { if (a[0] > mx) mx = a[0]; }); });
    var lab = [L('현행 엔진(근사)', 'Current (approx.)'), L('종합 판단', 'Composite'), L('+ 위험층 v2', '+ Risk v2'), L('지수', 'Index')];
    var bar = function (a, i, hl) { return '<div class="kbt-r k' + i + (hl ? ' hl' : '') + '"><span class="kbt-l">' + lab[i] + '</span><span class="kbt-t"><i style="width:' + Math.max(2, Math.round(100 * Math.max(0, a[0]) / mx)) + '%"></i></span><b class="num">' + f(a[0]) + '%</b><small class="num">' + L('샤프 ', 'Sh ') + f(a[1]) + (a[2] != null ? ' · MDD ' + a[2] + '%' : '') + '</small></div>'; };
    var cards = CMK.map(function (k) { var b = BT[k]; return '<div class="kbt-c"><div class="kbt-h"><b>' + cmName(k) + '</b><span>' + (b[4] === 'v2' || b[4] === 'eq' ? L('실전 설정 강조', 'live setting highlighted') : b[4] === 'shadow' ? L('그림자', 'shadow') : L('현행 유지', 'unchanged')) + '</span></div>' + bar(b[0], 0) + bar(b[1], 1, b[4] === 'eq') + bar(b[2], 2, b[4] === 'v2') + bar(b[3], 3) + (BTE[k] ? '<div class="kbt-u"><span>' + L('같은 종목을 고르게 샀다면', 'Same stocks, equal weight') + '</span><b class="num">' + BTE[k][0].toFixed(1) + '%</b></div><div class="kbt-u"><span>' + L('당시 대형주 명단으로 다시 재면 평균보다', 'Re-tested on each month\'s own large caps, vs average') + '</span><b class="num">+' + BTE[k][1].toFixed(1) + L('%p', ' pp') + '</b></div>' : '') + (BTU[k] ? '<div class="kbt-u"><span>' + L('처음 보는 종목으로 재면', 'On stocks it had never seen') + '</span><b class="num">' + BTU[k].map(function (v) { return '<em' + (v < b[3][0] ? ' class="kbt-lo"' : '') + '>' + v.toFixed(1) + '%</em>'; }).join(' · ') + '</b></div>' : '') + '</div>'; }).join('');
    return '<section class="k-panel k-bt">' + kh('BACKTEST', L('표본 밖 백테스트 · 2020-01 ~ 2026-12', 'Out-of-sample backtest · 2020-01 to 2026-12'), L('비용·로트·중국 T+1 반영 · 연복리(막대) / 샤프 / 최대 낙폭', 'costs, lots and China T+1 included · CAGR (bar) / Sharpe / max drawdown')) + '<div class="kbt">' + cards + '</div>' +
      '<p class="bt-n" style="padding:0 16px 14px">' + esc(L('막대는 오늘의 대형주 명단으로 과거를 잰 값이라 실제보다 높습니다. 그래서 같은 종목을 고르게 산 수익, 매달 그때의 명단으로 다시 잰 차이를 함께 적었습니다. 이 차이도 네 시장 모두 아직 우연과 확실히 구별되지 않습니다. 개발에 쓰지 않은 종목 두 묶음으로 다시 재니 미국·한국 수익이 크게 낮아졌고, 한국은 한 묶음에서 지수에도 못 미쳤습니다. 오늘 상장된 종목만 써서 그 값도 높게 나올 수 있습니다. ', 'The bars overstate real performance because today\'s large caps were used to measure the past. So we also show the equal-weight return of the same stocks and the gap when each month\'s own list is used. That gap is not yet clearly distinguishable from chance in any market. Re-tested on two groups of stocks not used in development, US and Korea returns fell sharply, and Korea trailed the index in one group. Only stocks still listed today are included, so those figures may run high too. ') + L('강조 막대 = 실전에 쓰는 설정. 한국의 큰 이득은 2025년(+124%p)에 일부 기대고, 현행 엔진 수치는 근사치입니다. 재학습마다 5일 순위가 크게 바뀔 수 있어(같은 날 순위상관 일 0.19 · 중 0.22 · 미 0.64) 실전 성적을 계속 확인합니다.', 'Highlighted bar = the setting used live. Korea\'s large gain relies partly on 2025 (+124 pp), and current-engine numbers are approximations. 5-day ranks can shift a lot between retrains (same-day rank correlation JP 0.19 · CN 0.22 · US 0.64), so live results are monitored.')) + '</p></section>';
  }
  var pbMk = 'us';
  function pbBook() {
    var P = CPB && CPB.pb ? CPB.pb[pbMk] : null;
    var head = '<section class="k-panel k-pb"><div class="k-h"><b>' + L('매매법 도감 · 55종 성적', 'Playbook encyclopedia · 55 strategies') + '</b><div class="k-mkt">' + ['us', 'kr', 'cn', 'jp', 'alt'].map(function (m) { return '<button type="button" data-pbbook="' + m + '" aria-pressed="' + (m === pbMk) + '">' + m.toUpperCase() + '</button>'; }).join('') + '</div></div>';
    if (!P) return head + '<div class="k-empty">' + L('성적표 불러오는 중…', 'Loading stats…') + '</div></section>';
    var ids = {}; Object.keys(P).forEach(function (k) { ids[k.split('|')[0]] = 1; });
    var rows = Object.keys(ids).map(function (id) { var a = P[id + '|-1'] || {}, u = P[id + '|1'] || {}, d = P[id + '|0'] || {}; return { id: id, a: a, u: u, d: d }; })
      .filter(function (r) { return r.a.n > 0; }).sort(function (x, y) { return (y.a.t || 0) - (x.a.t || 0); });
    var c = function (x) { return x && x.n ? '<span class="' + cls(x.m) + '">' + pct(x.m) + '</span><small>t ' + (x.t != null ? x.t.toFixed(1) : '—') + '</small>' : '—'; };
    return head + '<p class="bt-n" style="padding:8px 14px 0">' + esc(L('비용 뺀 5일 시장 대비 초과(시점 안전 누적) · 날짜 묶음 t · 강세 = 지수 200일선 위. t ≥ 2 는 표본 밖에서도 의미 있는 신호입니다. 메타 학습기에 넣어도 성적이 오르지 않아 가중 0 — 설명과 청산 근거로만 씁니다.', '5-day excess vs the market after costs (point-in-time cumulative) · date-clustered t · Bull = index above its 200-day line. t ≥ 2 is meaningful out of sample. Adding them to the meta learner did not help, so their weight is 0 — used only to explain and support exits.')) + '</p>' +
      '<div class="k-body k-scroll" style="max-height:420px"><table><thead><tr><th>' + L('매매법', 'Playbook') + '</th><th class="num">n</th><th class="num">' + L('전체', 'All') + '</th><th class="num">' + L('강세', 'Bull') + '</th><th class="num">' + L('약세', 'Bear') + '</th><th class="num">' + L('승률', 'Hit') + '</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr' + (Math.abs(r.a.t || 0) >= 2 ? ' class="sig"' : '') + '><td>' + esc(EN() ? r.id : nm(r.id)) + (EN() || nm(r.id) === r.id ? '' : '<small>' + esc(r.id) + '</small>') + '</td><td class="num">' + r.a.n.toLocaleString() + '</td><td class="num">' + c(r.a) + '</td><td class="num">' + c(r.u) + '</td><td class="num">' + c(r.d) + '</td><td class="num">' + (r.a.hr != null ? Math.round(r.a.hr * 100) + '%' : '—') + '</td></tr>'; }).join('') +
      '</tbody></table></div></section>';
  }
  function render() {
    if (!root || !data) return;
    lastDraw = Date.now();
    var j = data;
    if (!mkSel) { var lu = (j.live || {}).us, lk = (j.live || {}).kr; mkSel = (lk && (!lu || lk.ts > lu.ts)) ? 'kr' : 'us'; }
    var keepX = {}; root.querySelectorAll('.k-strip').forEach(function (s, i) { keepX[i] = s.scrollLeft; });
    root.innerHTML = '<div class="pbo-op">' + compHero() + compFlow() + compMarkets() + '</div><div class="pbo-pf"><h3 class="pbo-t">' + L('자세한 검증 지표', 'Detailed validation') + '</h3>' + compBT() + uqPanel() + pbBook() + '</div>';   /* [V33.1002] 성능 지표(백테스트·관문·매매법 성적)는 03 AI 성능 탭에서만 보인다 */   // [V33.976] 종합 판단 AI 구조(옛 매매법 실시간 판정 칸은 미·한 신규 매수가 종합 판단으로 바뀌어 걷어냄)
    root.querySelectorAll('.k-strip').forEach(function (s, i) { if (keepX[i]) s.scrollLeft = keepX[i]; });
    try { orbitMount(); } catch (e) {}
  }
  /* [V33.614] 매매법 AI 가 한 시장이라도 주력이면 01 작동 화면에서 AI_PRIMARY(위원회) 화면을 걷어낸다(#page-nnviz.pb-primary · CSS) */
  function primaryMode(j) {
    var m = (j && j.markets) || {}, on = !!((m.us && m.us.primary) || (m.kr && m.kr.primary));
    var pg = document.getElementById('page-nnviz');
    if (pg) pg.classList.toggle('pb-primary', on);
    var t = document.getElementById('nnvHeadcopy');
    if (t) t.textContent = L('종합 판단 AI 가 UNIFIED-Q · OMNI-Q 대용 · 매매법 신호를 층으로 쌓아 종목마다 순위·승률·기대 초과를 내고, 위험층이 비중을 정해 미국·한국·중국에서 실제로 사고팝니다(일본 그림자 · 채권·원자재 현행).', 'The composite AI stacks UNIFIED-Q, an OMNI-Q proxy and playbook signals in layers to give every stock a rank, win probability and expected excess; a risk layer sets weights and it trades live in the US, Korea and China (Japan in shadow · bonds & commodities unchanged).');
  }
  /* [V33.691] ★빨리 보이게★ — ① 지난번 자료(localStorage)로 바로 그리고 ② 진행 중인 같은 요청(window.__pbFetchP · 10초 안)이 있으면 그것을 나눠 쓴다
     (종전: 01 화면 위 요약칸과 이 패널이 /api/playbook 을 동시에 두 번 받았다). 30초 주기 갱신은 새 요청. */
  var LSK = 'pbObs:last', lastTxt = '', lastDraw = 0;
  function load() {
    if (busy || !root) return;
    busy = true;
    if (!data) { try { var c = JSON.parse(localStorage.getItem(LSK) || 'null'); if (c && c.markets) { data = c; window.__pbState = window.__pbState || c; primaryMode(c); render(); } } catch (e) {} }
    var fresh = window.__pbFetchP && (Date.now() - (window.__pbFetchAt || 0)) < 10000;
    var pr = fresh ? window.__pbFetchP : fetch('/api/playbook', { cache: 'no-store' }).then(function (r) { return r.json(); });
    if (!fresh) { window.__pbFetchP = pr; window.__pbFetchAt = Date.now(); }
    pr.then(function (j) { var t = ''; try { t = JSON.stringify(j); } catch (e) {}
        if (t && t === lastTxt && data && Date.now() - lastDraw < 120000) return;   // [V33.860] 30초 갱신에 내용이 같으면 다시 그리지 않는다(폰 렉 · 패널 전체 innerHTML) — '몇 분 전' 글자는 2분마다 맞춘다
        lastTxt = t; data = j || {}; window.__pbState = data; primaryMode(data); render(); try { if (t.length < 300000) localStorage.setItem(LSK, t); } catch (e) {} })
      .catch(function () { if (root && !data) root.innerHTML = '<section class="k-panel"><div class="k-empty">매매법 AI 상태를 불러오지 못했습니다. 잠시 뒤 다시 시도합니다.</div></section>'; })
      .then(function () { busy = false; });
  }
  window.PlaybookObs = {
    mount: function (el) {
      if (!el) return false;
      if (!document.getElementById('pbObsCss')) { var st = document.createElement('style'); st.id = 'pbObsCss'; st.textContent = CSS; document.head.appendChild(st); }
      if (root !== el) {
        root = el;
        root.addEventListener('click', function (e) {
          var b = e.target.closest('[data-pbmk]'); if (b) { mkSel = b.getAttribute('data-pbmk'); symSel = null; render(); return; }
          var bb = e.target.closest('[data-pbbook]'); if (bb) { pbMk = bb.getAttribute('data-pbbook'); render(); return; }
          var c = e.target.closest('[data-pbsym]'); if (c) { symSel = c.getAttribute('data-pbsym'); pauseUntil = Date.now() + 30000; render(); }
        });
      }
      if (!root.innerHTML) root.innerHTML = '<section class="k-panel"><div class="k-empty">매매법 AI 상태 불러오는 중…</div></section>';
      load();
      if (!timer) timer = setInterval(function () { if (root && root.offsetParent !== null && !document.hidden) load(); }, 30000);
      if (!rot) rot = setInterval(advance, 4500);
      if (!rootIO && window.IntersectionObserver) { rootIO = new IntersectionObserver(function (es) { rootVis = es[es.length - 1].isIntersecting; }); rootIO.observe(root); }
      return true;
    },
    refresh: load
  };
})();
