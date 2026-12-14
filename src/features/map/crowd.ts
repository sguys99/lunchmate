// 모두의 지도 순위, 마커 크기, 겹침 (T12.5, MAP-07~09, D-49 A). 순수 함수, React와 네트워크 의존 없음.
//
// - 숫자는 place_stats의 saves, regulars, week_visitors(지도가 이미 받는 같은 요청)다. 3 미만은 서버가 null로 준다(CROWD-03).
//   여기서도 3 미만은 null로 다시 막는다(옛 응답이나 잘못된 값이 화면에 0, 1, 2로 새지 않게).
// - 순위: 숫자가 하나라도 있는 곳만, 저장 > 단골 > 이번 주 > 가까운 순(AC-MAP-1). 셋 다 null이면 순위에 없다.
// - 마커 크기: 저장 25 이상 44px, 10 이상 34px, 그 아래 24px, 저장 null(단골이나 이번 주만 있음)은 숫자 없는 작은 점.
// - 겹침(A의 약점, D-49): 순위 순서로 cluster.ts groupMarkers를 44px 상자로 돌려, 씨앗(그 자리에서 순위가 가장 높은 곳)만
//   그린다. 가려질 아래 순위 원은 확대하면(지도가 멈출 때 다시 묶음) 나타나고, 시트 순위에는 늘 있다. 고른 곳은 묶지 않는다.
import type { PlaceStatsRow } from "@/features/rec/place-stats";
import type { Bounds } from "@/lib/map/types";
import { groupMarkers } from "./cluster";
import type { MapPlace } from "./places";

export const CROWD_MIN = 3;
/** 가장 큰 원(44px)끼리 맞닿는 거리. 이 상자 안이면 순위가 낮은 쪽을 그리지 않는다 */
export const CROWD_GAP_PX = 44;

export type CrowdStats = {
  saves: number | null;
  regulars: number | null;
  week: number | null;
};

export type CrowdPlace = MapPlace & CrowdStats & { rank: number };

const NONE: CrowdStats = { saves: null, regulars: null, week: null };

const shown = (v: number | null | undefined) =>
  typeof v === "number" && Number.isFinite(v) && v >= CROWD_MIN
    ? Math.floor(v)
    : null;

/** 집계 행 → place_id로 찾는 함수. 없는 곳은 셋 다 null */
export function crowdLookup(
  rows: readonly PlaceStatsRow[] | null | undefined,
): (id: string) => CrowdStats {
  const byId = new Map(
    (rows ?? []).map((r) => [
      r.place_id,
      {
        saves: shown(r.saves),
        regulars: shown(r.regulars),
        week: shown(r.week_visitors),
      },
    ]),
  );
  return (id) => byId.get(id) ?? NONE;
}

const n = (v: number | null) => v ?? -1;

export function rankCrowd(
  places: readonly MapPlace[],
  statsOf: (id: string) => CrowdStats,
): CrowdPlace[] {
  return places
    .flatMap((p) => {
      const s = statsOf(p.id);
      return s.saves !== null || s.regulars !== null || s.week !== null
        ? [{ ...p, ...s, rank: 0 }]
        : [];
    })
    .sort(
      (a, b) =>
        n(b.saves) - n(a.saves) ||
        n(b.regulars) - n(a.regulars) ||
        n(b.week) - n(a.week) ||
        a.distanceM - b.distanceM,
    )
    .map((p, i) => ({ ...p, rank: i + 1 }));
}

export type CrowdTier = "lg" | "md" | "sm" | "dot";

export function crowdTier(saves: number | null): CrowdTier {
  if (saves === null) return "dot";
  if (saves >= 25) return "lg";
  if (saves >= 10) return "md";
  return "sm";
}

/** 지도에 그릴 곳: 겹치면 순위가 높은 곳만. ranked는 순위 순서여야 한다 */
export function visibleCrowd(
  ranked: readonly CrowdPlace[],
  view: { bounds: Bounds; size: { width: number; height: number } } | null,
  keep: ReadonlySet<string>,
): CrowdPlace[] {
  const byId = new Map(ranked.map((p) => [p.id, p]));
  return groupMarkers(ranked, view, keep, {
    x: CROWD_GAP_PX,
    y: CROWD_GAP_PX,
  }).flatMap((g) => {
    const p = byId.get(g.kind === "single" ? g.id : g.ids[0]!);
    return p ? [p] : [];
  });
}
