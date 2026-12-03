"use client";
// 근처 목록 시안 C "두 묶음" (T11.1, D-48 목록 B 세부안).
// - 탭과 정렬 없이 한 화면에 두 묶음: "가본 곳"(자주 간 순)과 "안 가본 곳"(가까운 순). 묶음 머리줄은 위에 붙는다(sticky).
// - 가본 곳 행 오른쪽은 횟수 숫자 + 내 표시, 안 가본 곳 행 오른쪽은 도보 분 숫자. 묶음마다 다른 숫자가 주인공.
// - 고를 것이 없다(조작 0). 대신 목록이 길다: 안 가본 곳은 처음 10곳 + "더 보기"(무한 스크롤 없음, D-12와 같은 규칙).
import { useState } from "react";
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

function Group({
  title,
  hint,
  count,
  children,
}: {
  title: string;
  hint: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6 first:mt-4">
      <h2 className="sticky top-0 z-[1] flex min-h-11 items-center justify-between border-b border-border bg-background">
        <span className="type-label">
          {title}{" "}
          <span className="text-muted-foreground tabular-nums">{count}</span>
        </span>
        <span className="type-caption text-muted-foreground">{hint}</span>
      </h2>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

export function NearbyC({
  state,
  record,
}: {
  state: DesignState;
  record: boolean;
}) {
  const [open, setOpen] = useState<NearbyRow | null>(
    record ? NEARBY_ROWS[2]! : null,
  );
  const visited = sortRows(
    NEARBY_ROWS.filter((r) => r.visits > 0),
    "often",
  );
  const fresh = sortRows(
    NEARBY_ROWS.filter((r) => r.visits === 0),
    "near",
  );
  return (
    <NearbyFrame state={state}>
      <Group
        title={n.sectionVisited}
        hint={n.sectionVisitedHint}
        count={NEARBY_COUNTS.visited}
      >
        {visited.map((r) => (
          <RowShell
            key={r.id}
            row={r}
            onOpen={setOpen}
            middle={
              <>
                <span className="truncate type-label">{r.name}</span>
                <Meta parts={[categoryName(r), agoText(r.lastDaysAgo)]} />
              </>
            }
            right={
              <>
                <span className="type-numeric-md tabular-nums">
                  {r.visits}
                  <span className="ml-0.5 type-caption text-muted-foreground">
                    {n.visitsUnit}
                  </span>
                </span>
                <Mark mark={r.mark} />
              </>
            }
          />
        ))}
      </Group>
      <Group
        title={n.sectionFresh}
        hint={n.sectionFreshHint}
        count={NEARBY_COUNTS.fresh}
      >
        {fresh.map((r) => (
          <RowShell
            key={r.id}
            row={r}
            onOpen={setOpen}
            middle={
              <>
                <span className="truncate type-label">{r.name}</span>
                <Meta parts={[categoryName(r)]} />
              </>
            }
            right={
              <span className={cn("type-numeric-md tabular-nums")}>
                {r.walk}
                <span className="ml-0.5 type-caption text-muted-foreground">
                  {n.walkUnit}
                </span>
              </span>
            }
          />
        ))}
      </Group>
      {open ? <RecordSheet row={open} onClose={() => setOpen(null)} /> : null}
    </NearbyFrame>
  );
}
