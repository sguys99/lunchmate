import { describe, expect, it } from "vitest";
import { addKstDays } from "@/lib/time";
import { explain, shortCategoryLabel } from "./explain";
import { makeScoreContext, scoreCandidate } from "./score";
import {
  BASE_SETTINGS,
  EMPTY_HISTORY,
  NOW,
  makeCandidate,
} from "./test-fixtures";
import type { Candidate, RecoHistory, RecoSettings, Visit } from "./types";

const daysAgo = (n: number) =>
  new Date(addKstDays(NOW, -n).getTime() + 12 * 3600_000);
const visit = (over: Partial<Visit> & Pick<Visit, "placeId">): Visit => ({
  category: "hansik",
  at: daysAgo(1),
  status: "visited",
  rating: null,
  ...over,
});

const reasonOf = (
  c: Candidate,
  settings: RecoSettings = BASE_SETTINGS,
  history: RecoHistory = EMPTY_HISTORY,
) => explain(scoreCandidate(c, makeScoreContext(settings, history, NOW)), NOW);

describe("추천 이유 (T5.10)", () => {
  it("항상 조각 2개를 쉼표로 잇고 중간점을 쓰지 않는다", () => {
    const r = reasonOf(makeCandidate("a", { distanceM: 200 }));
    expect(r.kinds).toHaveLength(2);
    expect(r.text.split(", ")).toHaveLength(2);
    expect(r.text).not.toMatch(/[·—–]/);
  });

  it("콜드 스타트: 도보 분과 새로 찾은 곳", () => {
    const r = reasonOf(makeCandidate("a", { distanceM: 200 }));
    expect(r.text).toBe("도보 약 4분, 새로 찾은 곳");
  });

  it("지난주 👍한 식당은 그 사실이 이유에 들어간다", () => {
    const history: RecoHistory = {
      visits: [
        visit({
          placeId: "a",
          rating: "up",
          at: daysAgo(8),
          category: "gukbap",
        }),
      ],
      blocked: new Set(),
    };
    const r = reasonOf(
      makeCandidate("a", { category: "gukbap", distanceM: 200 }),
      BASE_SETTINGS,
      history,
    );
    expect(r.text).toContain("지난주 👍한 국밥");
    expect(r.kinds).toContain("likedPlace");
  });

  it("요즘 땡기는 카테고리와 평판이 기여도 상위면 둘을 쓴다", () => {
    const settings: RecoSettings = {
      ...BASE_SETTINGS,
      craving: { categories: ["ilsik"], until: addKstDays(NOW, 3) },
    };
    const r = reasonOf(
      makeCandidate("a", {
        category: "ilsik",
        distanceM: 480,
        thumbs: { up: 40, down: 2 },
      }),
      settings,
    );
    // 기여도 순: 평판 0.25 × (0.92 − 0.5) > 땡겨요 0.3 × 0.25
    expect(r.text).toBe("👍 95%, 요즘 땡기는 일식");
  });

  it("최근 3일 기록이 있고 이 종류는 안 먹었으면 새로움을 말할 수 있다", () => {
    const history: RecoHistory = {
      visits: [visit({ placeId: "z", category: "hansik", at: daysAgo(1) })],
      blocked: new Set(),
    };
    const r = reasonOf(
      makeCandidate("a", { category: "jungsik", distanceM: 450 }),
      BASE_SETTINGS,
      history,
    );
    expect(r.text).toContain("최근 3일 안 먹은 중식");
  });

  it("제보 가격이 예산 안이면 가격대를 말하고, 추정가로는 말하지 않는다", () => {
    const reported = reasonOf(
      makeCandidate("a", {
        distanceM: 480,
        priceReport: { medianKRW: 9_000, count: 3 },
      }),
    );
    expect(reported.text).toContain("예산 안 1인 9천 원대");
    expect(reasonOf(makeCandidate("b", { distanceM: 480 })).text).not.toContain(
      "예산",
    );
  });

  it("할인 정보는 이유에 나오지 않는다(제품 원칙 6)", () => {
    const r = reasonOf(makeCandidate("a", { deal: { active: true } }));
    expect(r.text).not.toMatch(/할인|제휴|특선/);
  });

  it("카테고리 짧은 라벨", () => {
    expect(shortCategoryLabel("gukbap")).toBe("국밥");
    expect(shortCategoryLabel("cafe")).toBe("카페");
    expect(shortCategoryLabel("hansik")).toBe("한식");
  });
});

describe("좋아하는 음식 이유 (T9.17, D-39)", () => {
  it('콜드 스타트에서 좋아하는 음식이면 "좋아하는 국밥"을 이유로 쓴다', () => {
    const r = reasonOf(
      makeCandidate("g", { category: "gukbap", distanceM: 200 }),
      { ...BASE_SETTINGS, liked: ["gukbap"] },
    );
    expect(r.kinds).toContain("favorite");
    expect(r.text).toContain("좋아하는 국밥");
  });

  it("요즘 땡겨요가 겹치면 땡겨요 문장을 쓴다", () => {
    const r = reasonOf(
      makeCandidate("g", { category: "gukbap", distanceM: 200 }),
      {
        ...BASE_SETTINGS,
        liked: ["gukbap"],
        craving: { categories: ["gukbap"], until: daysAgo(-3) },
      },
    );
    expect(r.kinds).toContain("craving");
    expect(r.kinds).not.toContain("favorite");
  });
});

describe("오래 안 간 단골 이유 (REC-16, AC-REC-11, T12.9)", () => {
  const fav = (placeId: string, visits: Visit[]): RecoHistory => ({
    ...EMPTY_HISTORY,
    visits,
    favorites: new Set([placeId]),
  });
  const c = makeCandidate("f", { distanceM: 200 });

  it('즐겨찾기이고 마지막 방문이 21일 전이면 "3주 만이에요"', () => {
    const r = reasonOf(
      c,
      BASE_SETTINGS,
      fav("f", [visit({ placeId: "f", at: daysAgo(21) })]),
    );
    expect(r.kinds).toContain("longAgo");
    expect(r.text).toContain("3주 만이에요");
  });

  it("28~30일은 4주, 31일 이상은 오랜만이에요", () => {
    const at = (n: number) =>
      reasonOf(
        c,
        BASE_SETTINGS,
        fav("f", [visit({ placeId: "f", at: daysAgo(n) })]),
      ).text;
    expect(at(30)).toContain("4주 만이에요");
    expect(at(31)).toContain("오랜만이에요");
  });

  it("20일이면 없다", () => {
    const r = reasonOf(
      c,
      BASE_SETTINGS,
      fav("f", [visit({ placeId: "f", at: daysAgo(20) })]),
    );
    expect(r.kinds).not.toContain("longAgo");
  });

  it("더 최근 방문이 있으면 그 날로 판정한다", () => {
    const r = reasonOf(
      c,
      BASE_SETTINGS,
      fav("f", [
        visit({ placeId: "f", at: daysAgo(40) }),
        visit({ placeId: "f", at: daysAgo(5), status: "candidate" }),
      ]),
    );
    expect(r.kinds).not.toContain("longAgo");
  });

  it("즐겨찾기가 아니면 없다", () => {
    const r = reasonOf(c, BASE_SETTINGS, {
      ...fav("other", [visit({ placeId: "f", at: daysAgo(25) })]),
    });
    expect(r.kinds).not.toContain("longAgo");
  });

  it("플래그 꺼짐(load-today가 즐겨찾기를 넘기지 않음)이면 없다", () => {
    const r = reasonOf(c, BASE_SETTINGS, {
      ...EMPTY_HISTORY,
      visits: [visit({ placeId: "f", at: daysAgo(25) })],
    });
    expect(r.kinds).not.toContain("longAgo");
  });

  it('방문 기록이 없는 즐겨찾기는 "N주 만"이라고 하지 않는다', () => {
    const none = reasonOf(c, BASE_SETTINGS, fav("f", []));
    const skipped = reasonOf(
      c,
      BASE_SETTINGS,
      fav("f", [visit({ placeId: "f", at: daysAgo(25), status: "skipped" })]),
    );
    const directionsOnly = reasonOf(
      c,
      BASE_SETTINGS,
      fav("f", [visit({ placeId: "f", at: daysAgo(25), status: "candidate" })]),
    );
    expect(none.kinds).not.toContain("longAgo");
    expect(skipped.kinds).not.toContain("longAgo");
    expect(directionsOnly.kinds).not.toContain("longAgo");
  });

  it("기여도 1위 점수 이유는 지키고 그 다음에 온다, 점수는 그대로", () => {
    const visits = [visit({ placeId: "f", at: daysAgo(25), rating: "up" })];
    const withFav = scoreCandidate(
      c,
      makeScoreContext(BASE_SETTINGS, fav("f", visits), NOW),
    );
    const without = scoreCandidate(
      c,
      makeScoreContext(BASE_SETTINGS, { ...EMPTY_HISTORY, visits }, NOW),
    );
    expect(withFav.score).toBe(without.score);
    const r = explain(withFav, NOW);
    expect(r.kinds[1]).toBe("longAgo");
    expect(r.kinds[0]).not.toBe("distance");
    expect(r.kinds).toHaveLength(2);
  });
});
