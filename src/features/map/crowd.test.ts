import { describe, expect, it } from "vitest";
import type { PlaceStatsRow } from "@/features/rec/place-stats";
import {
  crowdLookup,
  crowdTier,
  rankCrowd,
  visibleCrowd,
  type CrowdStats,
} from "./crowd";
import type { MapPlace } from "./places";

// 가로 0.01도, 세로 0.01도를 1000px x 1000px에 그린 화면 (cluster.test.ts와 같음)
const view = {
  bounds: { sw: { lat: 37.5, lng: 127 }, ne: { lat: 37.51, lng: 127.01 } },
  size: { width: 1000, height: 1000 },
};
const at = (x: number, y: number) => ({
  lat: 37.51 - (y / 1000) * 0.01,
  lng: 127 + (x / 1000) * 0.01,
});

function place(id: string, distanceM: number, x = 0, y = 0): MapPlace {
  return {
    id,
    placeUrl: `https://place.map.kakao.com/${id}`,
    name: id,
    category: "hansik",
    address: "",
    phone: null,
    position: at(x, y),
    distanceM,
    walkMinutes: 1,
    priceKRW: 9000,
    priceEstimate: true,
    thumbs: { up: 0, down: 0 },
    favorite: false,
    deal: false,
  };
}

const stats =
  (t: Record<string, Partial<CrowdStats>>) =>
  (id: string): CrowdStats => ({
    saves: null,
    regulars: null,
    week: null,
    ...t[id],
  });

describe("모두의 지도 순위 (MAP-08, AC-MAP-1)", () => {
  it("저장 많은 순, 저장 null은 뒤로, 같으면 단골, 이번 주, 가까운 순. 숫자가 전부 null이면 뺀다", () => {
    const rows = rankCrowd(
      [
        place("a", 100),
        place("b", 50),
        place("c", 300),
        place("d", 10),
        place("e", 200),
        place("f", 20),
      ],
      stats({
        a: { saves: 5 },
        b: { regulars: 9 },
        c: { saves: 12, regulars: 3 },
        e: { saves: 5, week: 4 },
        f: { saves: 5, week: 4 },
      }),
    );
    expect(rows.map((r) => [r.id, r.rank])).toEqual([
      ["c", 1],
      ["f", 2],
      ["e", 3],
      ["a", 4],
      ["b", 5],
    ]);
  });

  it("기준을 넘는 곳이 없으면 빈 목록(콜드 스타트, AC-MAP-2)", () => {
    expect(rankCrowd([place("a", 1)], stats({}))).toEqual([]);
  });

  it("3 미만이나 이상한 값은 null로 다시 막는다(CROWD-03)", () => {
    const row = (p: Partial<PlaceStatsRow>): PlaceStatsRow => ({
      place_id: "x",
      price_count: 0,
      price_median: null,
      thumbs_up: 0,
      thumbs_down: 0,
      closed_reports: 0,
      closed: false,
      wait_level: null,
      wait_reported_at: null,
      deal_count: 0,
      ...p,
    });
    const of = crowdLookup([
      row({ saves: 2, regulars: 3, week_visitors: Number.NaN }),
    ]);
    expect(of("x")).toEqual({ saves: null, regulars: 3, week: null });
    expect(of("없음")).toEqual({ saves: null, regulars: null, week: null });
    expect(crowdLookup(undefined)("x").saves).toBeNull();
  });
});

describe("마커 크기 3단계 (D-49 A)", () => {
  it("25 이상 큰 원, 10 이상 중간, 그 아래 작은 원, null은 점", () => {
    expect([41, 25, 24, 10, 9, 3, null].map(crowdTier)).toEqual([
      "lg",
      "lg",
      "md",
      "md",
      "sm",
      "sm",
      "dot",
    ]);
  });
});

describe("겹침 처리", () => {
  const ranked = rankCrowd(
    [
      place("low", 1, 120, 110),
      place("top", 2, 100, 100),
      place("far", 3, 600, 600),
    ],
    stats({ low: { saves: 4 }, top: { saves: 41 }, far: { saves: 9 } }),
  );

  it("44px 안에 겹치면 순위가 높은 곳만 그린다", () => {
    expect(visibleCrowd(ranked, view, new Set()).map((p) => p.id)).toEqual([
      "top",
      "far",
    ]);
  });

  it("고른 곳은 가려지지 않는다", () => {
    expect(
      visibleCrowd(ranked, view, new Set(["low"])).map((p) => p.id),
    ).toEqual(["top", "far", "low"]);
  });

  it("화면 크기를 모르면 다 그린다", () => {
    expect(visibleCrowd(ranked, null, new Set())).toHaveLength(3);
  });
});
