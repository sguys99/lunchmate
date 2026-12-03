"use client";
// 결정 시안 B "고르기 표시" (T11.1, D-48 B 세부안).
// - 세 곳이 한 묶음의 라디오처럼 동작한다. 큰 카드는 오른쪽 위 "상세" 옆, 대안은 줄 왼쪽에 44 원형 표시.
// - 고르면 그 표시가 success 체크로 차고, 큰 카드 테두리가 success, 고르지 않은 곳은 흐려진다. 같은 표시를 다시 누르면 취소.
// - 카드 높이가 늘지 않는다(결정 뒤에만 큰 카드 아래 한 줄). D-25 한 화면을 가장 안전하게 지킨다.
// - 약점: 원 하나라 처음 보는 사람에게 "누르면 정해진다"가 덜 분명하다. 그래서 원 옆에 보이는 글자 없이 aria-label과 title로만 설명.
import { Check, MoreHorizontal } from "lucide-react";
import { focusRing } from "@/components/ui/interaction";
import { ALT_LIST, AltRow, TodayHero } from "@/features/rec/today-cards";
import { cn } from "@/lib/utils";
import type { TodayCard } from "@/features/rec/card-model";
import {
  AltHeading,
  bandFor,
  copy,
  HomeFrame,
  NearbyLink,
  useDecideDeck,
  type DecideView,
} from "../shared";
import type { DesignState } from "@/features/design-lab/mock";

function Pick({
  card,
  on,
  onToggle,
  className,
}: {
  card: TodayCard;
  on: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const label = on
    ? copy.decide.cancelOf(card.name)
    : copy.decide.goTo(card.name);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors duration-(--lm-duration-fast) ease-standard",
        focusRing,
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-7 items-center justify-center rounded-full border",
          on
            ? "border-success bg-success-surface text-success"
            : "border-input text-transparent",
        )}
      >
        <Check className="size-4" strokeWidth={2} />
      </span>
    </button>
  );
}

export function DecideB({
  view,
  state,
}: {
  view: DecideView;
  state: DesignState;
}) {
  const d = useDecideDeck(view);
  const heroOn = d.decided === d.hero.id;
  const someone = d.decided !== null;
  return (
    <HomeFrame state={state} band={bandFor(view)}>
      <div
        className={cn(
          "transition-opacity duration-(--lm-duration-base)",
          someone && !heroOn && "opacity-50",
        )}
      >
        <TodayHero
          key={d.hero.id}
          card={d.hero}
          order={copy.home.order(1, 3)}
          why={copy.home.why}
          decided={heroOn}
          more={
            <span className="-mr-2 flex items-center">
              <span
                aria-hidden
                className="inline-flex size-11 items-center justify-center text-muted-foreground"
              >
                <MoreHorizontal className="size-5" strokeWidth={1.5} />
              </span>
              <Pick
                card={d.hero}
                on={heroOn}
                onToggle={() => (heroOn ? d.cancel() : d.decide(0))}
              />
            </span>
          }
          footer={
            heroOn ? (
              <p
                role="status"
                className="mt-2 flex items-center gap-2 type-caption text-success"
              >
                <Check aria-hidden className="size-3.5" strokeWidth={2} />
                {copy.decide.decided}
              </p>
            ) : null
          }
        />
      </div>
      <section className="mt-3">
        <AltHeading />
        <ul className={cn("mt-2", ALT_LIST)}>
          {d.alts.map((c, i) => (
            <li
              key={c.id}
              className={cn(
                "flex items-center transition-opacity duration-(--lm-duration-base)",
                someone && "opacity-50",
              )}
            >
              <Pick
                card={c}
                on={false}
                onToggle={() => d.decide(i + 1)}
                className="ml-1.5"
              />
              <div className="min-w-0 flex-1 [&>button]:pl-1">
                <AltRow
                  card={c}
                  order={copy.home.order(i + 2, 3)}
                  onPromote={() => d.promote(i + 1)}
                />
              </div>
            </li>
          ))}
        </ul>
        <NearbyLink />
      </section>
    </HomeFrame>
  );
}
