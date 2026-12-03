"use client";
// 결정 시안 A "카드 안 버튼" (T11.1, D-48 B 세부안).
// - 큰 카드 숫자 3칸 아래에 전체 폭 테두리 버튼 "여기로 갈게요"(높이 44). 대안 줄 끝에는 44 원형 체크.
// - 누르면 큰 카드 테두리가 success로 바뀌고 버튼 자리가 "오늘 점심으로 정했습니다 | 취소" 한 줄이 된다.
// - 대안 체크를 누르면 그 곳이 큰 카드로 올라오면서 결정된다. 대안과 다시 뽑기는 결정 뒤에도 그대로 둔다(바꾸기 쉬움).
// 가장 분명하지만 큰 카드가 버튼 높이만큼(약 56px) 길어진다(D-25 한 화면 실측 대상).
import { Check } from "lucide-react";
import { buttonClass } from "@/components/ui/button-classes";
import { focusRing } from "@/components/ui/interaction";
import { ALT_LIST, AltRow, TodayHero } from "@/features/rec/today-cards";
import { cn } from "@/lib/utils";
import {
  AltHeading,
  bandFor,
  copy,
  HomeFrame,
  NearbyLink,
  textLink,
  useDecideDeck,
  type DecideView,
} from "../shared";
import type { DesignState } from "@/features/design-lab/mock";

export function DecideA({
  view,
  state,
}: {
  view: DecideView;
  state: DesignState;
}) {
  const d = useDecideDeck(view);
  const heroDecided = d.decided === d.hero.id;
  return (
    <HomeFrame state={state} band={bandFor(view)}>
      <TodayHero
        key={d.hero.id}
        card={d.hero}
        order={copy.home.order(1, 3)}
        why={copy.home.why}
        decided={heroDecided}
        footer={
          heroDecided ? (
            <div
              role="status"
              className="mt-3 flex min-h-11 items-center justify-between gap-3 border-t border-border pt-2"
            >
              <span className="inline-flex items-center gap-2 type-label">
                <Check
                  aria-hidden
                  className="size-4 text-success"
                  strokeWidth={2}
                />
                {copy.decide.decided}
              </span>
              <button
                type="button"
                aria-label={copy.decide.cancelOf(d.hero.name)}
                onClick={d.cancel}
                className={textLink}
              >
                {copy.decide.cancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label={copy.decide.goTo(d.hero.name)}
              onClick={() => d.decide(0)}
              className={cn(buttonClass("secondary"), "mt-3 h-11 w-full")}
            >
              <Check aria-hidden strokeWidth={1.5} />
              {copy.decide.go}
            </button>
          )
        }
      />
      <section className="mt-3">
        <AltHeading />
        <ul className={cn("mt-2", ALT_LIST)}>
          {d.alts.map((c, i) => (
            <li key={c.id} className="flex items-center">
              <div className="min-w-0 flex-1">
                <AltRow
                  card={c}
                  order={copy.home.order(i + 2, 3)}
                  onPromote={() => d.promote(i + 1)}
                />
              </div>
              <button
                type="button"
                aria-label={copy.decide.goTo(c.name)}
                onClick={() => d.decide(i + 1)}
                className={cn(
                  "mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-input text-muted-foreground hover:text-foreground",
                  focusRing,
                )}
              >
                <Check aria-hidden className="size-4" strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
        <NearbyLink />
      </section>
    </HomeFrame>
  );
}
