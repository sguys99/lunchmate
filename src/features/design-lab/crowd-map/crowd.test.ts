import { describe, expect, it } from "vitest";
import { MAP_PLACES } from "@/features/design-lab/map/shared/places";
import { rankCrowd } from "./crowd";

describe("rankCrowd", () => {
  it("저장 많은 순, 저장이 null이면 뒤로, 숫자가 전부 null이면 뺀다", () => {
    const rows = rankCrowd(MAP_PLACES, {
      "mock-gukbap": { saves: 5, regulars: null, week: null },
      "mock-hansik": { saves: null, regulars: 9, week: null },
      "mock-bunsik": { saves: 12, regulars: 3, week: 4 },
      "mock-asian": { saves: null, regulars: null, week: null },
    });
    expect(rows.map((r) => [r.id, r.rank])).toEqual([
      ["mock-bunsik", 1],
      ["mock-gukbap", 2],
      ["mock-hansik", 3],
    ]);
  });

  it("기준을 넘는 곳이 없으면 빈 목록(콜드 스타트)", () => {
    expect(rankCrowd(MAP_PLACES, {})).toEqual([]);
  });
});
