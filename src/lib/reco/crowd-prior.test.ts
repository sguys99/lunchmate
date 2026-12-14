// AC-REC-8, AC-REC-9 (T12.10, D-49): 사회 신호 사전값. 후기 3건 미만 C에만, crowdMap 켜짐일 때만, 상한 고정.
import { describe, expect, it } from "vitest";
import { CROWD_PRIOR_MAX, NEUTRAL } from "./constants";
import { seededRng } from "./pick-one";
import { recommend } from "./recommend";
import { crowdLevel, makeScoreContext, scoreCandidate } from "./score";
import {
  BASE_SETTINGS,
  EMPTY_HISTORY,
  NOW,
  makeCandidate,
  makeInput,
  manyCandidates,
} from "./test-fixtures";
import type { Candidate } from "./types";
import { ALGO_VERSION, ALGO_VERSION_CROWD } from "./version";

const ON = { ...BASE_SETTINGS, crowdPrior: true };
const ctxOn = makeScoreContext(ON, EMPTY_HISTORY, NOW);
const ctxOff = makeScoreContext(BASE_SETTINGS, EMPTY_HISTORY, NOW);

/** 후보 전체에 신호를 붙인다(id 숫자만큼 다르게) */
const withSignals = (cs: Candidate[], over: Partial<Candidate> = {}) =>
  cs.map((c, i) => ({ ...c, saves: 3 + i * 7, regulars: i % 4, ...over }));

const run = (candidates: Candidate[], crowdPrior: boolean, seed = 7) =>
  recommend(
    makeInput({ candidates, settings: { ...BASE_SETTINGS, crowdPrior } }),
    seededRng(seed),
  );
const ids = (r: ReturnType<typeof recommend>) =>
  r.picks.map((p) => p.candidate.id);

describe("crowdLevel f", () => {
  it("null과 0은 0, 값이 커질수록 늘고 1에서 멈춘다", () => {
    expect(crowdLevel(null, null)).toBe(0);
    expect(crowdLevel(undefined, 0)).toBe(0);
    expect(crowdLevel(Number.NaN, -5)).toBe(0);
    const a = crowdLevel(3, null);
    const b = crowdLevel(10, 3);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(crowdLevel(1e9, 1e9)).toBe(1);
  });
});

describe("AC-REC-8: 사전값은 후기 3건 미만에만, C는 0.5 + CROWD_PRIOR_MAX를 넘지 않는다", () => {
  it("신호 없음(null) = 기존 점수와 같다", () => {
    const c = makeCandidate("a", { saves: null, regulars: null });
    const on = scoreCandidate(c, ctxOn);
    const off = scoreCandidate(makeCandidate("a"), ctxOff);
    expect(on.factors.C).toBe(NEUTRAL);
    expect(on.score).toBe(off.score);
  });

  it("상한: 저장, 단골이 아무리 많아도 C ≤ 0.5 + CROWD_PRIOR_MAX", () => {
    const huge = scoreCandidate(
      makeCandidate("a", { saves: 1e6, regulars: 1e6 }),
      ctxOn,
    );
    expect(CROWD_PRIOR_MAX).toBeLessThanOrEqual(0.15);
    expect(huge.factors.C).toBeCloseTo(NEUTRAL + CROWD_PRIOR_MAX, 12);
    const some = scoreCandidate(makeCandidate("a", { saves: 5 }), ctxOn);
    expect(some.factors.C).toBeGreaterThan(NEUTRAL);
    expect(some.factors.C).toBeLessThan(NEUTRAL + CROWD_PRIOR_MAX);
  });

  it("후기 3건 이상이면 신호를 바꿔도 점수가 같다", () => {
    const thumbs = { up: 2, down: 1 };
    const base = scoreCandidate(makeCandidate("a", { thumbs }), ctxOn);
    for (const saves of [null, 3, 50, 1e6]) {
      const r = scoreCandidate(
        makeCandidate("a", { thumbs, saves, regulars: saves }),
        ctxOn,
      );
      expect(r.score).toBe(base.score);
      expect(r.factors).toEqual(base.factors);
    }
  });
});

describe("AC-REC-9: 신호 null 또는 플래그 꺼짐이면 같은 시드 결과가 그대로, week_visitors와 할인은 무관", () => {
  const plain = manyCandidates(20);
  const signaled = withSignals(plain);

  it("플래그 꺼짐: 신호가 있어도 결과와 algoVersion이 지금과 같다", () => {
    for (const seed of [1, 7, 42]) {
      const before = run(plain, false, seed);
      const after = run(signaled, false, seed);
      expect(ids(after)).toEqual(ids(before));
      expect(after.picks.map((p) => p.score)).toEqual(
        before.picks.map((p) => p.score),
      );
      expect(after.algoVersion).toBe(ALGO_VERSION);
    }
  });

  it("플래그 켜짐 + 신호 모두 null: 결과가 지금과 같고 버전만 새것", () => {
    const nulls = withSignals(plain, { saves: null, regulars: null });
    const before = run(plain, false);
    const after = run(nulls, true);
    expect(ids(after)).toEqual(ids(before));
    expect(after.algoVersion).toBe(ALGO_VERSION_CROWD);
  });

  it("시드 결정성: 켜짐에서도 같은 입력과 시드면 같은 결과", () => {
    expect(ids(run(signaled, true, 3))).toEqual(ids(run(signaled, true, 3)));
  });

  it("week_visitors와 할인을 바꿔도 점수가 같다", () => {
    const c = makeCandidate("a", { saves: 8, regulars: 3 });
    const base = scoreCandidate(c, ctxOn);
    const variants = [
      { ...c, week_visitors: 500 } as Candidate,
      { ...c, deal: { active: true } },
      { ...c, week_visitors: 3, deal: { active: false } } as Candidate,
    ];
    for (const v of variants) {
      const r = scoreCandidate(v, ctxOn);
      expect(r.score).toBe(base.score);
      expect(r.factors).toEqual(base.factors);
      expect(r.evidence).toEqual(base.evidence);
    }
  });
});
