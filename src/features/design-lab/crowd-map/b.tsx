"use client";
// 모두의 지도 시안 B "알약 핀에 저장 꼬리표" (T12.4).
// - 마커: 내 지도와 같은 도보 분 알약을 그대로 두고, 숫자가 있는 곳만 알약 오른쪽 위에 진한 꼬리표 "★ 41"을 붙인다.
//   지도 모양이 바뀌지 않아 익숙하고, 숫자가 없는 곳도 그대로 보인다(빈 곳 판단은 내 지도와 같음).
// - 전환: 시트 머리 첫 줄의 밑줄 탭(데스크톱도 같은 자리).
// - 순위: 표. 저장, 단골, 이번 주 세 칸을 열로 맞춰 위아래로 비교한다. 빈 칸은 그리지 않는다.
import { Star } from "lucide-react";
import { focusRing } from "@/components/ui/interaction";
import { rowPress } from "@/components/ui/row-press";
import { crowdLabCopy } from "@/copy/design-lab-crowd";
import { ClusterPill, WalkPill } from "@/features/design-lab/map/b/map-b";
import { cn } from "@/lib/utils";
import type { CrowdPlace } from "./crowd";
import type { MapLabParams } from "@/features/design-lab/map/shared/params";
import { CrowdScreen, type CrowdVariant } from "./screen";

const copy = crowdLabCopy;
const n = copy.numbers;
const COLS =
  "grid grid-cols-[1.25rem_minmax(0,1fr)_2.75rem_2.75rem_3.25rem] items-center gap-x-2";

function SaveTag({ saves }: { saves: number }) {
  return (
    <span className="pointer-events-none absolute -top-3 -right-2 flex h-5 items-center gap-0.5 rounded-chip bg-foreground px-1.5 type-caption font-semibold text-background tabular-nums">
      <Star aria-hidden className="size-3 fill-current" strokeWidth={0} />
      <span className="sr-only">{n.saves}</span>
      {saves}
    </span>
  );
}

function Cell({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="text-right type-body-sm text-foreground tabular-nums">
      {value === null ? null : (
        <>
          <span className="sr-only">{label} </span>
          {value}
        </>
      )}
    </span>
  );
}

function Ranking({
  rows,
  selectedId,
  onSelect,
}: {
  rows: readonly CrowdPlace[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-col">
      <div
        aria-hidden
        className={cn(
          COLS,
          "border-b border-border pb-2 type-caption text-muted-foreground",
        )}
      >
        <span />
        <span />
        <span className="text-right">{n.saves}</span>
        <span className="text-right">{n.regulars}</span>
        <span className="text-right">{n.week}</span>
      </div>
      <ol className="flex flex-col">
        {rows.map((p) => (
          <li key={p.id} className="border-b border-border last:border-b-0">
            <button
              type="button"
              onClick={() => onSelect(p.id)}
              aria-current={p.id === selectedId || undefined}
              className={cn(
                COLS,
                "min-h-14 w-full py-2.5 text-left",
                focusRing,
                rowPress,
              )}
            >
              <span className="type-caption text-muted-foreground tabular-nums">
                <span className="sr-only">{copy.ranking.rank(p.rank)}</span>
                <span aria-hidden>{p.rank}</span>
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate type-label text-foreground">
                  {p.name}
                </span>
                <span className="type-caption text-muted-foreground tabular-nums">
                  {n.walk} {p.walkMinutes}
                  {n.walkUnit}
                </span>
              </span>
              <Cell label={n.saves} value={p.saves} />
              <Cell label={n.regulars} value={p.regulars} />
              <Cell label={n.week} value={p.week} />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const variantB: CrowdVariant = {
  toggle: "sheet",
  toggleVariant: "line",
  markers: ({ ranked, groups, selectedId, select, openCluster }) => {
    const byId = new Map(ranked.map((p) => [p.id, p]));
    return [
      ...groups.singles.map((p) => {
        const c = byId.get(p.id);
        return {
          id: p.id,
          at: p.at,
          // 꼬리표 달린 곳이 이웃 알약 위에 오게
          zIndex: p.id === selectedId ? 10 : c ? 3 : undefined,
          node: (
            <span className="relative block">
              <WalkPill
                place={p}
                selected={p.id === selectedId}
                onSelect={() => select(p.id)}
              />
              {c?.saves != null ? <SaveTag saves={c.saves} /> : null}
            </span>
          ),
        };
      }),
      ...(groups.cluster
        ? [
            {
              id: "__cluster",
              at: groups.cluster.at,
              node: (
                <ClusterPill
                  count={groups.cluster.ids.length}
                  onOpen={openCluster}
                />
              ),
            },
          ]
        : []),
    ];
  },
  Ranking,
};

export function CrowdB({ params }: { params: MapLabParams }) {
  return (
    <CrowdScreen params={params} variant={variantB} keysId="crowd-b-keys" />
  );
}
