// 여기로 갈게요 저장과 취소 (REC-13, AC-REC-6, D-48). use-decision이 누를 때 받는다(홈 첫 로드 밖, 홈 JS 예산).
// - 저장: 그 끼니 방문 후보(saveVisitAction이 같은 끼니 다른 답 없는 후보를 정리). 방문 출처: 근처 목록과 지도 시트 map, 상세 detail.
// - place_decided, place_decision_cancelled(PRD 10.2): place_id, 출처, 순위, 끼니, algo_version만. 이름, 좌표 없음.
// - 실패는 토스트(성공 토스트는 하단 길찾기를 가려 쓰지 않는다).
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/lazy-toaster";
import { decideCopy } from "@/copy/decide";
import {
  cancelDecisionAction,
  saveVisitAction,
} from "@/features/place/actions";
import { track } from "@/lib/analytics/track";
import { dbKeys } from "@/lib/query/db-keys";
import type { Meal } from "@/lib/time";
import {
  decisionKey,
  type DecideFrom,
  type DecideTarget,
} from "./use-decision";

const minutesSince = (at: number | null) =>
  at === null ? null : Math.round((Date.now() - at) / 60_000);

export function offline() {
  void toast(decideCopy.offline);
}

export async function runDecide(a: {
  client: QueryClient;
  target: DecideTarget;
  rank: number | null;
  from: DecideFrom;
  meal: Meal;
  todayKey: string;
  algoVersion: string;
  /** 같은 끼니에 다른 곳이 정해져 있었다 */
  switched: boolean;
  startedAt: number | null;
}): Promise<boolean> {
  try {
    const r = await saveVisitAction({
      placeId: a.target.id,
      placeUrl: a.target.placeUrl,
      meal: a.meal,
      source:
        a.from === "detail"
          ? "detail"
          : a.from === "list" || a.from === "map"
            ? "map"
            : "rec",
    });
    if (!r.ok) throw new Error(r.error);
  } catch {
    void toast(decideCopy.failed);
    return false;
  }
  a.client.setQueryData(decisionKey(a.meal, a.todayKey), {
    signedIn: true,
    placeId: a.target.id,
  });
  void a.client.invalidateQueries({ queryKey: dbKeys.myVisitsAll });
  if (a.switched)
    track({
      name: "place_decision_cancelled",
      properties: {
        source: "switch",
        minutes_since: minutesSince(a.startedAt),
      },
    });
  track({
    name: "place_decided",
    properties: {
      place_id: a.target.id,
      source: a.from,
      rank: a.rank,
      meal: a.meal,
      algo_version: a.algoVersion,
    },
  });
  return true;
}

export async function runCancel(a: {
  client: QueryClient;
  target: DecideTarget;
  meal: Meal;
  todayKey: string;
  startedAt: number | null;
}): Promise<boolean> {
  try {
    const r = await cancelDecisionAction({
      placeId: a.target.id,
      meal: a.meal,
    });
    if (!r.ok) throw new Error(r.error);
  } catch {
    void toast(decideCopy.failed);
    return false;
  }
  a.client.setQueryData(decisionKey(a.meal, a.todayKey), {
    signedIn: true,
    placeId: null,
  });
  void a.client.invalidateQueries({ queryKey: dbKeys.myVisitsAll });
  track({
    name: "place_decision_cancelled",
    properties: { source: "cancel", minutes_since: minutesSince(a.startedAt) },
  });
  return true;
}
