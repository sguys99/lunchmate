"use client";
// 여기로 갈게요 고르기 표시 (REC-13, D-48 B). 큰 카드 윗줄과 대안 줄 왼쪽의 원 하나.
// 세 곳이 라디오처럼 하나만: 누르면 그 곳으로 정하고(원이 success 체크로 참), 다시 누르면 취소.
// 홈 첫 로드 밖: today-screen이 엔진과 함께 받는다(카드는 어차피 카카오 응답과 엔진 뒤에 그려진다, 홈 JS 예산).
// 터치 영역 44, 보이는 원 28. 보이는 글자가 없어 이름("○○로 갈게요")과 title로 설명하고, 처음에는 대안 제목 자리 안내 한 줄로 뜻을 알린다.
import { Check } from "lucide-react";
import { focusRing } from "@/components/ui/interaction";
import { homeCopy } from "@/copy/home";
import { cn } from "@/lib/utils";

const copy = homeCopy.today.decide;

/** 큰 카드 아래 결정 줄(그 끼니로 정했을 때만) */
export function DecidedLine({ meal }: { meal: string }) {
  return (
    <p
      role="status"
      className="mt-2 flex items-center gap-2 type-caption text-success"
    >
      <Check aria-hidden className="size-3.5" strokeWidth={2} />
      {copy.decided(meal)}
    </p>
  );
}

export default function DecidePick({
  name,
  on,
  disabled,
  onToggle,
  className,
}: {
  name: string;
  on: boolean;
  /** 오프라인, 저장 중. 누르면 onToggle이 안내만 한다(aria-disabled) */
  disabled?: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const label = on ? copy.cancelOf(name) : copy.goTo(name);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      aria-disabled={disabled || undefined}
      title={label}
      onClick={onToggle}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full",
        focusRing,
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-7 items-center justify-center rounded-full border transition-colors duration-(--lm-duration-fast) ease-standard motion-reduce:transition-none",
          on
            ? "border-success bg-success-surface text-success"
            : "border-input text-transparent hover:border-foreground",
        )}
      >
        <Check className="size-4" strokeWidth={2} />
      </span>
    </button>
  );
}
