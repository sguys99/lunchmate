"use client";
// 근처 식당 목록 시안 공용 틀 (T11.1, D-48 목록 B "전용 화면"의 세부 3안).
// 세 안은 "내 기록(표시, 횟수, 마지막 방문)을 목록에서 어떻게 읽히게 하는가"만 다르다.
// 공통: 머리(뒤로 오늘, 제목, 개수), 4상태, 행을 누르면 그 식당의 내 기록 시트(RecordSheet) + 여기로 갈게요.
// 내 표시 우선순위: 다시 안 갈 곳 > 즐겨찾기 > 최근 평가, 없으면 비움(D-48). 다시 안 갈 곳 줄은 흐리게.
import {
  Ban,
  Check,
  ChevronLeft,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { TabBarView } from "@/components/app-shell/tab-bar";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  LoadingRegion,
  OfflineState,
} from "@/components/states";
import { buttonClass } from "@/components/ui/button-classes";
import { focusRing } from "@/components/ui/interaction";
import { parseDesignState, type DesignState } from "@/features/design-lab/mock";
import { categoryLabel } from "@/features/place/categories";
import { CategoryIllustration } from "@/features/place/illustrations";
import { cn } from "@/lib/utils";
import { copy } from "./shared";
import {
  NEARBY_COUNTS,
  NEARBY_WALK,
  type MyMark,
  type NearbyRow,
} from "./mock";

export { copy };
const n = copy.nearby;

type Raw = Readonly<Record<string, string | readonly string[] | undefined>>;

/** /design-lab/nearby/<a|b|c>?view=list|record&state=... (record: 참프루 기록 시트를 연 채) */
export function parseNearbyParams(raw: Raw): {
  record: boolean;
  state: DesignState;
} {
  const v = raw.view;
  const first = (typeof v === "string" ? v : v?.[0]) ?? "";
  return { record: first === "record", state: parseDesignState(raw) };
}

export function agoText(days: number | null): string | null {
  if (days === null) return null;
  if (days === 0) return copy.ago.today;
  if (days === 1) return copy.ago.yesterday;
  if (days >= 30) return copy.ago.lastMonth;
  return copy.ago.days(days);
}

const MARK_ICON = {
  up: ThumbsUp,
  down: ThumbsDown,
  favorite: Star,
  blocked: Ban,
} as const;

/** 내 표시 한 조각(아이콘 + 낱말). compact면 아이콘만(이름은 sr-only) */
export function Mark({
  mark,
  compact,
  className,
}: {
  mark: MyMark;
  compact?: boolean;
  className?: string;
}) {
  if (!mark) return null;
  const Icon = MARK_ICON[mark];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 type-caption whitespace-nowrap",
        mark === "down" || mark === "blocked"
          ? "text-muted-foreground"
          : "text-foreground",
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={1.5} />
      <span className={compact ? "sr-only" : undefined}>{n.marks[mark]}</span>
    </span>
  );
}

/** 목록 행 공통 껍데기: 아이콘 28 + 가운데 + 오른쪽. 누르면 기록 시트 */
export function RowShell({
  row,
  onOpen,
  middle,
  right,
}: {
  row: NearbyRow;
  onOpen: (row: NearbyRow) => void;
  middle: ReactNode;
  right?: ReactNode;
}) {
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(row)}
        className={cn(
          "flex min-h-16 w-full items-center gap-3 py-2.5 text-left hover:bg-muted/40",
          row.mark === "blocked" && "opacity-50",
          focusRing,
        )}
      >
        <CategoryIllustration
          slug={row.category}
          size={32}
          variant="icon"
          className="shrink-0"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">{middle}</span>
        {right ? (
          <span className="flex shrink-0 flex-col items-end gap-0.5">
            {right}
          </span>
        ) : null}
      </button>
    </li>
  );
}

/** 얇은 세로선으로 나눈 메타 줄(문자 구분자 없음) */
export function Meta({ parts }: { parts: readonly (ReactNode | null)[] }) {
  const shown = parts.filter((p) => p !== null && p !== false);
  return (
    <span className="flex items-center gap-2 type-caption text-muted-foreground tabular-nums">
      {shown.map((p, i) => (
        <span key={i} className="flex items-center gap-2">
          {i > 0 ? <span aria-hidden className="h-2.5 w-px bg-border" /> : null}
          {p}
        </span>
      ))}
    </span>
  );
}

export function categoryName(row: NearbyRow): string {
  return categoryLabel(row.category);
}

/** 그 식당의 내 기록 시트(REC-14 행 누름): 숫자 3칸 + 최근 기록 + 여기로 갈게요(이 시트의 유일한 주 버튼) */
export function RecordSheet({
  row,
  onClose,
}: {
  row: NearbyRow;
  onClose: () => void;
}) {
  const r = copy.record;
  const history = row.history ?? [];
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end desktop:items-center desktop:justify-center">
      <button
        type="button"
        aria-label={r.close}
        onClick={onClose}
        className="absolute inset-0 bg-overlay"
      />
      <section
        role="dialog"
        aria-label={r.label(row.name)}
        className="ob-rise relative max-h-[80dvh] w-full overflow-y-auto rounded-t-sheet bg-popover px-(--lm-layout-gutter) pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground shadow-sheet desktop:max-w-[30rem] desktop:rounded-card"
      >
        <span
          aria-hidden
          className="mx-auto mb-3 block h-1 w-9 rounded-full bg-border desktop:hidden"
        />
        <div className="flex items-center gap-3">
          <CategoryIllustration slug={row.category} size={48} variant="icon" />
          <div className="min-w-0 flex-1">
            <h2 className="type-heading break-keep">{row.name}</h2>
            <Meta parts={[categoryName(row), n.walk(row.walk)]} />
          </div>
          <button
            type="button"
            aria-label={r.close}
            onClick={onClose}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-full text-muted-foreground",
              focusRing,
            )}
          >
            <X aria-hidden className="size-5" strokeWidth={1.5} />
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-[0.9fr_1fr_1.1fr] border-y border-border py-4">
          <div className="flex flex-col gap-1.5">
            <dt className="type-caption text-muted-foreground">{r.visits}</dt>
            <dd className="type-numeric-lg tabular-nums">
              {row.visits}
              <span className="ml-0.5 type-caption text-muted-foreground">
                {n.visitsUnit}
              </span>
            </dd>
          </div>
          <div className="flex flex-col gap-1.5 border-l border-border pl-4">
            <dt className="type-caption text-muted-foreground">{r.last}</dt>
            <dd className="type-label">{agoText(row.lastDaysAgo) ?? "-"}</dd>
          </div>
          <div className="flex flex-col gap-1.5 border-l border-border pl-4">
            <dt className="type-caption text-muted-foreground">{r.mine}</dt>
            <dd>
              {row.mark ? (
                <Mark mark={row.mark} className="type-label" />
              ) : (
                <span className="type-label text-muted-foreground">
                  {r.none}
                </span>
              )}
            </dd>
          </div>
        </dl>

        <h3 className="mt-5 type-caption text-muted-foreground">{r.history}</h3>
        {history.length === 0 ? (
          <p className="mt-2 type-body-sm text-muted-foreground">
            {row.visits === 0 ? r.fresh : r.none}
          </p>
        ) : (
          <ul className="mt-1">
            {history.map((h) => (
              <li
                key={h.date + h.meal}
                className="flex min-h-11 items-center gap-4 border-b border-border last:border-b-0"
              >
                <span className="w-11 type-caption text-muted-foreground tabular-nums">
                  {h.date}
                </span>
                <span className="flex-1 type-body-sm">
                  <Meta
                    parts={[
                      h.meal === "lunch" ? r.lunch : r.dinner,
                      h.source === "rec"
                        ? r.sourceRec
                        : h.source === "poll"
                          ? r.sourcePoll
                          : r.sourceMap,
                    ]}
                  />
                </span>
                {h.rating ? (
                  <Mark mark={h.rating} compact />
                ) : (
                  <span className="type-caption text-muted-foreground">
                    {r.none}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className={cn(buttonClass("primary"), "flex-1")}
          >
            <Check aria-hidden strokeWidth={1.5} />
            {copy.decide.go}
          </button>
          <button
            type="button"
            className={cn(buttonClass("secondary"), "shrink-0 px-4")}
          >
            {copy.home.info}
          </button>
        </div>
      </section>
    </div>
  );
}

/** 화면 틀: 머리 + 상태 + 하단 탭. ready에서만 children */
export function NearbyFrame({
  state,
  onShowFresh,
  children,
}: {
  state: DesignState;
  onShowFresh?: () => void;
  children: ReactNode;
}) {
  const s = n.states;
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-(--lm-layout-max-width) flex-1 flex-col px-(--lm-layout-gutter) pt-1 pb-8 desktop:max-w-(--lm-layout-desktop-list-max-width) desktop:px-10 desktop:pt-6">
        <a
          href="/design-lab/decide/a"
          className={cn(
            "-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-sm px-1 type-label text-muted-foreground",
            focusRing,
          )}
        >
          <ChevronLeft aria-hidden className="size-5" strokeWidth={1.5} />
          {n.back}
        </a>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <h1 className="type-heading">{n.title}</h1>
          <p className="type-caption text-muted-foreground tabular-nums">
            {n.count(NEARBY_WALK, NEARBY_COUNTS.all)}
          </p>
        </div>
        {state === "loading" ? (
          <LoadingRegion label={s.loading} className="mt-5">
            <ListSkeleton bare rows={6} />
          </LoadingRegion>
        ) : state === "error" ? (
          <div className="mt-10">
            <ErrorState title={s.errorTitle} action={{ onClick: () => {} }} />
          </div>
        ) : state === "offline" ? (
          <div className="mt-10">
            <OfflineState title={s.offlineTitle} body={s.offlineBody} />
          </div>
        ) : state === "empty" ? (
          <div className="mt-10">
            <EmptyState
              title={s.emptyTitle}
              body={s.emptyBody}
              visual={<CategoryIllustration slug="hansik" size={72} />}
              action={{
                label: s.emptyAction,
                variant: "secondary",
                onClick: onShowFresh ?? (() => {}),
              }}
            />
          </div>
        ) : (
          children
        )}
      </div>
      <TabBarView activeId="today" preview dock />
    </div>
  );
}
