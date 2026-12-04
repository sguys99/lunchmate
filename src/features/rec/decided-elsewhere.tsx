"use client";
// 추천 세 곳 밖으로 정했을 때 카드 위 한 줄 (REC-13, REC-14, D-48): 근처 목록, 지도 길찾기, "어디서 드셨어요?"에서 정한 곳.
// 홈 첫 로드 밖(그런 결정이 있을 때만 today-screen이 lazy로 받는다).
import { Check } from "lucide-react";
import { focusRing } from "@/components/ui/interaction";
import { decideCopy as copy } from "@/copy/decide";
import { cn } from "@/lib/utils";

export default function DecidedElsewhere({
  name,
  meal,
  onCancel,
}: {
  name: string;
  /** "점심", "저녁" */
  meal: string;
  onCancel: () => void;
}) {
  return (
    <p
      role="status"
      className="mb-3 flex min-h-11 items-center justify-between gap-3 rounded-card border border-success px-4 type-body-sm"
    >
      <span className="flex min-w-0 items-center gap-2">
        <Check
          aria-hidden
          className="size-4 shrink-0 text-success"
          strokeWidth={2}
        />
        <span className="truncate">{copy.elsewhere(name, meal)}</span>
      </span>
      <button
        type="button"
        aria-label={copy.cancelOf(name)}
        onClick={onCancel}
        className={cn(
          "-mr-1 inline-flex min-h-11 shrink-0 items-center rounded-sm px-1 type-caption text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground",
          focusRing,
        )}
      >
        {copy.cancel}
      </button>
    </p>
  );
}
