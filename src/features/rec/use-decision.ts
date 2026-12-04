"use client";
// 오늘 이 끼니의 결정 (REC-13, AC-REC-6, D-48). 결정 = 그 끼니 방문 후보(visits, place_id만). 길찾기로 생긴 후보도 결정으로 본다.
// - 읽기와 쓰기 서버 액션 묶음은 홈 첫 로드 밖이다(홈 JS 예산). 누를 때, 그리고 첫 그리기 뒤 읽을 때 받는다.
// - 누르면 바로 원을 채우고(낙관적), 실패하면 되돌리고 토스트. 오프라인이면 안내만.
// - 성공 토스트는 두지 않는다: 하단 길찾기를 가린다(결정 다음 행동이 길찾기). 카드의 결정 줄이 role status로 알린다.
// - 비로그인이면 저장하지 않고 로그인 유도(onLogin).
// - place_decided, place_decision_cancelled(PRD 10.2): place_id, 출처, 순위, 끼니, algo_version만. 이름, 좌표 없음.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/components/ui/lazy-toaster";
import { homeCopy } from "@/copy/home";
import { track } from "@/lib/analytics/track";
import { dbKeys } from "@/lib/query/db-keys";
import type { Meal } from "@/lib/time";

/** 정할 곳. 카드든 근처 목록 행이든 id, 이름(화면 문구용, 저장하지 않음), 카카오맵 링크만 */
export type DecideTarget = { id: string; name: string; placeUrl: string };
/** 어디서 정했나(place_decided.source). rec 큰 카드, alt 대안, list 근처 목록 */
export type DecideFrom = "rec" | "alt" | "list" | "ask";

const copy = homeCopy.today;
const loadActions = () => import("@/features/place/actions");

export function decisionKey(meal: Meal, todayKey: string) {
  return [...dbKeys.me, "decision", meal, todayKey] as const;
}

export function useDecision({
  enabled,
  meal,
  todayKey,
  signedIn,
  online,
  algoVersion,
  onLogin,
}: {
  enabled: boolean;
  meal: Meal;
  todayKey: string;
  signedIn: boolean;
  online: boolean;
  algoVersion: string;
  onLogin: () => void;
}) {
  const client = useQueryClient();
  const key = decisionKey(meal, todayKey);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await loadActions()).decisionAction({ meal }),
    enabled: enabled && signedIn && online,
    staleTime: 60_000,
  });
  const saved = query.data?.signedIn ? query.data.placeId : null;
  /** 저장 중 낙관 값. undefined면 서버 값 */
  const [optimistic, setOptimistic] = useState<string | null | undefined>();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  /** 취소 직후 스크린 리더 안내(보이는 결정 줄이 사라지므로). 성공은 카드의 결정 줄(role status)이 알린다 */
  const [cancelNote, setCancelNote] = useState(false);
  const decidedId = optimistic !== undefined ? optimistic : saved;
  const busy = optimistic !== undefined;

  const settle = (placeId: string | null) => {
    client.setQueryData(key, { signedIn: true, placeId });
    void client.invalidateQueries({ queryKey: dbKeys.myVisitsAll });
    setOptimistic(undefined);
  };

  const decide = async (
    card: DecideTarget,
    rank: number | null,
    from: DecideFrom = rank === 1 ? "rec" : "alt",
    /** 다른 끼니로 기록(FB-08 "어디서 드셨어요?"에서 지난 끼니). 없으면 화면 끼니 */
    forMeal: Meal = meal,
  ) => {
    if (busy) return;
    if (!signedIn) return onLogin();
    if (!online) return void toast(copy.decide.offline);
    // 지난 끼니 기록은 화면 끼니의 결정 표시를 건드리지 않는다
    const other = forMeal !== meal;
    if (!other) {
      setOptimistic(card.id);
      setCancelNote(false);
    }
    const switched = !other && saved !== null && saved !== card.id;
    try {
      const r = await (
        await loadActions()
      ).saveVisitAction({
        placeId: card.id,
        placeUrl: card.placeUrl,
        meal: forMeal,
        // 근처 목록은 지도 탭과 같은 카카오 근처 검색이라 방문 출처 map(PRD REC-14, visits 값 그대로)
        source: from === "list" ? "map" : "rec",
      });
      if (!r.ok) throw new Error(r.error);
      if (other) {
        client.setQueryData(decisionKey(forMeal, todayKey), {
          signedIn: true,
          placeId: card.id,
        });
        void client.invalidateQueries({ queryKey: dbKeys.myVisitsAll });
      } else {
        settle(card.id);
        setStartedAt(Date.now());
      }
      if (switched)
        track({
          name: "place_decision_cancelled",
          properties: {
            source: "switch",
            minutes_since: minutesSince(startedAt),
          },
        });
      track({
        name: "place_decided",
        properties: {
          place_id: card.id,
          source: from,
          rank,
          meal: forMeal,
          algo_version: algoVersion,
        },
      });
    } catch {
      if (!other) setOptimistic(undefined);
      toast(copy.decide.failed);
    }
  };

  const cancel = async (card: DecideTarget) => {
    if (busy) return;
    if (!online) return void toast(copy.decide.offline);
    setOptimistic(null);
    try {
      const r = await (
        await loadActions()
      ).cancelDecisionAction({
        placeId: card.id,
        meal,
      });
      if (!r.ok) throw new Error(r.error);
      settle(null);
      setCancelNote(true);
      track({
        name: "place_decision_cancelled",
        properties: {
          source: "cancel",
          minutes_since: minutesSince(startedAt),
        },
      });
    } catch {
      setOptimistic(undefined);
      toast(copy.decide.failed);
    }
  };

  return {
    decidedId,
    busy,
    decide,
    cancel,
    everDecided: saved !== null || startedAt !== null,
    /** 스크린 리더용 한 줄(취소 직후만) */
    note: cancelNote ? copy.decide.cancelled : "",
  };
}

function minutesSince(at: number | null): number | null {
  return at === null ? null : Math.round((Date.now() - at) / 60_000);
}

/** 다른 끼니(FB-08의 지난 끼니)에 기록이 있는가. 읽기 실패면 null(띠를 보이지 않는다) */
export function useMealDecided(
  meal: Meal | null,
  todayKey: string,
  enabled: boolean,
) {
  const q = useQuery({
    queryKey: decisionKey(meal ?? "lunch", todayKey),
    queryFn: async () =>
      (await loadActions()).decisionAction({ meal: meal ?? "lunch" }),
    enabled: enabled && meal !== null,
    staleTime: 60_000,
  });
  if (!q.data || !q.data.signedIn) return null;
  return q.data.placeId !== null;
}
