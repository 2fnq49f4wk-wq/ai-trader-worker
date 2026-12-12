/* [V33.963] ★통합 모델 · UNIFIED-Q★ — 미·한·일·중 주식 + 채권·원자재를 한 번에 배운 순위 모델(GitHub Actions 학습 · 워커 CPU 0).
   데이터: /api/unified-q(워커가 PUB uq.js 요약을 swrJson 10분 캐시로 · 같은 출처) 그대로 — 값을 지어내지 않는다. */
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { cached, getJSON } from "../data";
import { ModelNet } from "./OmniStage";
import { omniqNet } from "../gl/netScenes";
import { type Tone, f1, n0, ago } from "../models";
import { Badge, Bars, Empty, Facts, Kpis, Section } from "./ui";

const MK: Record<string, string> = { us: "🇺🇸 미국", kr: "🇰🇷 한국", jp: "🇯🇵 일본", cn: "🇨🇳 중국", alt: "채권·원자재" };
const RC: Record<string, string> = { pool: "통합", sep: "시장 전용", ens: "통합+전용 평균" };
const LB: Record<string, string> = { y5: "5일 순위", yb: "5·20일 순위 평균", y20: "20일 순위" };
export function uqState(j: any): { label: string; tone: Tone } {
  const m = (j && j.markets) || {}, ks = Object.keys(m);
  if (!ks.length) return { label: "대기", tone: "idle" };
  return ks.some((k) => m[k].gate && m[k].gate.speak) ? { label: "발언", tone: "ok" } : { label: "섀도우", tone: "shade" };
}
const pc = (v: any) => (v == null || isNaN(+v) ? "—" : (+v * 100).toFixed(1) + "%");
export function Unified({ d, head }: { d: any; head: ReactNode }) {
  const m = (d && d.markets) || {}, ks = ["us", "kr", "jp", "cn", "alt"].filter((k) => m[k]);
  if (!ks.length) return <div>{head}<Empty>통합 모델 결과가 아직 올라오지 않았습니다.</Empty></div>;
  const speak = ks.filter((k) => m[k].gate && m[k].gate.speak);
  /* [V33.964] ★구체(인공신경망) — OMNI-Q 와 같은 그림★ · 실제 5일 머리 LightGBM 구조(피처·gain·분기·나무) /api/unified-q-struct */
  const [st, setSt] = useState<any>(() => cached("/api/unified-q-struct"));
  useEffect(() => { let on = true; getJSON("/api/unified-q-struct").then((j) => { if (on && j && j.feat) setSt(j); }).catch(() => {}); return () => { on = false; }; }, []);
  const net = useMemo(() => {
    if (!st || !st.feat) return null;
    const ad = { omniQ: { us: { featGroups: st.featGroups, featTop: st.featTop, nFeat: st.feat.length, view: {} } } };
    const HD = ["5일 순위", "5·20일 평균", "20일 순위"];
    return omniqNet(ad, "us", st, {
      heads: HD, out: "시장별 순위 → 관문 통과 시장 매수", outLabel: "매수",
      headRole: (k) => HD[k] + (k === 0 ? " — 관문을 재는 머리 · 통과 시장(" + (speak.map((x) => MK[x]).join(" · ") || "없음") + ")은 매수에 사용" : k === 1 ? " — 한국·일본 처방 라벨" : " — 20일 머리(기록 · 5그룹 모두 시장 전용보다 IC 높음)"),
      outRole: "그날 시장마다(미·한·일·중·채권·원자재) 순위 — 관문 ①② 를 넘은 시장은 하위 절반을 사지 않고 상위 10% 를 먼저 본다",
      head: "피처 " + st.feat.length + " → LightGBM 나무 " + (st.nTrees || "") + " → 머리 3 → 시장별 순위",
      note: "통합 5일 머리 실제 구조 · 바깥 구 = 피처 전부(이름·gain·분기 실제 값) · 안쪽 구 = 묶음(종목 순위·원값·국면·시장) · 도는 고리 = 실제 나무(분기 → 그 피처로 선)",
      grpDesc: "안쪽 구 — 종목 순위 · 종목 원값 · 매매법 신호 · 국면(금리·달러·유가·금·변동성) · 시장 원핫",
      headDesc: "가운데 고리 — 5일 · 5·20일 평균 · 20일 순위", outDesc: "시장별 순위 → 관문 통과 시장만 매수",
    });
  }, [st, speak.join(",")]);
  const ft = (d.featTop || []) as [string, number][], tot = ft.reduce((a, b) => a + (+b[1] || 0), 0) || 1;
  const rc = (k: string) => { const r = m[k].recipe5 || (d.recipe5 && d.recipe5[k]); return r ? (RC[r[0]] || r[0]) + " · " + (LB[r[1]] || r[1]) : "—"; };
  return (
    <div>
      {head}
      <div className="mt-4"><Kpis items={[
        { k: "매수에 쓰는 시장", v: speak.length ? speak.map((k) => MK[k]).join(" · ") : "없음", hint: "관문 ①② 통과 시장만 — 나머지는 기록만", tone: speak.length ? "ok" : "shade" },
        { k: "대상", v: n0(ks.reduce((a, k) => a + (+m[k].n || 0), 0)) + "종", hint: ks.map((k) => MK[k].replace(/^\S+ /, "") + " " + n0(m[k].n)).join(" · ") },
        { k: "학습", v: ago(d.trainedAt), hint: "GitHub Actions · 평일 매일 · 금요일 관문 재측정" },
        { k: "기준일", v: (m.cn || m[ks[0]]).day || "—", hint: "시장마다 마지막 거래일" },
      ]} /></div>
      <div className="mt-5">{net ? <ModelNet sc={net} name="UNIFIED-Q" /> : <Empty>구조는 다음 학습 회차부터 그립니다.</Empty>}</div>
      <Section title="시장별 관문(표본 밖 2020~ 연 단위 · 5일 머리)" aside="① 상위 10% 승률 95% 하한 > 50% · ② 연도 75% 이상 비용 뺀 초과 > 0">
        <div className="flex flex-col gap-2">
          {ks.map((k) => { const g = m[k].gate || {};
            return (
              <div key={k} className="grid grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))_auto] items-center gap-2 rounded-sm border border-line px-3 py-2 text-[12.5px]">
                <span className="font-semibold">{MK[k]}</span>
                <span className="text-right tabular-nums">승률 {pc(g.hit)}</span>
                <span className={"text-right tabular-nums " + (g.lb > 0.5 ? "text-ok" : "text-ink-3")}>하한 {pc(g.lb)}</span>
                <span className="text-right tabular-nums">t {f1(g.t, 2)}</span>
                <span className={"text-right tabular-nums " + (g.yrs && g.yrsPos >= 0.75 * g.yrs ? "text-ok" : "text-ink-3")}>{g.yrs ? g.yrsPos + "/" + g.yrs + "년" : "—"}</span>
                <Badge tone={g.speak ? "ok" : "shade"}>{g.speak ? "매수에 사용" : "기록만"}</Badge>
              </div>);
          })}
        </div>
      </Section>
      {ft.length > 0 && <Section title="많이 쓴 피처(통합 5일 머리)" aside="gain 비중 · 국면(금리·장단기·유가·달러·금) × 종목 베타가 주 신호">
        <Bars rows={ft.slice(0, 12).map(([n, v]) => ({ name: n, v: +(100 * (+v || 0) / tot).toFixed(2) }))} unit="%" max={Math.max(5, Math.ceil(100 * (+ft[0][1] || 0) / tot))} />
      </Section>}
      <Section title="시장별 처방 · 오늘 상위">
        <Facts rows={ks.map((k) => [MK[k] + " · " + rc(k), ((m[k].top || []) as any[]).slice(0, 8).map((t: any) => (Array.isArray(t) ? t[0] : t)).join(" · ") || "—"] as [string, ReactNode])} />
      </Section>
      <Facts rows={[
        ["역할", "관문을 넘은 시장(지금 " + (speak.map((k) => MK[k]).join(" · ") || "없음") + ")만 매수에 쓴다 — 중국·일본 = 아시아 AI 가 하위 절반을 사지 않고 상위 10% 를 먼저 · 채권·원자재 = 대체 슬리브가 하위 절반을 사지 않는다(원자재 선물은 같은 원자재 ETF 점수) · 미국·한국은 OMNI-Q·매매법 AI 가 더 강해 그대로(표본 밖 비교)"],
        ["입력", "종목 순위(모멘텀·반전·변동성·거래량·추세·52주 위치·자기 지수 대비 초과·베타 + 동물원 계열) · 매매법 AI 신호(도감 31종 최근 5일 발생·계열별 경과일 — 한국 전용 모델 제외) · 국면(지수 추세·변동성·VIX·10년 금리·장단기차·달러·자국 환율·유가·금·구리·신용·반도체) · 시장 원핫"],
        ["뺀 것", "뉴스·지정학 지수(GPR·EPU — 표본 밖 일관성 없음) · 종목 뉴스 문장(네이버·야후는 1~2년치뿐 — 오늘부터 날마다 쌓아 1년 뒤 표본 밖 시험) · 재무(시점 이력 없음 · 누수 위험)"],
        ["주의", "유니버스가 오늘 시총 상위(생존 편향) — 절대수익은 부풀려짐 · 모델끼리 비교는 같은 조건"],
      ]} />
    </div>);
}
