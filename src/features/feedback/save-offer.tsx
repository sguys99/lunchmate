"use client";
// 👍 뒤 저장 한 탭 (T12.8, FB-09, AC-FB-3, D-49). 띠 본체(feedback-band.tsx, 지연 로딩) 안에서만 그린다.
// - 저장은 상세, 홈 카드와 같은 setFavoriteAction(zod 검사, 다시 안 갈 곳 충돌, 300곳 트리거)으로 한다.
// - 분석: 보였을 때 feedback_save_offered 한 번(방문마다), 저장되면 favorite_added source feedback(PRD 10.2).
// - 화면의 포인트 버튼은 늘리지 않는다(secondary 알약). 결과는 role=status 한 줄, 실패는 토스트.
import { useQueryClient } from "@tanstack/react-query";
import { Check, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button-classes";
import { toast } from "@/components/ui/lazy-toaster";
import { feedbackCopy } from "@/copy/feedback";
import { placeCopy } from "@/copy/place";
import { setFavoriteAction } from "@/features/place/actions";
import { placeUserStateKey } from "@/features/place/detail/user-state-key";
import { track } from "@/lib/analytics/track";
import { invalidateAfterWrite } from "@/lib/query/db-keys";
import { cn } from "@/lib/utils";

const copy = feedbackCopy.band;

/** 이번 탭에서 이미 제안을 보낸 방문(다시 마운트돼도 한 번만) */
const offeredThisSession = new Set<string>();

export function SaveOffer({
  visitId,
  placeId,
  placeUrl,
}: {
  visitId: string;
  placeId: string;
  placeUrl: string | null;
}) {
  const client = useQueryClient();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "gone">(
    "idle",
  );

  useEffect(() => {
    if (offeredThisSession.has(visitId)) return;
    offeredThisSession.add(visitId);
    track({ name: "feedback_save_offered", properties: { place_id: placeId } });
  }, [visitId, placeId]);

  async function save() {
    if (state !== "idle") return;
    setState("saving");
    const result = await setFavoriteAction({ placeId, placeUrl, on: true }).catch(
      () => ({ ok: false, error: "save" }) as const,
    );
    if (result.ok) {
      setState("saved");
      track({
        name: "favorite_added",
        properties: { place_id: placeId, source: "feedback" },
      });
      void client.invalidateQueries({ queryKey: placeUserStateKey(placeId) });
      void invalidateAfterWrite(client, "my-places");
      return;
    }
    // 상한, 다시 안 갈 곳 충돌은 다시 눌러도 같으니 제안을 거둔다. 그 밖의 실패는 다시 누를 수 있게 둔다
    const t = placeCopy.toasts;
    if (result.error === "limit" || result.error === "blocked") {
      setState("gone");
      void toast(result.error === "limit" ? t.favoriteLimit : t.favoriteBlocked);
      return;
    }
    setState("idle");
    void toast(t.favoriteFailed);
  }

  if (state === "gone") return null;
  if (state === "saved") {
    return (
      <p
        role="status"
        className="flex min-h-11 items-center gap-2 pb-1 type-body-sm ease-enter motion-safe:animate-in motion-safe:fade-in-0 motion-safe:[animation-duration:var(--lm-duration-base)]"
      >
        <Check
          aria-hidden
          className="size-4 shrink-0 text-success"
          strokeWidth={1.75}
        />
        {copy.saveOfferDone}
      </p>
    );
  }
  return (
    <div className="flex min-h-11 items-center gap-3 pb-2 ease-enter motion-safe:animate-in motion-safe:fade-in-0 motion-safe:[animation-duration:var(--lm-duration-base)]">
      <p className="min-w-0 flex-1 truncate type-body-sm text-muted-foreground">
        {copy.saveOffer}
      </p>
      <button
        type="button"
        aria-label={copy.saveOfferLabel}
        aria-disabled={state === "saving" || undefined}
        onClick={() => void save()}
        className={cn(buttonClass("secondary", "sm"), "gap-1.5")}
      >
        <Star aria-hidden className="size-4" strokeWidth={1.75} />
        {copy.saveOfferAction}
      </button>
    </div>
  );
}
