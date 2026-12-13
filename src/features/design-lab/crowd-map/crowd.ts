// 모두의 지도 시안 목업 숫자와 순위 (T12.4, docs/specs/T12.md 2장). 순수 함수만(React, 네트워크 없음).
// 숫자는 place_stats가 돌려줄 saves, regulars, week_visitors 모양 그대로다. 3 미만은 null(k-익명), 0은 없다.
import type { MapPlace } from "@/features/design-lab/map/shared/places";

export type CrowdStats = {
  saves: number | null;
  regulars: number | null;
  week: number | null;
};

export type CrowdPlace = MapPlace & CrowdStats & { rank: number };

/** 지어낸 값. 지도 시안 목업 식당(map/shared/places.ts) id에 붙인다. 없는 id는 셋 다 null */
export const MOCK_CROWD: Readonly<Record<string, CrowdStats>> = {
  "mock-gukbap": { saves: 41, regulars: 12, week: 9 },
  "mock-hansik": { saves: 28, regulars: 9, week: 5 },
  "mock-bunsik": { saves: 19, regulars: 6, week: 11 },
  "mock-asian": { saves: 14, regulars: 4, week: null },
  "mock-jungsik": { saves: 9, regulars: 3, week: null },
  "mock-salad": { saves: 6, regulars: null, week: 4 },
  "alley-kalguksu": { saves: 4, regulars: null, week: null },
  "mock-ilsik": { saves: null, regulars: 3, week: null },
};

const n = (v: number | null) => v ?? -1;

/** 숫자가 하나라도 있는 곳만, 저장 > 단골 > 이번 주 > 가까운 순으로 순위를 매긴다 */
export function rankCrowd(
  places: readonly MapPlace[],
  stats: Readonly<Record<string, CrowdStats>> = MOCK_CROWD,
): CrowdPlace[] {
  return places
    .flatMap((p) => {
      const s = stats[p.id];
      return s && (s.saves ?? s.regulars ?? s.week) !== null
        ? [{ ...p, ...s, rank: 0 }]
        : [];
    })
    .sort(
      (a, b) =>
        n(b.saves) - n(a.saves) ||
        n(b.regulars) - n(a.regulars) ||
        n(b.week) - n(a.week) ||
        a.walkMinutes - b.walkMinutes,
    )
    .map((p, i) => ({ ...p, rank: i + 1 }));
}
