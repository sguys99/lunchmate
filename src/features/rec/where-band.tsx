"use client";
// "점심 어디서 드셨어요?" 띠 (FB-08, D-48). 결정도 길찾기도 없이 끼니가 끝난 날, 피드백 띠가 없을 때만 그 자리에 뜬다.
// - 칩: 그 끼니 추천 세 곳(화면이 아직 그 끼니일 때만), "다른 곳"(근처 목록), "안 먹었어요"(그날 숨김).
// - 칩을 고르면 그 끼니 방문 후보를 만든다. 그 뒤 같은 날 질문 띠(FB-01)가 👍/👎를 묻는다(하루 한 번 규칙 안에서).
// - 칩은 결정과 같은 동작이라 테두리 칩(올리브 면 없음). 높이는 두 줄(D-48 선택: 끼니 뒤에만 뜨므로 홈 스크롤 허용).
// 홈 첫 로드 밖(today-screen이 조건이 맞을 때 lazy로 받는다).
import { Utensils } from "lucide-react";
import { useState } from "react";
import { focusRing, hitArea44 } from "@/components/ui/interaction";
import { homeCopy } from "@/copy/home";
import { cn } from "@/lib/utils";
import type { DecideTarget } from "./use-decision";

const copy = homeCopy.today;

const textButton = cn(
  "inline-flex items-center rounded-sm px-1 type-caption text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground",
  hitArea44,
  focusRing,
);

export default function WhereBand({
  meal,
  picks,
  onPick,
  onOther,
  onNone,
  className,
}: {
  meal: "lunch" | "dinner";
  /** 그 끼니 추천 세 곳. 화면이 다른 끼니면 빈 배열 */
  picks: readonly DecideTarget[];
  onPick: (target: DecideTarget, rank: number) => void;
  onOther: () => void;
  onNone: () => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const mealName = copy.meal[meal];
  return (
    <section
      aria-label={copy.decide.whereLabel(mealName)}
      className={cn("border-y border-border py-2.5", className)}
    >
      <div className="flex min-h-9 items-center gap-3">
        <span
          aria-hidden
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-input text-muted-foreground"
        >
          <Utensils className="size-4" strokeWidth={1.5} />
        </span>
        <h2 className="type-body-sm">{copy.decide.where(mealName)}</h2>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
        {picks.map((p, i) => (
          <button
            key={p.id}
            type="button"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (busy) return;
              setBusy(true);
              onPick(p, i + 1);
            }}
            className={cn(
              "inline-flex h-11 max-w-full items-center rounded-full border border-input px-3.5 type-label hover:bg-muted active:bg-muted",
              focusRing,
            )}
          >
            <span className="truncate">{p.name}</span>
          </button>
        ))}
        <button
          type="button"
          aria-label={copy.decide.whereOtherLabel}
          onClick={onOther}
          className={textButton}
        >
          {copy.decide.whereOther}
        </button>
        <button type="button" onClick={onNone} className={textButton}>
          {copy.decide.whereNone}
        </button>
      </div>
    </section>
  );
}
