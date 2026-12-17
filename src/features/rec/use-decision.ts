"use client";
// 오늘 이 끼니의 결정 (REC-13, AC-REC-6, D-48). 결정 = 그 끼니 방문 후보(visits, place_id만). 길찾기로 생긴 후보도 결정으로 본다.
// - 읽기와 쓰기 서버 액션 묶음은 홈 첫 로드 밖이다(홈 JS 예산). 누를 때, 그리고 첫 그리기 뒤 읽을 때 받는다.
// - 누르면 바로 원을 채우고(낙관적), 실패하면 되돌린다. 저장, 토스트, 이벤트는 decision-run.ts(누를 때 받음).
// - 비로그인이면 저장하지 않고 로그인 유도(onLogin).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { homeCopy } from "@/copy/home";
import { dbKeys } from "@/lib/query/db-keys";
import type { Meal } from "@/lib/time";

/** 정할 곳. 카드든 근처 목록 행이든 id, 이름(화면 문구용, 저장하지 않음), 카카오맵 링크만 */
export type DecideTarget = { id: string; name: string; placeUrl: string };
/** 어디서 정했나(place_decided.source). rec 큰 카드, alt 대안, list 근처 목록, detail 상세, map 지도 시트 상세 */
export type DecideFrom = "rec" | "alt" | "list" | "ask" | "detail" | "map";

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

  const run = () => import("./decision-run");

  const decide = async (
    target: DecideTarget,
    rank: number | null,
    from: DecideFrom = rank === 1 ? "rec" : "alt",
    /** 다른 끼니로 기록(FB-08 "어디서 드셨어요?"에서 지난 끼니). 없으면 화면 끼니 */
    forMeal: Meal = meal,
  ) => {
    if (busy) return;
    if (!signedIn) return onLogin();
    if (!online) return void (await run()).offline();
    // 지난 끼니 기록은 화면 끼니의 결정 표시를 건드리지 않는다
    const other = forMeal !== meal;
    if (!other) {
      setOptimistic(target.id);
      setCancelNote(false);
    }
    const ok = await (
      await run()
    ).runDecide({
      client,
      target,
      rank,
      from,
      meal: forMeal,
      todayKey,
      algoVersion,
      switched: !other && saved !== null && saved !== target.id,
      startedAt,
    });
    if (other) return;
    setOptimistic(undefined);
    if (ok) setStartedAt(Date.now());
  };

  const cancel = async (target: DecideTarget) => {
    if (busy) return;
    if (!online) return void (await run()).offline();
    setOptimistic(null);
    const ok = await (
      await run()
    ).runCancel({ client, target, meal, todayKey, startedAt });
    setOptimistic(undefined);
    if (ok) setCancelNote(true);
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
