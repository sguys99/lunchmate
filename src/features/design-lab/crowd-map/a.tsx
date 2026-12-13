"use client";
// 모두의 지도 시안 A "저장 수만큼 커지는 점" (T12.4).
// - 마커: 알약 대신 숫자를 담은 원. 저장 25 이상 44, 10 이상 34, 그 아래 24(저장이 null이면 숫자 없이 24).
//   크기 세 단계라 한눈에 "사람이 모이는 곳"이 보이고, 숫자는 원 안에서 바로 읽는다. 작은 원이 큰 원 위에 쌓인다.
// - 전환: 시트 윗변 바로 위, 지도 가운데에 뜬 두 칸 전환(데스크톱은 좌 칸 머리).
// - 순위: 순위 숫자, 이름과 나머지 숫자 한 줄, 오른쪽 큰 저장 수(지도 원 안 숫자와 같은 값).
import { focusRing } from "@/components/ui/interaction";
import { rowPress } from "@/components/ui/row-press";
import { crowdLabCopy } from "@/copy/design-lab-crowd";
import { cn } from "@/lib/utils";
import type { CrowdPlace } from "./crowd";
import type { MapLabParams } from "@/features/design-lab/map/shared/params";
import { CrowdNumbers, CrowdScreen, type CrowdVariant } from "./screen";

const copy = crowdLabCopy;
const BOX = 48;

function dotSize(saves: number | null) {
  // 저장은 기준 미만이고 단골이나 이번 주만 있는 곳: 숫자 없는 작은 꽉 찬 점(빈 원은 "자료 없음"처럼 읽힌다)
  if (saves === null) return { cls: "size-3.5", text: "" };
  if (saves >= 25) return { cls: "size-11", text: "type-label" };
  if (saves >= 10) return { cls: "size-[2.125rem]", text: "type-caption" };
  return { cls: "size-6", text: "type-caption" };
}

function SaveDot({
  place,
  selected,
  onSelect,
}: {
  place: CrowdPlace;
  selected: boolean;
  onSelect: () => void;
}) {
  const { cls, text } = dotSize(place.saves);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={copy.marker(place.name, place.rank, place, place.walkMinutes)}
      className={cn(
        "flex size-12 items-center justify-center rounded-full",
        focusRing,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "ml-marker flex items-center justify-center rounded-full border-2 font-semibold tabular-nums",
          cls,
          text,
          selected || place.saves === null
            ? "border-primary bg-primary text-primary-foreground"
            : "border-primary bg-card text-foreground",
          selected && place.saves === null && "ring-2 ring-primary/30",
        )}
      >
        {place.saves}
      </span>
    </button>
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
    <ol className="flex flex-col">
      {rows.map((p) => (
        <li key={p.id} className="border-b border-border last:border-b-0">
          <button
            type="button"
            onClick={() => onSelect(p.id)}
            aria-current={p.id === selectedId || undefined}
            className={cn(
              "flex min-h-16 w-full items-center gap-3 py-3 text-left",
              focusRing,
              rowPress,
            )}
          >
            <span className="w-5 shrink-0 type-caption text-muted-foreground tabular-nums">
              <span className="sr-only">{copy.ranking.rank(p.rank)}</span>
              <span aria-hidden>{p.rank}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate type-label text-foreground">
                {p.name}
              </span>
              <CrowdNumbers
                stats={{ ...p, saves: null }}
                walk={p.walkMinutes}
              />
            </span>
            <span className="flex w-12 shrink-0 flex-col items-end">
              {p.saves !== null ? (
                <>
                  <span className="type-numeric-md text-foreground">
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

export const variantA: CrowdVariant = {
  toggle: "float",
  toggleVariant: "segment",
  markers: ({ ranked, selectedId, select }) =>
    ranked.map((p) => ({
      id: p.id,
      at: p.at,
      anchor: { x: BOX / 2, y: BOX / 2 },
      // 작은 원이 위에 와야 큰 원에 가려도 누를 수 있다
      zIndex:
        p.id === selectedId ? 10 : p.saves === null ? 5 : p.saves >= 25 ? 3 : 4,
      node: (
        <SaveDot
          place={p}
          selected={p.id === selectedId}
          onSelect={() => select(p.id)}
        />
      ),
    })),
  Ranking,
};

export function CrowdA({ params }: { params: MapLabParams }) {
  return (
    <CrowdScreen params={params} variant={variantA} keysId="crowd-a-keys" />
  );
}
