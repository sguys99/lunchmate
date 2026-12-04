import { describe, expect, it } from "vitest";
import { dayDiff, tallyOne, tallyPlaces, type TallyVisit } from "./my-tally";

const v = (over: Partial<TallyVisit>): TallyVisit => ({
  placeId: "1",
  visitedOn: "2026-12-01",
  meal: "lunch",
  source: "rec",
  status: "visited",
  rating: null,
  ...over,
});
const none = new Set<string>();
const TODAY = "2026-12-04";

describe("근처 목록 내 기록 집계 (REC-14, D-48)", () => {
  it("다녀옴과 답 없는 결정은 세고, 안 갔어요는 세지 않는다", () => {
    const t = tallyOne(
      "1",
      [
        v({ visitedOn: "2026-11-20" }),
        v({ visitedOn: "2026-12-03", status: "candidate" }),
        v({ visitedOn: "2026-12-04", status: "not_visited" }),
        v({ placeId: "2", visitedOn: "2026-12-04" }),
      ],
      none,
      none,
      TODAY,
    );
    expect(t.visits).toBe(2);
    expect(t.lastVisitedOn).toBe("2026-12-03");
    expect(t.daysAgo).toBe(1);
    expect(t.history).toHaveLength(3);
    expect(t.history[0]?.status).toBe("not_visited");
  });

  it("안 가본 곳은 0번, 마지막 없음, 표시 없음", () => {
    expect(tallyOne("9", [], none, none, TODAY)).toEqual({
      visits: 0,
      lastVisitedOn: null,
      daysAgo: null,
      mark: null,
      history: [],
    });
  });

  it("내 표시는 다시 안 갈 곳 > 즐겨찾기 > 가장 최근 평가", () => {
    const visits = [
      v({ visitedOn: "2026-11-01", rating: "up" }),
      v({ visitedOn: "2026-11-20", rating: "down" }),
      v({ visitedOn: "2026-12-02", status: "candidate" }),
    ];
    expect(tallyOne("1", visits, none, none, TODAY).mark).toBe("down");
    expect(tallyOne("1", visits, new Set(["1"]), none, TODAY).mark).toBe(
      "favorite",
    );
    expect(
      tallyOne("1", visits, new Set(["1"]), new Set(["1"]), TODAY).mark,
    ).toBe("blocked");
  });

  it("기록 요약은 최신순 5개까지", () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      v({ visitedOn: `2026-11-0${i + 1}` }),
    );
    const t = tallyOne("1", many, none, none, TODAY);
    expect(t.visits).toBe(8);
    expect(t.history.map((h) => h.visitedOn)).toEqual([
      "2026-11-08",
      "2026-11-07",
      "2026-11-06",
      "2026-11-05",
      "2026-11-04",
    ]);
  });

  it("목록 전체를 id 순서대로 만든다", () => {
    const m = tallyPlaces(["2", "1"], [v({})], none, new Set(["2"]), TODAY);
    expect([...m.keys()]).toEqual(["2", "1"]);
    expect(m.get("2")?.mark).toBe("blocked");
    expect(m.get("1")?.visits).toBe(1);
  });

  it("날 수는 달과 해를 넘어도 맞고, 형식이 틀리면 null", () => {
    expect(dayDiff("2026-11-30", "2026-12-04")).toBe(4);
    expect(dayDiff("2025-12-31", "2026-01-01")).toBe(1);
    expect(dayDiff("bad", "2026-01-01")).toBeNull();
  });
});
