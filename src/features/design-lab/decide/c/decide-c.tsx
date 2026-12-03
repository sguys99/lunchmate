"use client";
// 결정 시안 C "묻는 한 줄" (T11.1, D-48 B 세부안).
// - 큰 카드 맨 아래 헤어라인 한 줄 "오늘 여기로 갈까요?" + 오른쪽 작은 테두리 버튼 "갈게요". 대안 줄 끝에도 글자 버튼 "갈게요".
// - 결정하면 그 한 줄이 "12시 5분에 정했습니다 | 취소"로 바뀌고, 대안 두 곳은 "다른 곳으로 바꾸기" 한 줄로 접힌다.
//   고르기를 마친 화면이 조용해진다(결정 앱의 끝맺음). 펼치면 대안이 다시 보인다.
// - 큰 카드가 한 줄(44)만큼 길어진다. 글자로 묻기 때문에 무엇이 일어나는지 가장 분명하다.
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { focusRing, hitArea44 } from "@/components/ui/interaction";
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

const goButton = cn(
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-input px-3.5 type-label hover:bg-muted",
  hitArea44,
  focusRing,
);

export function DecideC({
  view,
  state,
}: {
  view: DecideView;
  state: DesignState;
}) {
  const d = useDecideDeck(view);
  const [showAlts, setShowAlts] = useState(false);
  const heroOn = d.decided === d.hero.id;
  return (
    <HomeFrame state={state} band={bandFor(view)}>
      <TodayHero
        key={d.hero.id}
        card={d.hero}
        order={copy.home.order(1, 3)}
        why={copy.home.why}
        decided={heroOn}
        footer={
          <div
            role={heroOn ? "status" : undefined}
            className="mt-3 flex min-h-11 items-center justify-between gap-3 border-t border-border pt-2"
          >
            {heroOn ? (
              <>
                <span className="inline-flex items-center gap-2 type-body-sm">
                  <Check
                    aria-hidden
                    className="size-4 text-success"
                    strokeWidth={2}
                  />
                  {copy.decide.decidedAt}
                </span>
                <button
                  type="button"
                  aria-label={copy.decide.cancelOf(d.hero.name)}
                  onClick={() => {
                    d.cancel();
                    setShowAlts(false);
                  }}
                  className={textLink}
                >
                  {copy.decide.cancel}
                </button>
              </>
            ) : (
              <>
                <span className="type-body-sm text-muted-foreground">
                  {copy.decide.question}
                </span>
                <button
                  type="button"
                  aria-label={copy.decide.goTo(d.hero.name)}
                  onClick={() => d.decide(0)}
                  className={goButton}
                >
                  {copy.decide.goShort}
                </button>
              </>
            )}
          </div>
        }
      />
      {heroOn && !showAlts ? (
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setShowAlts(true)}
          className={cn(textLink, "mt-2 gap-1 self-start")}
        >
          {copy.decide.switchOther}
          <ChevronDown aria-hidden className="size-3.5" strokeWidth={1.5} />
        </button>
      ) : (
        <section className="lm-today-why mt-3">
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
                  onClick={() => {
                    d.decide(i + 1);
                    setShowAlts(false);
                  }}
                  className={cn(goButton, "mr-3")}
                >
                  {copy.decide.goShort}
                </button>
              </li>
            ))}
          </ul>
          <NearbyLink />
        </section>
      )}
    </HomeFrame>
  );
}
