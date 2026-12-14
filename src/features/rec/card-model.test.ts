import { describe, expect, it } from "vitest";
import { recommend } from "@/lib/reco/recommend";
import { seededRng } from "@/lib/reco/pick-one";
import { makeCandidate, makeInput, NOW } from "@/lib/reco/test-fixtures";
import {
  cardBadges,
  priceNumber,
  toCard,
  toCards,
  topSavedIds,
} from "./card-model";
import { heroNameSize, nameWidthUnits } from "./hero-name";

const place = {
  placeUrl: "https://place.map.kakao.com/a",
  position: { lat: 37.5, lng: 127 },
};

function pickOf(over: Parameters<typeof makeCandidate>[1] = {}) {
  const p = recommend(
    makeInput({ candidates: [makeCandidate("a", over)] }),
    seededRng(1),
  ).picks[0];
  if (!p) throw new Error("no pick");
  return p;
}

describe("카드 표시 값 (REC-06)", () => {
  it("가격: 제보가 없으면 카테고리 추정가 + 추정 표시, 천과 만은 숫자에 붙인다", () => {
    const card = toCard(pickOf({ category: "gukbap" }), place, "lunch", NOW);
    expect(card.price).toMatchObject({
      value: "1만",
      unit: "원대",
      estimate: true,
    });
    expect(priceNumber(9_500)).toEqual({ value: "9천", unit: "원대" });
  });

  it("도보 분은 올림, 👍는 후기 3건 미만이면 null(후기 모으는 중)", () => {
    const card = toCard(pickOf({ distanceM: 300 }), place, "lunch", NOW);
    expect(card.walk.value).toBe("6");
    expect(card.thumbs.value).toBeNull();
  });

  it("이유에서 도보 조각을 뺀다(G3 안건 6)", () => {
    const card = toCard(pickOf(), place, "lunch", NOW);
    expect(card.reason).not.toMatch(/도보 약/);
  });

  it("웨이팅은 30분 안 제보만, 할인은 표시만", () => {
    const fresh = pickOf({
      waiting: {
        level: "long",
        reportedAt: new Date(NOW.getTime() - 5 * 60_000),
      },
      deal: { active: true },
    });
    expect(cardBadges(fresh, NOW)).toEqual([
      { kind: "waiting", level: "long", minutesAgo: 5 },
      { kind: "deal" },
    ]);
    const stale = pickOf({
      waiting: {
        level: "long",
        reportedAt: new Date(NOW.getTime() - 31 * 60_000),
      },
    });
    expect(cardBadges(stale, NOW)).toEqual([]);
  });

  it("이번 끼니 오늘 쉬어요 제보가 있으면 배지 후보 맨 앞(T9.18, D-40)", () => {
    expect(
      cardBadges(pickOf({ closedToday: 1, deal: { active: true } }), NOW),
    ).toEqual([{ kind: "closedToday" }, { kind: "deal" }]);
  });

  it("카카오 값이 없는 곳은 묶음에서 뺀다", () => {
    expect(toCards([pickOf()], new Map(), "lunch", NOW)).toEqual([]);
  });
});

describe("많이 저장한 곳 (REC-15, AC-REC-10)", () => {
  const c = (id: string, saves: number | null) => ({ id, saves });

  it("근처 후보 저장 상위 3곳이면서 저장 5 이상만", () => {
    const top = topSavedIds([
      c("a", 40),
      c("b", 4),
      c("c", 12),
      c("d", null),
      c("e", 5),
      c("f", 9),
    ]);
    expect([...top].sort()).toEqual(["a", "c", "f"]);
  });

  it("5 미만은 상위여도 없고, 같은 수는 들어온 순서(거리순)가 앞선다", () => {
    expect(topSavedIds([c("a", 4), c("b", 3), c("c", null)]).size).toBe(0);
    expect([
      ...topSavedIds([c("a", 5), c("b", 7), c("c", 5), c("d", 5)]),
    ]).toEqual(["b", "a", "c"]);
  });

  it("표시(mostSaved)가 붙은 카드에만 배지 후보로 붙는다. 할인 뒤에 둔다", () => {
    const pick = pickOf({ deal: { active: true } });
    expect(cardBadges({ ...pick, mostSaved: true }, NOW)).toEqual([
      { kind: "deal" },
      { kind: "mostSaved" },
    ]);
    expect(cardBadges(pick, NOW)).toEqual([{ kind: "deal" }]);
  });
});

describe("heroNameSize (T9.10, 큰 카드 이름과 그림 겹침)", () => {
  it("한글 1, 영문과 숫자 0.6, 띄어쓰기 0.3으로 폭을 어림한다", () => {
    expect(nameWidthUnits("소담")).toBe(2);
    expect(nameWidthUnits("테스트식당6")).toBe(5.6);
    expect(nameWidthUnits(" 파리바게뜨 양재역점 ")).toBe(9.3);
  });

  it("짧은 이름은 큰 그림(lg), 중간은 md, 긴 이름은 sm", () => {
    expect(heroNameSize("소담")).toBe("lg");
    expect(heroNameSize("명동교자")).toBe("lg");
    expect(heroNameSize("테스트식당6")).toBe("md");
    expect(heroNameSize("곰작골나주곰탕")).toBe("md");
    expect(heroNameSize("파리바게뜨 양재역점")).toBe("sm");
    expect(heroNameSize("이광진식겁라면 ○○ 도곡점")).toBe("sm");
    expect(heroNameSize("이광진식겁라면 떡볶이 앤 김밥 도곡점 본점 2호")).toBe(
      "sm",
    );
  });
});
