"use client";
// "점심 어디서 드셨어요?" 띠 (FB-08, D-48). 결정도 길찾기도 없이 끼니가 끝난 날, 피드백 띠가 없을 때만 그 자리에 뜬다.
// - 칩: 그 끼니 추천 세 곳(화면이 아직 그 끼니일 때만), "다른 곳"(근처 목록), "안 먹었어요"(그날 숨김).
// - 칩을 고르면 그 끼니 방문 후보를 만든다. 그 뒤 같은 날 질문 띠(FB-01)가 👍/👎를 묻는다(하루 한 번 규칙 안에서).
// - 칩은 결정과 같은 동작이라 테두리 칩(올리브 면 없음). 높이는 두 줄(D-48 선택: 끼니 뒤에만 뜨므로 홈 스크롤 허용).
// 홈 첫 로드 밖(today-screen이 조건이 맞을 때 lazy로 받는다).
import { Utensils } from "lucide-react";
import { useState } from "react";
import { focusRing, hitArea44 } from "@/components/ui/interaction";
import { decideCopy } from "@/copy/decide";
import { homeCopy } from "@/copy/home";
import { cn } from "@/lib/utils";
import type { DecideTarget } from "./use-decision";

const copy = homeCopy.today;

const textButton = cn(
  "inline-flex items-center rounded-sm px-1 type-caption text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground",
  hitArea44,
  focusRing,
);

const DISMISSED_KEY = "lm-where-dismissed";

function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

export default function WhereBand({
  meal,
  dayKey,
  picks,
  onPick,
  onOther,
  className,
}: {
  meal: "lunch" | "dinner";
  /** 오늘 KST 날짜 키. 안 먹었어요, 고른 뒤 그날 그 끼니는 숨긴다(이 기기 편의 값, 날짜와 끼니만) */
  dayKey: string;
  /** 그 끼니 추천 세 곳. 화면이 다른 끼니면 빈 배열 */
  picks: readonly DecideTarget[];
  onPick: (target: DecideTarget, rank: number) => void;
  onOther: () => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const key = `${dayKey}:${meal}`;
  const [dismissed, setDismissed] = useState(() => readDismissed() === key);
  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, key);
    } catch {}
  };
  if (dismissed) return null;
  const mealName = copy.meal[meal];
  return (
    <section
      aria-label={decideCopy.whereLabel(mealName)}
      className={cn("border-y border-border py-2.5", className)}
    >
      <div className="flex min-h-9 items-center gap-3">
        <span
          aria-hidden
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-input text-muted-foreground"
        >
          <Utensils className="size-4" strokeWidth={1.5} />
        </span>
        <h2 className="type-body-sm">{decideCopy.where(mealName)}</h2>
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
              dismiss();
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
          aria-label={decideCopy.whereOtherLabel}
          onClick={() => {
            dismiss();
            onOther();
          }}
          className={textButton}
        >
          {decideCopy.whereOther}
        </button>
        <button type="button" onClick={dismiss} className={textButton}>
          {decideCopy.whereNone}
        </button>
      </div>
    </section>
  );
}
