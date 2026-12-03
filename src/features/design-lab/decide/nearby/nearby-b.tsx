"use client";
// 근처 목록 시안 B "요약 숫자가 거름망" (T11.1, D-48 목록 B 세부안).
// - 맨 위 숫자 한 줄(가본 곳 9, 좋았던 곳 6, 안 가본 곳 33)이 곧 거름 버튼이다(나 탭 "이번 달 숫자" 줄과 같은 생김, D-12).
//   누르면 그 갈래만, 다시 누르면 전체. 정렬은 갈래에 맞게 자동(가본 곳, 좋았던 곳은 자주 간 순, 나머지는 가까운 순).
// - 행은 한 줄 높이를 줄여 많이 보이게: 이름 앞에 내 표시 아이콘, 메타 "2분 | 한식 | 7번 | 어제". 오른쪽 열 없음.
import { useState } from "react";
import { focusRing } from "@/components/ui/interaction";
import { cn } from "@/lib/utils";
import { NEARBY_COUNTS, NEARBY_ROWS, sortRows, type NearbyRow } from "../mock";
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
type Filter = "visited" | "liked" | "fresh" | null;

function apply(rows: readonly NearbyRow[], f: Filter): NearbyRow[] {
  if (f === "visited")
    return sortRows(
      rows.filter((r) => r.visits > 0),
      "often",
    );
  if (f === "liked")
    return sortRows(
      rows.filter((r) => r.mark === "up" || r.mark === "favorite"),
      "often",
    );
  if (f === "fresh")
    return sortRows(
      rows.filter((r) => r.visits === 0),
      "near",
    );
  return sortRows(rows, "near");
}

export function NearbyB({
  state,
  record,
}: {
  state: DesignState;
  record: boolean;
}) {
  const [filter, setFilter] = useState<Filter>(null);
  const [open, setOpen] = useState<NearbyRow | null>(
    record ? NEARBY_ROWS[2]! : null,
  );
  const cells = [
    { key: "visited", label: n.summary.visited, value: NEARBY_COUNTS.visited },
    { key: "liked", label: n.summary.liked, value: NEARBY_COUNTS.liked },
    { key: "fresh", label: n.summary.fresh, value: NEARBY_COUNTS.fresh },
  ] as const;
  return (
    <NearbyFrame state={state} onShowFresh={() => setFilter("fresh")}>
      <div className="mt-4 grid grid-cols-3 border-y border-border">
        {cells.map((c, i) => {
          const on = filter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(on ? null : c.key)}
              className={cn(
                "flex flex-col items-start gap-1 py-3 text-left transition-colors duration-(--lm-duration-fast)",
                i > 0 && "border-l border-border pl-4",
                focusRing,
              )}
            >
              <span
                className={cn(
                  "type-caption",
                  on
                    ? "text-primary underline underline-offset-4"
                    : "text-muted-foreground",
                )}
              >
                {c.label}
              </span>
              <span
                className={cn(
                  "type-numeric-lg tabular-nums",
                  !on && filter !== null && "text-muted-foreground",
                )}
              >
                {c.value}
                <span className="ml-0.5 type-caption text-muted-foreground">
                  {n.summaryUnit}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 flex min-h-9 items-center type-caption text-muted-foreground">
        {filter === "visited" || filter === "liked"
          ? n.sort.often
          : n.sort.near}
      </p>
      <ul className="flex flex-col">
        {apply(NEARBY_ROWS, filter).map((r) => (
          <RowShell
            key={r.id}
            row={r}
            onOpen={setOpen}
            middle={
              <>
                <span className="flex min-w-0 items-center gap-1.5">
                  <Mark mark={r.mark} compact />
                  <span className="truncate type-label">{r.name}</span>
                </span>
                <Meta
                  parts={[
                    `${r.walk}${n.walkUnit}`,
                    categoryName(r),
                    r.visits > 0 ? n.visits(r.visits) : n.never,
                    agoText(r.lastDaysAgo),
                  ]}
                />
              </>
            }
          />
        ))}
      </ul>
      {open ? <RecordSheet row={open} onClose={() => setOpen(null)} /> : null}
    </NearbyFrame>
  );
}
