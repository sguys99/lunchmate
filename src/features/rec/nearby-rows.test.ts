import { describe, expect, it } from "vitest";
import type { KakaoRestaurant } from "@/lib/kakao/local";
import { BASE_SETTINGS, makeCandidate, NOW } from "@/lib/reco/test-fixtures";
import { EMPTY_TALLY, nearbyRows, shapeRows } from "./nearby-rows";

const place = (id: string): KakaoRestaurant => ({
  id,
  name: `식당 ${id}`,
  categoryName: "음식점",
  address: "",
  position: { lat: 37.5, lng: 127 },
  distance: null,
  placeUrl: `https://place.map.kakao.com/${id}`,
});

describe("근처 목록 행 (REC-14, D-48)", () => {
  it("기피 음식과 끼니에 안 맞는 곳은 빼고, 도보 분을 붙인다", () => {
    const cands = [
      makeCandidate("1", { distanceM: 134 }),
      makeCandidate("2", { categoryText: "한식 > 회" }),
      makeCandidate("3", { category: "pub", categoryText: "술집 > 호프" }),
    ];
    const byId = new Map(["1", "2", "3"].map((id) => [id, place(id)]));
    const rows = nearbyRows(
      cands,
      byId,
      { ...BASE_SETTINGS, avoid: [{ kind: "food", value: "회" }] },
      NOW,
    );
    expect(rows.map((r) => r.id)).toEqual(["1"]);
    expect(rows[0]).toMatchObject({
      walk: 3,
      placeUrl: "https://place.map.kakao.com/1",
    });
  });

  it("갈래와 정렬: 같으면 가까운 순, 안 가본 곳은 오래 안 간 순 맨 뒤", () => {
    const t = (visits: number, daysAgo: number | null) => ({
      ...EMPTY_TALLY,
      visits,
      daysAgo,
    });
    const rows = [
      { id: "a", walk: 5, tally: t(0, null) },
      { id: "b", walk: 2, tally: t(3, 2) },
      { id: "c", walk: 1, tally: t(1, 20) },
      { id: "d", walk: 3, tally: null },
    ];
    expect(shapeRows(rows, "all", "near").map((r) => r.id)).toEqual([
      "c",
      "b",
      "d",
      "a",
    ]);
    expect(shapeRows(rows, "visited", "often").map((r) => r.id)).toEqual([
      "b",
      "c",
    ]);
    expect(shapeRows(rows, "fresh", "near").map((r) => r.id)).toEqual([
      "d",
      "a",
    ]);
    expect(shapeRows(rows, "all", "stale").map((r) => r.id)).toEqual([
      "c",
      "b",
      "d",
      "a",
    ]);
  });
});
