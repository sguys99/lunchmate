// 근처 식당 목록 행 모델 (T11.5, REC-14, D-48). 순수 함수. 추천 엔진 묶음(engine.ts)으로 늦게 받는다(홈 첫 로드 밖).
// - 후보는 홈 카카오 근처 검색 결과. 기피 음식과 끼니 성격(요즘 땡겨요 예외)만 뺀다. 다시 안 갈 곳은 남겨 흐리게 보인다.
import type { CategorySlug } from "@/features/place/categories";
import type { PlaceTally } from "@/features/place/my-tally";
import { walkMinutesFromMeters } from "@/lib/format/number";
import type { KakaoRestaurant } from "@/lib/kakao/local";
import { matchesAvoid } from "@/lib/reco/avoid-match";
import { isOffMeal } from "@/lib/reco/filter";
import { activeCravings } from "@/lib/reco/score";
import type { Candidate, RecoSettings } from "@/lib/reco/types";

export type NearbyRow = {
  id: string;
  name: string;
  category: CategorySlug;
  walk: number;
  placeUrl: string;
  tally: PlaceTally | null;
};

export const EMPTY_TALLY: PlaceTally = {
  visits: 0,
  lastVisitedOn: null,
  daysAgo: null,
  mark: null,
  history: [],
};

export function nearbyRows(
  candidates: readonly Candidate[],
  placesById: ReadonlyMap<string, KakaoRestaurant>,
  settings: Pick<RecoSettings, "avoid" | "meal" | "craving">,
  now: Date,
): Omit<NearbyRow, "tally">[] {
  const cravings = activeCravings(settings, now);
  return candidates.flatMap((c) => {
    if (
      matchesAvoid(c, settings.avoid) ||
      isOffMeal(c, settings.meal, cravings)
    )
      return [];
    const p = placesById.get(c.id);
    if (!p) return [];
    return [
      {
        id: c.id,
        name: c.name,
        category: c.category,
        walk: walkMinutesFromMeters(c.distanceM),
        placeUrl: p.placeUrl,
      },
    ];
  });
}

/** 갈래와 정렬. 같으면 가까운 순. 안 가본 곳은 "오래 안 간 순"에서 맨 뒤 */
export function shapeRows<R extends { walk: number; tally: PlaceTally | null }>(
  rows: readonly R[],
  tab: "all" | "visited" | "fresh",
  sort: "near" | "often" | "stale",
): R[] {
  const visits = (r: R) => r.tally?.visits ?? 0;
  const kept = rows.filter((r) =>
    tab === "visited"
      ? visits(r) > 0
      : tab === "fresh"
        ? visits(r) === 0
        : true,
  );
  const by =
    sort === "often"
      ? (a: R, b: R) => visits(b) - visits(a)
      : sort === "stale"
        ? (a: R, b: R) => (b.tally?.daysAgo ?? -1) - (a.tally?.daysAgo ?? -1)
        : () => 0;
  return kept.sort((a, b) => by(a, b) || a.walk - b.walk);
}
