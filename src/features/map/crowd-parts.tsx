"use client";
// 모두의 지도 조각 (T12.5, MAP-07~09, D-49 A "저장 수만큼 커지는 점"). 캡처 docs/design/shots/t12-4/2026-12-14/design-lab-crowd-map-a__*.
// - 층 전환: 두 칸 segment. 모바일은 시트 윗변 바로 위 지도 가운데에 뜨고, 데스크톱은 좌 칸 머리 첫 줄.
// - 마커: 숫자를 담은 원 44/34/24(crowd.ts crowdTier), 저장 null은 숫자 없는 꽉 찬 점. 누르는 자리는 늘 48px.
//   원 가운데가 좌표다(알약은 꼬리 끝이 좌표라 마커 자리 아래로 24px 내린다).
// - 순위 행: 순위, 이름, 도보 분 | 단골 | 이번 주(null은 빠짐), 오른쪽 큰 저장 수(지도 원 안 숫자와 같은 값).
// 장소 이름은 카카오 세션 메모리 값이라 React 텍스트로만 넣는다.
import type { ReactNode } from "react";
import { EmptyState, ErrorState } from "@/components/states";
import { focusRing } from "@/components/ui/interaction";
import { rowPress } from "@/components/ui/row-press";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { mapCopy } from "@/copy/map";
import { cn } from "@/lib/utils";
import { crowdTier, type CrowdPlace, type CrowdStats } from "./crowd";

const copy = mapCopy.crowd;

export type MapLayer = "all" | "mine";

export function LayerToggle({
  layer,
  onChange,
  className,
}: {
  layer: MapLayer;
  onChange: (layer: MapLayer) => void;
  className?: string;
}) {
  return (
    <Tabs
      value={layer}
      onValueChange={(v) => onChange(v === "all" ? "all" : "mine")}
      className={cn("gap-0", className)}
    >
      <TabsList
        variant="segment"
        aria-label={copy.layer.label}
        className="bg-card"
      >
        {(["all", "mine"] as const).map((v) => (
          <TabsTrigger
            key={v}
            value={v}
            className="group-data-[variant=segment]/tabs-list:min-h-11"
          >
            {copy.layer[v]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

const TIER_CLASS = {
  lg: "size-11 type-label",
  md: "size-[2.125rem] type-caption",
  sm: "size-6 type-caption",
  dot: "size-3.5",
} as const;

export function SaveDot({
  place,
  selected,
  onSelect,
}: {
  place: CrowdPlace;
  selected: boolean;
  onSelect: () => void;
}) {
  const tier = crowdTier(place.saves);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={copy.marker(place.name, place.rank, place, place.walkMinutes)}
      className={cn(
        "lm-map-marker -mb-6 flex size-12 items-center justify-center rounded-full",
        focusRing,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "lm-map-pill lm-map-pop flex items-center justify-center rounded-full border-2 border-primary font-semibold tabular-nums",
          TIER_CLASS[tier],
          selected || tier === "dot"
            ? "bg-primary text-primary-foreground"
            : "bg-card text-foreground",
          // 숫자 없는 점은 card 테두리로 지도와 현위치 점(옅은 primary 고리)과 갈라 보이게 한다
          tier === "dot" &&
            (selected ? "ring-2 ring-primary/30" : "ring-2 ring-card"),
        )}
      >
        {place.saves}
      </span>
    </button>
  );
}

/** "도보 4분 | 단골 12 | 이번 주 9". null은 그리지 않는다. 문자 구분자 대신 얇은 세로선 */
export function CrowdNumbers({
  stats,
  walk,
}: {
  stats: CrowdStats;
  walk: number;
}) {
  const n = copy.numbers;
  const items: [string, ReactNode][] = [
    [
      "walk",
      <>
        {mapCopy.numbers.walk} {walk}
        {mapCopy.numbers.walkUnit}
      </>,
    ],
  ];
  if (stats.regulars !== null)
    items.push(["regulars", `${n.regulars} ${stats.regulars}`]);
  if (stats.week !== null) items.push(["week", `${n.week} ${stats.week}`]);
  return (
    <span className="flex items-center gap-2.5 type-caption whitespace-nowrap text-muted-foreground tabular-nums">
      {items.map(([key, node], i) => (
        <span key={key} className="flex items-center gap-2.5">
          {i > 0 ? (
            <>
              <span aria-hidden className="h-3 w-px bg-border" />
              <span className="sr-only">, </span>
            </>
          ) : null}
          <span>{node}</span>
        </span>
      ))}
    </span>
  );
}

export function CrowdRanking({
  rows,
  onSelect,
}: {
  rows: readonly CrowdPlace[];
  onSelect: (p: CrowdPlace) => void;
}) {
  return (
    <ol className="flex flex-col">
      {rows.map((p) => (
        <li key={p.id} className="border-b border-border last:border-b-0">
          <button
            type="button"
            onClick={() => onSelect(p)}
            className={cn(
              "flex min-h-16 w-full items-center gap-3 py-3 text-left",
              focusRing,
              rowPress,
            )}
          >
            <span className="w-5 shrink-0 type-caption text-muted-foreground tabular-nums">
              <span className="sr-only">{copy.rank(p.rank)}</span>
              <span aria-hidden>{p.rank}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate type-label text-foreground">
                {p.name}
              </span>
              <CrowdNumbers stats={p} walk={p.walkMinutes} />
            </span>
            <span className="flex w-12 shrink-0 flex-col items-end">
              {p.saves !== null ? (
                <>
                  <span className="type-numeric-md text-foreground tabular-nums">
                    {p.saves}
                  </span>
                  <span className="type-caption text-muted-foreground">
                    {copy.numbers.saves}
                  </span>
                </>
              ) : null}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** 콜드 스타트(MAP-09): 그림과 중복 제목 없이, 반쯤 시트 안에 버튼이 보이게. 이 화면의 주 버튼은 이것 하나 */
export function CrowdColdBlock({ onBack }: { onBack: () => void }) {
  return (
    <EmptyState
      title={copy.cold.title}
      body={copy.cold.body}
      visual={null}
      action={{ label: copy.cold.action, onClick: onBack, variant: "primary" }}
      headingLevel="h2"
    />
  );
}

export function CrowdErrorBlock({
  onRetry,
  onBack,
}: {
  onRetry: () => void;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col items-start">
      <ErrorState
        title={copy.error.title}
        body={copy.error.body}
        action={{ onClick: onRetry }}
        visual={null}
        headingLevel="h2"
      />
      <button
        type="button"
        onClick={onBack}
        className={cn(
          "mt-3 inline-flex min-h-11 items-center type-label text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground active:text-foreground",
          focusRing,
        )}
      >
        {copy.error.back}
      </button>
    </div>
  );
}
