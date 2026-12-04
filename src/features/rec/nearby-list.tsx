"use client";
// 근처 식당 목록 (T11.5, REC-14, AC-REC-7, D-48 목록 A "숫자 열"). 홈 제목 줄 "근처 N곳 보기"로 연다.
// - 후보는 홈과 같은 카카오 근처 검색 결과(세션 메모리)다. 새로 부르지 않고, 기피 음식과 끼니 성격 필터만 적용한다.
//   다시 안 갈 곳은 빼지 않고 흐리게 둔다(목록은 내 기록을 보는 곳이기도 해서).
// - 내 기록(횟수, 마지막, 내 표시)은 myPlaceTallyAction(본인 행, place_id만)으로 받아 my-tally.ts로 센다. 저장하는 값은 없다.
// - 갈래 탭(전체, 가본 곳, 안 가본 곳) + 정렬(가까운 순, 자주 간 순, 오래 안 간 순). 행 오른쪽 열이 방문 횟수 숫자와 내 표시.
// - 행을 누르면 내 기록 시트(Base UI Drawer): 숫자 3칸 + 최근 기록 + 여기로 갈게요(이 시트의 유일한 주 버튼) + 식당 정보.
// 홈 첫 로드 밖(today-screen이 누른 뒤 lazy로 받는다).
import { useQuery } from "@tanstack/react-query";
import {
  Ban,
  Check,
  ChevronLeft,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { EmptyState, ListSkeleton, LoadingRegion } from "@/components/states";
import { buttonClass } from "@/components/ui/button-classes";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerHandle,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerViewport,
} from "@/components/ui/drawer";
import { focusRing } from "@/components/ui/interaction";
import { homeCopy } from "@/copy/home";
import { nearbyCopy as copy } from "@/copy/nearby";
import { categoryLabel } from "@/features/place/categories";
import { CategoryIllustration } from "@/features/place/illustrations";
import { tallyPlaces, type MyMark } from "@/features/place/my-tally";
import { track } from "@/lib/analytics/track";
import type { KakaoRestaurant } from "@/lib/kakao/local";
import { EMPTY_TALLY, shapeRows, type NearbyRow as Row } from "./nearby-rows";
import { naverPlaceSearchUrl } from "@/lib/naver/directions";
import { dbKeys } from "@/lib/query/db-keys";
import { read } from "@/lib/read";
import type { Meal } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { DecideTarget } from "./use-decision";

type Tab = "all" | "visited" | "fresh";
type Sort = "near" | "often" | "stale";

export type NearbyListProps = {
  /** 기피 음식, 끼니 성격을 뺀 행(engine.nearbyRows). 홈이 개수와 함께 계산해 넘긴다 */
  base: readonly Omit<Row, "tally">[];
  placesById: ReadonlyMap<string, KakaoRestaurant>;
  meal: Meal;
  walk: number;
  signedIn: boolean;
  online: boolean;
  decidedId: string | null;
  busy: boolean;
  onDecide: (target: DecideTarget) => void;
  onCancel: (target: DecideTarget) => void;
  onBack: () => void;
};

const MARK_ICON = {
  up: ThumbsUp,
  down: ThumbsDown,
  favorite: Star,
  blocked: Ban,
} as const;

function Mark({ mark, className }: { mark: MyMark; className?: string }) {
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
      {copy.marks[mark]}
    </span>
  );
}

function Meta({ parts }: { parts: readonly (string | null)[] }) {
  const shown = parts.filter((p): p is string => Boolean(p));
  return (
    <span className="flex min-w-0 items-center gap-2 type-caption text-muted-foreground tabular-nums">
      {shown.map((p, i) => (
        <span key={p} className="flex items-center gap-2 whitespace-nowrap">
          {i > 0 ? <span aria-hidden className="h-2.5 w-px bg-border" /> : null}
          {p}
        </span>
      ))}
    </span>
  );
}

export default function NearbyList(props: NearbyListProps) {
  const { meal, signedIn, online, decidedId } = props;
  const [tab, setTab] = useState<Tab>("all");
  const [sort, setSort] = useState<Sort>("near");
  const [openId, setOpenId] = useState<string | null>(null);
  const titleId = useId();

  const { base } = props;
  const ids = useMemo(() => base.map((r) => r.id), [base]);
  const tallyQuery = useQuery({
    queryKey: [...dbKeys.myVisitsAll, "tally", [...ids].sort().join(",")],
    queryFn: () => read("myPlaceTallyAction", { placeIds: ids }),
    enabled: signedIn && online && ids.length > 0,
    staleTime: 60_000,
  });
  const tallies = useMemo(() => {
    const d = tallyQuery.data;
    if (!d || !d.signedIn) return null;
    return tallyPlaces(
      ids,
      d.visits,
      new Set(d.favorites),
      new Set(d.blocked),
      d.today,
    );
  }, [tallyQuery.data, ids]);
  const rows: Row[] = useMemo(
    () => base.map((r) => ({ ...r, tally: tallies?.get(r.id) ?? null })),
    [base, tallies],
  );
  const visitedCount = rows.filter((r) => (r.tally?.visits ?? 0) > 0).length;
  const counts = {
    all: rows.length,
    visited: visitedCount,
    fresh: rows.length - visitedCount,
  };
  const shown = shapeRows(rows, tab, sort);
  const loading = signedIn && online && ids.length > 0 && tallyQuery.isPending;

  // 열 때 한 번: 숫자만(PRD 10.2). 내 기록이 오거나(로그인) 실패하면 그때 보낸다
  const sent = useRef(false);
  const ready =
    !signedIn || tallies !== null || tallyQuery.isError || ids.length === 0;
  useEffect(() => {
    if (sent.current || !ready) return;
    sent.current = true;
    track({
      name: "nearby_list_opened",
      properties: { total: rows.length, visited_count: visitedCount },
    });
  }, [ready, rows.length, visitedCount]);

  const open = rows.find((r) => r.id === openId) ?? null;

  return (
    <section aria-labelledby={titleId} className="flex flex-col pb-8">
      <button
        type="button"
        onClick={props.onBack}
        aria-label={copy.backLabel}
        className={cn(
          "-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-sm px-1 type-label text-muted-foreground hover:text-foreground",
          focusRing,
        )}
      >
        <ChevronLeft aria-hidden className="size-5" strokeWidth={1.5} />
        {copy.back}
      </button>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <h1 id={titleId} className="type-heading">
          {copy.title}
        </h1>
        <p className="type-caption text-muted-foreground tabular-nums">
          {copy.count(props.walk, rows.length)}
        </p>
      </div>

      {signedIn ? (
        <div
          role="tablist"
          aria-label={copy.tabsLabel}
          className="mt-4 grid grid-cols-3 border-b border-border"
        >
          {(["all", "visited", "fresh"] as const).map((t) => {
            const on = t === tab;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                onClick={() => setTab(t)}
                onKeyDown={(e) => {
                  const order = ["all", "visited", "fresh"] as const;
                  const i = order.indexOf(t);
                  const next =
                    e.key === "ArrowRight"
                      ? order[(i + 1) % 3]
                      : e.key === "ArrowLeft"
                        ? order[(i + 2) % 3]
                        : null;
                  if (!next) return;
                  e.preventDefault();
                  setTab(next);
                  (
                    e.currentTarget.parentElement?.children[
                      order.indexOf(next)
                    ] as HTMLElement | undefined
                  )?.focus();
                }}
                className={cn(
                  "relative h-12 type-label transition-colors duration-(--lm-duration-fast) motion-reduce:transition-none",
                  on
                    ? "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-foreground"
                    : "text-muted-foreground",
                  focusRing,
                )}
              >
                {copy.tabs[t]}{" "}
                <span className="tabular-nums">{loading ? "" : counts[t]}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 border-y border-border py-3 type-body-sm text-muted-foreground">
          {copy.states.signedOut}
        </p>
      )}

      <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
        <p className="type-caption text-muted-foreground">
          {copy.mealOnly[meal]}
        </p>
        {signedIn ? (
          <label className="relative inline-flex items-center">
            <span className="sr-only">{copy.sortLabel}</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className={cn(
                "h-11 appearance-none rounded-sm bg-transparent pl-2 text-right type-caption text-foreground underline decoration-border underline-offset-4",
                focusRing,
              )}
            >
              {(["near", "often", "stale"] as const).map((s) => (
                <option key={s} value={s}>
                  {copy.sort[s]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {tallyQuery.isError ? (
        <p role="status" className="type-caption text-destructive">
          {copy.states.recordError}
        </p>
      ) : null}

      {loading ? (
        <LoadingRegion label={copy.states.loading} className="mt-2">
          <ListSkeleton bare rows={6} />
        </LoadingRegion>
      ) : shown.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title={
              tab === "visited"
                ? copy.states.emptyVisited
                : copy.states.emptyFresh
            }
            body={
              tab === "visited"
                ? copy.states.emptyVisitedBody
                : copy.states.emptyFreshBody
            }
            visual={<CategoryIllustration slug="hansik" size={72} />}
            action={{
              label:
                tab === "visited" ? copy.states.showFresh : copy.states.showAll,
              variant: "secondary",
              onClick: () => setTab(tab === "visited" ? "fresh" : "all"),
            }}
          />
        </div>
      ) : (
        <ul role={signedIn ? "tabpanel" : undefined} className="flex flex-col">
          {shown.map((r) => {
            const t = r.tally;
            const blocked = t?.mark === "blocked";
            const decided = decidedId === r.id;
            return (
              <li key={r.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setOpenId(r.id)}
                  className={cn(
                    "flex min-h-16 w-full items-center gap-3 py-2.5 text-left hover:bg-muted/40 active:bg-muted/40",
                    blocked && "opacity-50",
                    focusRing,
                  )}
                >
                  <CategoryIllustration
                    slug={r.category}
                    size={32}
                    variant="icon"
                    className="shrink-0"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate type-label">{r.name}</span>
                    <Meta
                      parts={[
                        `${r.walk}${copy.walkUnit}`,
                        categoryLabel(r.category),
                        t?.daysAgo != null ? copy.ago(t.daysAgo) : null,
                      ]}
                    />
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5">
                    {decided ? (
                      <span className="inline-flex items-center gap-1 type-caption text-success">
                        <Check
                          aria-hidden
                          className="size-3.5"
                          strokeWidth={2}
                        />
                        {copy.decided(homeCopy.today.meal[meal])}
                      </span>
                    ) : null}
                    {!signedIn ? null : t && t.visits > 0 ? (
                      <>
                        <span className="type-numeric-md tabular-nums">
                          {t.visits}
                          <span className="ml-0.5 type-caption text-muted-foreground">
                            {copy.visitsUnit}
                          </span>
                        </span>
                        <Mark mark={t.mark} />
                      </>
                    ) : t?.mark ? (
                      <Mark mark={t.mark} />
                    ) : decided ? null : (
                      <span className="type-caption text-muted-foreground">
                        {copy.never}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open ? (
        <RecordSheet
          row={open}
          signedIn={signedIn}
          decided={decidedId === open.id}
          busy={props.busy}
          position={props.placesById.get(open.id)?.position ?? null}
          onClose={() => setOpenId(null)}
          onDecide={() => {
            props.onDecide({
              id: open.id,
              name: open.name,
              placeUrl: open.placeUrl,
            });
            setOpenId(null);
          }}
          onCancel={() =>
            props.onCancel({
              id: open.id,
              name: open.name,
              placeUrl: open.placeUrl,
            })
          }
        />
      ) : null}
    </section>
  );
}

function RecordSheet({
  row,
  signedIn,
  decided,
  busy,
  position,
  onClose,
  onDecide,
  onCancel,
}: {
  row: Row;
  signedIn: boolean;
  decided: boolean;
  busy: boolean;
  position: KakaoRestaurant["position"] | null;
  onClose: () => void;
  onDecide: () => void;
  onCancel: () => void;
}) {
  const r = copy.record;
  const t = row.tally ?? EMPTY_TALLY;
  const titleId = useId();
  return (
    <Drawer open onOpenChange={(o) => (o ? null : onClose())}>
      <DrawerPortal>
        <DrawerBackdrop className="z-[60]" />
        <DrawerViewport className="z-[70] min-[64rem]:items-center min-[64rem]:p-8">
          <DrawerPopup
            aria-labelledby={titleId}
            className={cn(
              "max-h-[92dvh] border-t border-border data-ending-style:duration-(--lm-duration-fast) data-ending-style:ease-exit",
              "min-[64rem]:max-h-[85dvh] min-[64rem]:max-w-md min-[64rem]:rounded-card min-[64rem]:border min-[64rem]:shadow-none",
            )}
          >
            <DrawerHandle className="mt-3 mb-0 h-1 w-9 min-[64rem]:hidden" />
            <div className="flex items-center gap-3 px-7 pt-3 max-[23.75rem]:px-5 min-[64rem]:pt-6">
              <CategoryIllustration
                slug={row.category}
                size={48}
                variant="icon"
              />
              <div className="min-w-0 flex-1">
                <DrawerTitle
                  id={titleId}
                  className="type-heading break-keep outline-none"
                >
                  {row.name}
                </DrawerTitle>
                <Meta parts={[categoryLabel(row.category), r.walk(row.walk)]} />
              </div>
              <DrawerClose
                aria-label={r.close}
                className={cn(
                  "-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground",
                  focusRing,
                )}
              >
                <X aria-hidden className="size-5" strokeWidth={1.5} />
              </DrawerClose>
            </div>

            <div className="overflow-y-auto px-7 pb-2 max-[23.75rem]:px-5">
              {signedIn ? (
                <>
                  <dl className="mt-5 grid grid-cols-[0.9fr_1fr_1.1fr] border-y border-border py-4">
                    <div className="flex flex-col gap-1.5">
                      <dt className="type-caption text-muted-foreground">
                        {r.visits}
                      </dt>
                      <dd className="type-numeric-lg tabular-nums">
                        {t.visits}
                        <span className="ml-0.5 type-caption text-muted-foreground">
                          {copy.visitsUnit}
                        </span>
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1.5 border-l border-border pl-4">
                      <dt className="type-caption text-muted-foreground">
                        {r.last}
                      </dt>
                      <dd className="type-label">
                        {t.daysAgo == null ? "-" : copy.ago(t.daysAgo)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1.5 border-l border-border pl-4">
                      <dt className="type-caption text-muted-foreground">
                        {r.mine}
                      </dt>
                      <dd>
                        {t.mark ? (
                          <Mark mark={t.mark} className="type-label" />
                        ) : (
                          <span className="type-label text-muted-foreground">
                            {r.none}
                          </span>
                        )}
                      </dd>
                    </div>
                  </dl>
                  <h3 className="mt-5 type-caption text-muted-foreground">
                    {r.history}
                  </h3>
                  {t.history.length === 0 ? (
                    <p className="mt-2 type-body-sm text-muted-foreground">
                      {r.fresh}
                    </p>
                  ) : (
                    <ul className="mt-1">
                      {t.history.map((h, i) => (
                        <li
                          key={`${h.visitedOn}-${h.meal}-${i}`}
                          className="flex min-h-11 items-center gap-4 border-b border-border last:border-b-0"
                        >
                          <span className="w-12 type-caption text-muted-foreground tabular-nums">
                            {h.visitedOn.slice(5).replace("-", ".")}
                          </span>
                          <span className="flex-1">
                            <Meta
                              parts={[r.meal[h.meal], r.source[h.source]]}
                            />
                          </span>
                          {h.status === "not_visited" ? (
                            <span className="type-caption text-muted-foreground">
                              {r.notVisited}
                            </span>
                          ) : h.rating ? (
                            <Mark mark={h.rating} />
                          ) : (
                            <span className="type-caption text-muted-foreground">
                              {r.none}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : null}
            </div>

            <div className="flex shrink-0 gap-2 border-t border-border bg-popover px-7 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] max-[23.75rem]:px-5 min-[64rem]:rounded-b-card min-[64rem]:pb-5">
              {decided ? (
                <button
                  type="button"
                  aria-disabled={busy || undefined}
                  onClick={busy ? undefined : onCancel}
                  className={cn(buttonClass("secondary"), "flex-1")}
                >
                  {r.cancel}
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={r.goTo(row.name)}
                  aria-disabled={busy || undefined}
                  onClick={busy ? undefined : onDecide}
                  className={cn(buttonClass("primary"), "flex-1")}
                >
                  <Check aria-hidden strokeWidth={1.5} />
                  {r.go}
                </button>
              )}
              {position ? (
                <a
                  href={naverPlaceSearchUrl(row.name, position)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={r.infoOf(row.name)}
                  className={cn(buttonClass("secondary"), "shrink-0 px-4")}
                >
                  {r.info}
                </a>
              ) : null}
            </div>
            {decided ? (
              <p role="status" className="sr-only">
                {r.decided}
              </p>
            ) : null}
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}
