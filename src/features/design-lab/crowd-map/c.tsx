"use client";
// 모두의 지도 시안 C "상위 5곳 순위 핀" (T12.4).
// - 마커: 저장 순위 1~5위만 진한 원 안 순위 숫자(마루 부리), 나머지 식당은 작은 회색 점으로 물러난다.
//   볼 곳이 다섯 개로 줄어 3개 이하 원칙에 가장 가깝다. 점도 눌러서 고를 수 있다(누르는 칸 44).
// - 전환: 지도 위 기준 위치 칩 아래 두 칸 전환(데스크톱도 지도 위).
// - 순위: 1~5위는 큰 순위 숫자와 숫자 한 줄, 6위부터는 "그 밖에 N곳" 아래 작은 줄.
import { focusRing } from "@/components/ui/interaction";
import { rowPress } from "@/components/ui/row-press";
import { crowdLabCopy } from "@/copy/design-lab-crowd";
import { cn } from "@/lib/utils";
import type { CrowdPlace } from "./crowd";
import type { MapLabParams } from "@/features/design-lab/map/shared/params";
import { CrowdNumbers, CrowdScreen, type CrowdVariant } from "./screen";

const copy = crowdLabCopy;
const TOP = 5;
const BOX = 44;
const NO_STATS = { saves: null, regulars: null, week: null };

function RankPin({
  place,
  selected,
  onSelect,
}: {
  place: CrowdPlace;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={copy.marker(place.name, place.rank, place, place.walkMinutes)}
      className={cn(
        "flex size-11 items-center justify-center rounded-full",
        focusRing,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "ml-marker flex size-9 items-center justify-center rounded-full type-label font-heading tabular-nums ring-2 ring-card",
          selected
            ? "bg-primary text-primary-foreground"
            : "bg-foreground text-background",
        )}
      >
        {place.rank}
      </span>
    </button>
  );
}

function QuietDot({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={label}
      className={cn(
        "flex size-11 items-center justify-center rounded-full",
        focusRing,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "ml-marker rounded-full ring-2 ring-card",
          selected ? "size-3.5 bg-primary" : "size-2.5 bg-muted-foreground",
        )}
      />
    </button>
  );
}

function Row({
  p,
  top,
  selected,
  onSelect,
}: {
  p: CrowdPlace;
  top: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected || undefined}
        className={cn(
          "flex w-full items-center gap-4 text-left",
          top ? "min-h-18 py-3" : "min-h-12 py-2",
          focusRing,
          rowPress,
        )}
      >
        <span
          className={cn(
            "shrink-0 tabular-nums",
            top
              ? "w-7 type-title font-heading text-foreground"
              : "w-7 type-caption text-muted-foreground",
          )}
        >
          <span className="sr-only">{copy.ranking.rank(p.rank)}</span>
          <span aria-hidden>{p.rank}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-foreground",
              top ? "type-label" : "type-body-sm",
            )}
          >
            {p.name}
          </span>
          {top ? <CrowdNumbers stats={p} /> : null}
        </span>
        <span className="shrink-0 type-caption text-muted-foreground tabular-nums">
          {top ? (
            <>
              {p.walkMinutes}
              {copy.numbers.walkUnit}
            </>
          ) : (
            <CrowdNumbers stats={{ ...p, regulars: null, week: null }} />
          )}
        </span>
      </button>
    </li>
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
  const head = rows.slice(0, TOP);
  const tail = rows.slice(TOP);
  const row = (p: CrowdPlace, top: boolean) => (
    <Row
      key={p.id}
      p={p}
      top={top}
      selected={p.id === selectedId}
      onSelect={() => onSelect(p.id)}
    />
  );
  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col">{head.map((p) => row(p, true))}</ol>
      {tail.length > 0 ? (
        <section className="flex flex-col gap-1">
          <h3 className="type-caption text-muted-foreground">
            {copy.ranking.rest(tail.length)}
          </h3>
          <ol start={TOP + 1} className="flex flex-col">
            {tail.map((p) => row(p, false))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

export const variantC: CrowdVariant = {
  toggle: "top",
  toggleVariant: "segment",
  markers: ({ ranked, rest, selectedId, select }) => [
    ...[
      ...ranked.slice(TOP),
      ...rest.map((p) => ({ ...p, ...NO_STATS, rank: null })),
    ].map((p) => ({
      id: p.id,
      at: p.at,
      anchor: { x: BOX / 2, y: BOX / 2 },
      zIndex: p.id === selectedId ? 10 : 2,
      node: (
        <QuietDot
          label={copy.marker(p.name, p.rank, p, p.walkMinutes)}
          selected={p.id === selectedId}
          onSelect={() => select(p.id)}
        />
      ),
    })),
    ...ranked.slice(0, TOP).map((p) => ({
      id: p.id,
      at: p.at,
      anchor: { x: BOX / 2, y: BOX / 2 },
      zIndex: p.id === selectedId ? 10 : 8 - p.rank,
      node: (
        <RankPin
          place={p}
          selected={p.id === selectedId}
          onSelect={() => select(p.id)}
        />
      ),
    })),
  ],
  Ranking,
};

export function CrowdC({ params }: { params: MapLabParams }) {
  return (
    <CrowdScreen params={params} variant={variantC} keysId="crowd-c-keys" />
  );
}
