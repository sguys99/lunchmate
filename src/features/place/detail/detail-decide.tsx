"use client";
// 상세의 여기로 갈게요 (PLACE-04, REC-13, D-48, T11.9 B 하단 줄 글자 버튼). 길찾기 왼쪽 테두리 버튼.
// 저장 규칙은 홈과 같다(useDecision, 같은 쿼리 키라 홈 카드 원도 함께 바뀐다). 출처: 지도 시트 map, 그 밖(홈 시트, 나 탭) detail.
// decideButton 플래그가 꺼졌거나 목업 집계(디자인 랩)면 그리지 않는다.
import { Check } from "lucide-react";
import { buttonClass } from "@/components/ui/button-classes";
import { decideCopy as copy } from "@/copy/decide";
import { useDecision } from "@/features/rec/use-decision";
import { isEnabled } from "@/lib/flags";
import { ALGO_VERSION } from "@/lib/reco/version";
import { kstDateKey, type Meal } from "@/lib/time";
import { cn } from "@/lib/utils";

export function useDetailDecision(a: {
  enabled: boolean;
  place: { id: string; name: string | null; placeUrl: string };
  meal: Meal;
  fromMap: boolean;
  signedIn: boolean;
  online: boolean;
  onLogin: () => void;
}) {
  const on = a.enabled && isEnabled("decideButton");
  const d = useDecision({
    enabled: on,
    meal: a.meal,
    todayKey: kstDateKey(new Date()),
    signedIn: a.signedIn,
    online: a.online,
    algoVersion: ALGO_VERSION,
    onLogin: a.onLogin,
  });
  if (!on) return null;
  const target = {
    id: a.place.id,
    name: a.place.name ?? copy.thisPlace,
    placeUrl: a.place.placeUrl,
  };
  const decided = d.decidedId === a.place.id;
  return {
    decided,
    busy: d.busy,
    name: target.name,
    note: d.note,
    toggle: () =>
      void (decided
        ? d.cancel(target)
        : d.decide(target, null, a.fromMap ? "map" : "detail")),
  };
}

export function DecideFooterButton({
  decision,
  disabled,
}: {
  decision: NonNullable<ReturnType<typeof useDetailDecision>>;
  disabled: boolean;
}) {
  const { decided, name } = decision;
  return (
    <button
      type="button"
      aria-pressed={decided}
      aria-label={decided ? copy.cancelOf(name) : copy.goTo(name)}
      aria-disabled={disabled || decision.busy || undefined}
      onClick={decision.toggle}
      className={cn(
        buttonClass("secondary"),
        "shrink-0 gap-1.5 px-4",
        decided &&
          "border-success bg-success-surface text-success hover:bg-success-surface",
      )}
    >
      {decided ? (
        <Check aria-hidden className="size-4 shrink-0" strokeWidth={2} />
      ) : null}
      {decided ? copy.decidedShort : copy.here}
    </button>
  );
}
