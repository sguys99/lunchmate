"use client";
// 결정 버튼 시안 공용 틀 (T11.1, D-48 결정 B "카드마다 체크"의 세부 3안).
// 실제 홈 부품(TodayHero, AltRow, ALT_LIST, BottomDock, MealToggle, 하단 탭)을 그대로 쓰고
// 세 안은 "결정을 카드 어디에, 어떤 모양으로 두는가"만 다르다. 기준 위치 칩만 정적 모형이다(실제 칩은 위치 상태가 필요).
// 하단 행동 줄은 지금 홈과 같다(길찾기가 화면의 유일한 올리브 면 버튼).
import {
  ChevronDown,
  Dices,
  MapPin,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Utensils,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { TabBarView } from "@/components/app-shell/tab-bar";
import { ErrorState, OfflineState, EmptyState } from "@/components/states";
import { buttonClass } from "@/components/ui/button-classes";
import { focusRing, hitArea44 } from "@/components/ui/interaction";
import { decideLabCopy } from "@/copy/design-lab-decide";
import { parseDesignState, type DesignState } from "@/features/design-lab/mock";
import { CategoryIllustration } from "@/features/place/illustrations";
import {
  BottomDock,
  TodayPicksSkeleton,
  ActionBarSkeleton,
} from "@/features/rec/today-cards";
import { MealToggle } from "@/features/rec/today-header";
import { StateCard } from "@/features/rec/today-states";
import { cn } from "@/lib/utils";
import { DECIDE_CARDS, NEARBY_TOTAL } from "./mock";

export const copy = decideLabCopy;
export const [HERO, ALT1, ALT2] = DECIDE_CARDS;

/* ---------- 쿼리 ---------- */
// /design-lab/decide/<a|b|c>?view=home|decided|same|where&state=ready|loading|empty|error|offline
//   home 결정 전 / decided 결정 뒤 / same 같은 날 식후 질문(FB-01, 14시 뒤) / where 결정 없이 지난 끼니(FB-08)
export type DecideView = "home" | "decided" | "same" | "where";
const VIEWS: readonly DecideView[] = ["home", "decided", "same", "where"];

type Raw = Readonly<Record<string, string | readonly string[] | undefined>>;

export function parseDecideParams(raw: Raw): {
  view: DecideView;
  state: DesignState;
} {
  const v = raw.view;
  const first = ((typeof v === "string" ? v : v?.[0]) ?? "")
    .trim()
    .toLowerCase();
  return {
    view: (VIEWS as readonly string[]).includes(first)
      ? (first as DecideView)
      : "home",
    state: parseDesignState(raw),
  };
}

/* ---------- 조각 ---------- */

export const textLink = cn(
  "inline-flex items-center rounded-sm type-caption text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground",
  hitArea44,
  focusRing,
);

/** 홈 머리(기준 위치 칩 모형 + 끼니 토글 + 제목 줄) */
function Header() {
  const [meal, setMeal] = useState<"lunch" | "dinner">("lunch");
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 type-label">
          <MapPin aria-hidden className="size-4" strokeWidth={1.5} />
          {copy.home.place}
          <ChevronDown aria-hidden className="size-4" strokeWidth={1.5} />
        </span>
        <MealToggle meal={meal} onChange={setMeal} className="-mr-2 shrink-0" />
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="type-heading">{copy.home.title}</h1>
        <p className="type-caption text-muted-foreground">{copy.home.date}</p>
      </div>
    </header>
  );
}

/** 대안 목록 제목 줄(오른쪽 같이 정하기 두 진입점) */
export function AltHeading() {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <h2 className="type-caption text-muted-foreground">
        {copy.home.alternatives}
      </h2>
      <span className="flex items-center gap-5">
        <span className={textLink}>{copy.home.poll}</span>
        <span className={textLink}>{copy.home.party}</span>
      </span>
    </div>
  );
}

/** 대안 아래 근처 목록 진입(REC-14). 세 안 공통 */
export function NearbyLink() {
  return (
    <div className="mt-1 flex justify-end">
      <a href="/design-lab/nearby/a" className={textLink}>
        {copy.home.nearby(NEARBY_TOTAL)}
      </a>
    </div>
  );
}

/** 같은 날 식후 질문 띠(FB-01 같은 날, D-48). 지금 어제 띠와 같은 모양 */
export function SameDayBand() {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-3 border-y border-border">
      {done ? (
        <p
          role="status"
          className="flex min-h-11 items-center gap-2 py-1 type-body-sm"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-success" />
          {copy.bands.thanks}
        </p>
      ) : (
        <div className="flex min-h-16 items-center gap-3 py-2.5">
          <CategoryIllustration slug={HERO.category} size={36} />
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <h2 className="type-body-sm break-keep">
              {copy.bands.same(HERO.name)}
            </h2>
            <button
              type="button"
              onClick={() => setDone(true)}
              className={cn(textLink, "h-7")}
            >
              {copy.bands.notVisited}
            </button>
          </div>
          <Thumb kind="up" onClick={() => setDone(true)} />
          <Thumb kind="down" onClick={() => setDone(true)} />
        </div>
      )}
    </div>
  );
}

function Thumb({
  kind,
  onClick,
}: {
  kind: "up" | "down";
  onClick: () => void;
}) {
  const Icon = kind === "up" ? ThumbsUp : ThumbsDown;
  return (
    <button
      type="button"
      aria-label={copy.bands[kind]}
      onClick={onClick}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card hover:bg-muted",
        focusRing,
      )}
    >
      <Icon aria-hidden className="size-[1.125rem]" strokeWidth={1.5} />
    </button>
  );
}

/**
 * 결정 없이 지난 끼니 띠(FB-08, D-48): 추천했던 세 곳 + 다른 곳 + 안 먹었어요. 고르면 같은 띠가 👍/👎를 묻는다.
 * 칩은 결정과 같은 동작이라 테두리 칩(포인트 면 없음).
 */
export function WhereBand() {
  const [picked, setPicked] = useState<string | null>(null);
  if (picked) {
    return (
      <div className="mt-3 border-y border-border">
        <div className="flex min-h-16 items-center gap-3 py-2.5">
          <h2 className="min-w-0 flex-1 type-body-sm break-keep">
            {copy.bands.same(picked)}
          </h2>
          <Thumb kind="up" onClick={() => setPicked(null)} />
          <Thumb kind="down" onClick={() => setPicked(null)} />
        </div>
      </div>
    );
  }
  return (
    <div className="mt-3 border-y border-border py-2.5">
      <div className="flex min-h-9 items-center gap-3">
        <span
          aria-hidden
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-input text-muted-foreground"
        >
          <Utensils className="size-4" strokeWidth={1.5} />
        </span>
        <h2 className="type-body-sm">{copy.bands.where}</h2>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 pl-12">
        {DECIDE_CARDS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setPicked(c.name)}
            className={cn(
              "inline-flex h-11 max-w-full items-center rounded-full border border-input px-3.5 type-label",
              focusRing,
            )}
          >
            <span className="truncate">{c.name}</span>
          </button>
        ))}
        <a href="/design-lab/nearby/a" className={cn(textLink, "px-1")}>
          {copy.bands.whereOther}
        </a>
        <button type="button" className={cn(textLink, "px-1")}>
          {copy.bands.whereNone}
        </button>
      </div>
    </div>
  );
}

/** 지금 홈과 같은 하단 행동 줄 */
function Dock() {
  return (
    <BottomDock label={copy.home.dock}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={cn(buttonClass("primary"), "min-w-0 flex-1")}
        >
          {copy.home.directions}
        </button>
        <button
          type="button"
          className={cn(buttonClass("secondary"), "shrink-0 px-4")}
        >
          {copy.home.info}
        </button>
        <button
          type="button"
          aria-label={copy.home.justPick}
          className={cn(buttonClass("secondary", "icon"), "shrink-0")}
        >
          <Dices aria-hidden strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label={copy.home.reroll}
          className={cn(buttonClass("secondary", "icon"), "shrink-0")}
        >
          <RotateCcw aria-hidden strokeWidth={1.5} />
        </button>
      </div>
    </BottomDock>
  );
}

/**
 * 홈 틀. ready에서만 deck(시안 부분)을 그리고, 나머지 상태는 지금 홈과 같은 상태 카드.
 * band는 머리 바로 아래(피드백 띠 자리).
 */
export function HomeFrame({
  state,
  band,
  children,
}: {
  state: DesignState;
  band?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-(--lm-layout-max-width) flex-1 flex-col px-(--lm-layout-gutter) pt-3 desktop:max-w-(--lm-layout-desktop-list-max-width) desktop:px-10 desktop:pt-8">
        <Header />
        {state === "offline" ? null : band}
        {state === "loading" ? (
          <>
            <TodayPicksSkeleton label={copy.states.loading} className="mt-3" />
            <ActionBarSkeleton />
          </>
        ) : state === "empty" ? (
          <StateCard>
            <EmptyState
              title={copy.states.emptyTitle}
              body={copy.states.emptyBody}
              visual={<CategoryIllustration slug="gukbap" />}
              action={{
                label: copy.states.emptyAction,
                variant: "primary",
                onClick: () => {},
              }}
            />
          </StateCard>
        ) : state === "error" ? (
          <StateCard>
            <ErrorState action={{ onClick: () => {} }} />
          </StateCard>
        ) : state === "offline" ? (
          <StateCard>
            <OfflineState
              title={copy.states.offlineTitle}
              body={copy.states.offlineBody}
            />
          </StateCard>
        ) : (
          <>
            <div className="lm-today-deck mt-3 flex flex-col pb-2">
              {children}
            </div>
            <Dock />
          </>
        )}
      </div>
      <TabBarView activeId="today" preview dock />
    </div>
  );
}

/* ---------- 세 안 공통 상태 ---------- */

/**
 * 카드 순서와 결정. 대안에서 결정하면 그 곳이 큰 카드 자리로 올라온다(지금 홈의 자리 바꿈과 같은 규칙).
 * 같은 끼니에 다른 곳을 고르면 앞 결정은 사라진다(REC-13).
 */
export function useDecideDeck(view: DecideView) {
  const [order, setOrder] = useState<readonly number[]>([0, 1, 2]);
  const [decided, setDecided] = useState<string | null>(
    view === "decided" || view === "same" ? HERO.id : null,
  );
  const cards = order.map((i) => DECIDE_CARDS[i]!);
  const promote = (altIndex: number) =>
    setOrder((o) => [o[altIndex]!, ...o.filter((_, i) => i !== altIndex)]);
  return {
    hero: cards[0]!,
    alts: cards.slice(1),
    decided,
    decide: (altIndex: number) => {
      if (altIndex > 0) promote(altIndex);
      setDecided(cards[altIndex]!.id);
    },
    promote,
    cancel: () => setDecided(null),
  };
}

export function bandFor(view: DecideView): ReactNode {
  if (view === "same") return <SameDayBand />;
  if (view === "where") return <WhereBand />;
  return null;
}
