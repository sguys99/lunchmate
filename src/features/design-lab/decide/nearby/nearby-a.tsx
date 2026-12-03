"use client";
// 근처 목록 시안 A "숫자 열" (T11.1, D-48 목록 B 세부안).
// - 갈래 탭 3개(전체, 가본 곳, 안 가본 곳, 각 개수) + 오른쪽 정렬 고르기.
// - 행 오른쪽 열에 방문 횟수를 숫자(numeric-md)로 크게, 그 아래 내 표시. 안 가본 곳은 "안 가봄" caption.
//   가운데는 이름 + "2분 | 한식 | 어제" 메타. 숫자 열이 세로로 줄을 맞춰 "자주 가는 곳"이 한눈에 읽힌다.
import { useState } from "react";
import { focusRing } from "@/components/ui/interaction";
import { cn } from "@/lib/utils";
import {
  NEARBY_COUNTS,
  NEARBY_ROWS,
  filterRows,
  sortRows,
  type NearbyRow,
  type NearbySort,
  type NearbyTab,
} from "../mock";
import {
  agoText,
  categoryName,
  copy,
  Mark,
  Meta,
  NearbyFrame,
  RecordSheet,
  RowShell,
} from "../nearby-shared";
import type { DesignState } from "@/features/design-lab/mock";

const n = copy.nearby;
const TABS: readonly NearbyTab[] = ["all", "visited", "fresh"];

export function NearbyA({
  state,
  record,
}: {
  state: DesignState;
  record: boolean;
}) {
  const [tab, setTab] = useState<NearbyTab>("all");
  const [sort, setSort] = useState<NearbySort>("near");
  const [open, setOpen] = useState<NearbyRow | null>(
    record ? NEARBY_ROWS[2]! : null,
  );
  const rows = sortRows(filterRows(NEARBY_ROWS, tab), sort);
  return (
    <NearbyFrame state={state} onShowFresh={() => setTab("fresh")}>
      <div
        role="tablist"
        aria-label={n.tabsLabel}
        className="mt-4 grid grid-cols-3 border-b border-border"
      >
        {TABS.map((t) => {
          const on = t === tab;
          const count =
            t === "all"
              ? NEARBY_COUNTS.all
              : t === "visited"
                ? NEARBY_COUNTS.visited
                : NEARBY_COUNTS.fresh;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t)}
              className={cn(
                "relative h-12 type-label transition-colors duration-(--lm-duration-fast)",
                on
                  ? "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-foreground"
                  : "text-muted-foreground",
                focusRing,
              )}
            >
              {n.tabs[t]} <span className="tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex min-h-11 items-center justify-between">
        <p className="type-caption text-muted-foreground">{n.lunchOnly}</p>
        <label className="relative inline-flex items-center">
          <span className="sr-only">{n.sortLabel}</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as NearbySort)}
            className={cn(
              "h-11 appearance-none rounded-sm bg-transparent pr-1 text-right type-caption text-foreground underline decoration-border underline-offset-4",
              focusRing,
            )}
          >
            {(["near", "often", "stale"] as const).map((s) => (
              <option key={s} value={s}>
                {n.sort[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul role="tabpanel" className="flex flex-col">
        {rows.map((r) => (
          <RowShell
            key={r.id}
            row={r}
            onOpen={setOpen}
            middle={
              <>
                <span className="truncate type-label">{r.name}</span>
                <Meta
                  parts={[
                    `${r.walk}${n.walkUnit}`,
                    categoryName(r),
                    agoText(r.lastDaysAgo),
                  ]}
                />
              </>
            }
            right={
              r.visits > 0 ? (
                <>
                  <span className="type-numeric-md tabular-nums">
                    {r.visits}
                    <span className="ml-0.5 type-caption text-muted-foreground">
                      {n.visitsUnit}
                    </span>
                  </span>
                  <Mark mark={r.mark} />
                </>
              ) : (
                <span className="type-caption text-muted-foreground">
                  {n.never}
                </span>
              )
            }
          />
        ))}
      </ul>
      {open ? <RecordSheet row={open} onClose={() => setOpen(null)} /> : null}
    </NearbyFrame>
  );
}
