"use client";
// 모두의 지도 시안 공용 화면 (T12.4, docs/specs/T12.md 3장). 지도 시안 B(D-09) 틀과 목업 지도를 그대로 쓰고
// "모두의 지도 / 내 지도" 전환, 모두의 지도 마커, 시트 순위, 콜드 스타트, 4상태만 더한다.
// 안마다 다른 것: 전환 자리(toggle), 마커(marker), 순위 목록(Ranking). 나머지는 같아서 비교가 공정하다.
// 쿼리: ?state=loading|empty|error|offline (empty = 기준을 넘는 곳 0곳, 콜드 스타트), ?layer=mine, ?select=<id>
// 모션: 전환하면 마커가 새로 올라오며 base 260 enter로 나타나고 시트 본문이 8px 떠오른다. 축소 모드면 즉시(crowd.css).
import { ChevronLeft } from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { EmptyState, ErrorState } from "@/components/states";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { focusRing } from "@/components/ui/interaction";
import { crowdLabCopy } from "@/copy/design-lab-crowd";
import { mapLabCopy } from "@/copy/design-lab-map";
import { ClusterPill, WalkPill } from "@/features/design-lab/map/b/map-b";
import {
  LabMap,
  type LabMarker,
} from "@/features/design-lab/map/shared/lab-map";
import { MapSheet } from "@/features/design-lab/map/shared/map-sheet";
import type { MapLabParams } from "@/features/design-lab/map/shared/params";
import {
  BaseChip,
  FilterChipRow,
  ListLoading,
  ListModeScreen,
  LocateButton,
  MapScreenFrame,
  OfficeMarker,
  OfflineBlock,
  PlaceList,
  PlaceSummary,
  TAB_BAR_PX,
  useScreenSize,
} from "@/features/design-lab/map/shared/parts";
import { useMapLab } from "@/features/design-lab/map/shared/use-map-lab";
import { cn } from "@/lib/utils";
import { rankCrowd, type CrowdPlace, type CrowdStats } from "./crowd";
import "./crowd.css";

const copy = crowdLabCopy;
const mapCopy = mapLabCopy;
const SNAPS = ["half", "full"] as const;
const HEIGHTS = { half: 0.48, full: 1 };

export type Layer = "crowd" | "mine";

export type CrowdMarkerContext = {
  selected: boolean;
  onSelect: () => void;
  /** 순위에 든 곳 중 가장 큰 저장 수(크기 비례용) */
  maxSaves: number;
};

export type CrowdVariant = {
  /** 전환 자리. float: 시트 윗변 바로 위 지도 위, sheet: 시트 머리 첫 줄, top: 지도 위 칩 줄 아래 */
  toggle: "float" | "sheet" | "top";
  /** 전환 모양 */
  toggleVariant: "segment" | "line";
  /** 모두의 지도 마커. ranked는 숫자가 있는 곳(순위), rest는 숫자가 없는 곳 */
  markers: (args: {
    ranked: readonly CrowdPlace[];
    rest: readonly LabPlace[];
    groups: ReturnType<typeof useMapLab>["groups"];
    selectedId: string | null;
    select: (id: string) => void;
    openCluster: () => void;
  }) => LabMarker[];
  Ranking: ComponentType<{
    rows: readonly CrowdPlace[];
    selectedId: string | null;
    onSelect: (id: string) => void;
  }>;
};

type LabPlace = ReturnType<typeof useMapLab>["places"][number];

/* ---------- 공용 조각 ---------- */

/** "저장 41 | 단골 12 | 이번 주 9". null은 그리지 않는다. 문자 구분자 대신 얇은 세로선 */
export function CrowdNumbers({
  stats,
  walk,
  className,
}: {
  stats: CrowdStats;
  /** 앞에 도보 분을 붙인다 */
  walk?: number;
  className?: string;
}) {
  const n = copy.numbers;
  const items: [string, ReactNode][] = [];
  if (walk !== undefined)
    items.push([
      "walk",
      <>
        {n.walk} {walk}
        {n.walkUnit}
      </>,
    ]);
  if (stats.saves !== null) items.push(["saves", `${n.saves} ${stats.saves}`]);
  if (stats.regulars !== null)
    items.push(["regulars", `${n.regulars} ${stats.regulars}`]);
  if (stats.week !== null) items.push(["week", `${n.week} ${stats.week}`]);
  if (items.length === 0) return null;
  return (
    <span
      className={cn(
        "flex items-center gap-2.5 type-caption whitespace-nowrap text-muted-foreground tabular-nums",
        className,
      )}
    >
      {items.map(([key, node], i) => (
        <span key={key} className="flex items-center gap-2.5">
          {i > 0 ? <span aria-hidden className="h-3 w-px bg-border" /> : null}
          <span>{node}</span>
        </span>
      ))}
    </span>
  );
}

function LayerToggle({
  layer,
  onChange,
  variant,
  className,
}: {
  layer: Layer;
  onChange: (layer: Layer) => void;
  variant: "segment" | "line";
  className?: string;
}) {
  return (
    <Tabs
      value={layer}
      onValueChange={(v) => onChange(v === "mine" ? "mine" : "crowd")}
      className={cn("gap-0", className)}
    >
      <TabsList
        variant={variant}
        aria-label={copy.layer.label}
        className={cn(
          variant === "segment" && "bg-card",
          variant === "line" && "gap-5",
        )}
      >
        <TabsTrigger value="crowd">{copy.layer.crowd}</TabsTrigger>
        <TabsTrigger value="mine">{copy.layer.mine}</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

const quietLink = cn(
  "inline-flex min-h-11 items-center type-label text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground active:text-foreground",
  focusRing,
);

function ColdBlock({ onBack }: { onBack: () => void }) {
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

function CrowdErrorBlock({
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
      <button type="button" onClick={onBack} className={cn(quietLink, "mt-3")}>
        {copy.error.back}
      </button>
    </div>
  );
}

/* ---------- 화면 ---------- */

export function CrowdScreen({
  params,
  variant,
  keysId,
}: {
  params: MapLabParams;
  variant: CrowdVariant;
  keysId: string;
}) {
  const search = useSearchParams();
  const [layer, setLayer] = useState<Layer>(
    search.get("layer") === "mine" ? "mine" : "crowd",
  );
  const [crowdError, setCrowdError] = useState(params.state === "error");
  const cold = params.state === "empty";
  // 빈 상태와 오류는 모두의 지도 숫자 쪽 상태다. 내 지도(식당 목록)는 정상으로 둔다
  const lab = useMapLab(
    {
      ...params,
      state:
        params.state === "loading" || params.state === "offline"
          ? params.state
          : "ready",
    },
    { snaps: SNAPS, idleSnap: "half", selectSnap: "half" },
  );
  const rootRef = useRef<HTMLElement>(null);
  const screen = useScreenSize(rootRef);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageH = Math.max(0, screen.height - TAB_BAR_PX);

  const selectedId = lab.selectedId;
  useEffect(() => {
    if (selectedId) headingRef.current?.focus({ preventScroll: true });
  }, [selectedId]);

  const crowd = layer === "crowd";
  const ranked = cold || crowdError ? [] : rankCrowd(lab.places);
  const rankedIds = new Set(ranked.map((p) => p.id));
  const rest = lab.places.filter((p) => !rankedIds.has(p.id));
  const selectedCrowd = ranked.find((p) => p.id === selectedId) ?? null;

  function switchLayer(next: Layer) {
    if (next === layer) return;
    setLayer(next);
    lab.select(null);
    lab.setAnnounce(copy.layer.switched[next]);
  }

  if (lab.mapFailed) {
    return (
      <ListModeScreen
        rootRef={rootRef}
        places={lab.places}
        selectedId={lab.selectedId}
        onSelect={(id) => lab.select(id)}
        onRetry={lab.retryMap}
      />
    );
  }

  const busy = lab.loading || lab.offline;
  const office: LabMarker = {
    id: "__office",
    at: { x: 0, y: 0 },
    // 회사 핀은 식당 마커 아래(실제 지도 BaseMarker와 같음). 가장 가까운 곳의 숫자를 가리지 않게
    zIndex: 1,
    node: <OfficeMarker />,
  };
  // 층마다 마커 id 앞머리를 달리 해 전환 때 마커를 새로 올린다(등장 모션, 고정점이 다른 모양)
  const layerMarkers: LabMarker[] = busy
    ? []
    : crowd
      ? ranked.length === 0
        ? []
        : variant
            .markers({
              ranked,
              rest,
              groups: lab.groups,
              selectedId,
              select: (id) => lab.select(id),
              openCluster: lab.openCluster,
            })
            .map((m) => ({ ...m, id: `c:${m.id}` }))
      : [
          ...lab.groups.singles.map((p) => ({
            id: `m:${p.id}`,
            at: p.at,
            zIndex: p.id === selectedId ? 10 : undefined,
            node: (
              <WalkPill
                place={p}
                selected={p.id === selectedId}
                onSelect={() => lab.select(p.id)}
              />
            ),
          })),
          ...(lab.groups.cluster
            ? [
                {
                  id: "m:__cluster",
                  at: lab.groups.cluster.at,
                  node: (
                    <ClusterPill
                      count={lab.groups.cluster.ids.length}
                      onOpen={lab.openCluster}
                    />
                  ),
                },
              ]
            : []),
        ];
  const markers = [
    office,
    ...layerMarkers.map((m) => ({
      ...m,
      zIndex: m.zIndex ?? 2,
      node: <span className="cm-in block">{m.node}</span>,
    })),
  ];

  const sheetH = screen.desktop ? 0 : Math.round(stageH * HEIGHTS.half);
  const toggleOnMap =
    variant.toggle === "top" || (variant.toggle === "float" && !screen.desktop);
  const toggle = (
    <LayerToggle
      layer={layer}
      onChange={switchLayer}
      variant={variant.toggleVariant}
    />
  );

  const header = (
    <div className="flex flex-col gap-3 px-(--lm-layout-gutter) pb-3 desktop:gap-5 desktop:px-10 desktop:pt-10 desktop:pb-4">
      {!toggleOnMap ? <div className="pt-1">{toggle}</div> : null}
      {lab.selected ? (
        <button
          type="button"
          onClick={() => lab.select(null)}
          className={cn(
            "-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-button pr-3 pl-1 type-label text-muted-foreground hover:text-foreground",
            focusRing,
          )}
        >
          <ChevronLeft aria-hidden className="size-5" strokeWidth={1.5} />
          {mapCopy.list.back}
        </button>
      ) : crowd && (busy || ranked.length > 0) ? (
        <div className="flex items-baseline justify-between gap-3 pt-1">
          <h2 className="type-label">{copy.ranking.title}</h2>
          {ranked.length > 0 ? (
            <span className="type-caption text-muted-foreground">
              {copy.ranking.sort}
            </span>
          ) : null}
        </div>
      ) : crowd ? null : (
        <>
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <h2 className="type-label">
              {busy
                ? mapCopy.list.title
                : mapCopy.count(lab.walkLimit, lab.places.length)}
            </h2>
            <span className="type-caption text-muted-foreground">
              {mapCopy.sortHint}
            </span>
          </div>
          {busy ? null : (
            <FilterChipRow
              filters={lab.filters}
              onToggle={lab.toggleFilter}
              categoryOpen={lab.filterOpen}
              onCategoryOpen={lab.setFilterOpen}
              categories={lab.categories}
              onCategory={lab.setCategory}
              rowClassName="desktop:mx-0 desktop:flex-wrap desktop:px-0"
            />
          )}
        </>
      )}
    </div>
  );

  let body: ReactNode;
  if (lab.loading) body = <ListLoading />;
  else if (lab.offline) body = <OfflineBlock onRetry={lab.retryOnline} />;
  else if (lab.selected)
    body = (
      <div className="flex flex-col gap-3">
        {selectedCrowd ? <CrowdNumbers stats={selectedCrowd} /> : null}
        <PlaceSummary
          key={lab.selected.id}
          place={lab.selected}
          headingRef={headingRef}
          onDetail={() => lab.setSnap("full")}
        />
      </div>
    );
  else if (!crowd)
    body = (
      <PlaceList
        places={lab.places}
        selectedId={lab.selectedId}
        onSelect={(id) => lab.select(id)}
      />
    );
  else if (crowdError)
    body = (
      <CrowdErrorBlock
        onRetry={() => setCrowdError(false)}
        onBack={() => switchLayer("mine")}
      />
    );
  else if (ranked.length === 0)
    body = <ColdBlock onBack={() => switchLayer("mine")} />;
  else
    body = (
      <variant.Ranking
        rows={ranked}
        selectedId={selectedId}
        onSelect={(id) => lab.select(id)}
      />
    );

  const map = (
    <LabMap
      key={lab.mapAttempt}
      providerKind={lab.provider}
      fail={lab.failMap}
      status={lab.mapStatus}
      radiusM={lab.radiusM}
      markers={markers}
      focus={
        lab.selected ? { key: lab.selected.id, at: lab.selected.at } : null
      }
      inset={{
        top: (screen.desktop ? 72 : 64) + (variant.toggle === "top" ? 56 : 0),
        bottom: sheetH + (variant.toggle === "float" ? 64 : 0),
      }}
      fitKey={`${lab.fitKey}-${screen.desktop}`}
      fitTo={
        !crowd && lab.clusterFit && lab.groups.cluster === null
          ? {
              key: lab.clusterFit,
              points: lab.places
                .filter((p) => p.id.startsWith("alley-"))
                .map((p) => p.at),
            }
          : null
      }
      onMoved={() => lab.setMoved(true)}
      onMapTap={() => {
        if (lab.selectedId) lab.select(null);
      }}
      onFailed={lab.onMapFailed}
      describedById={keysId}
      className="size-full"
    >
      <p id={keysId} className="sr-only">
        {mapCopy.mapKeysHint}
      </p>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-3 px-(--lm-layout-gutter) pt-3 desktop:px-6 desktop:pt-6">
        <div className="pointer-events-auto flex items-center justify-between">
          <BaseChip />
          <LocateButton
            onClick={() => lab.setAnnounce(mapCopy.myLocationDone)}
          />
        </div>
        {variant.toggle === "top" ? (
          <div className="pointer-events-auto self-start">{toggle}</div>
        ) : null}
      </div>
      {variant.toggle === "float" && !screen.desktop ? (
        <div
          className="pointer-events-auto absolute left-1/2 z-10 -translate-x-1/2"
          style={{ bottom: sheetH + 12 }}
        >
          {toggle}
        </div>
      ) : null}
    </LabMap>
  );

  const sheet = (
    <MapSheet
      snaps={SNAPS}
      heights={HEIGHTS}
      snap={lab.snap}
      onSnapChange={lab.setSnap}
      desktop={screen.desktop}
      header={header}
      bodyClassName="px-(--lm-layout-gutter) pb-8 desktop:px-10"
    >
      <div key={`${layer}-${lab.selectedId ?? ""}`} className="ml-rise">
        {body}
      </div>
    </MapSheet>
  );

  return (
    <>
      <MapScreenFrame rootRef={rootRef} map={map} sheet={sheet} />
      <p aria-live="polite" className="sr-only">
        {lab.announce}
      </p>
    </>
  );
}
