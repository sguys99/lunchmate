"use client";
// 지도 탭 화면 (T5.26~T5.32, D-09 B + 고른 마커에 A의 그림, DESIGN.md 5장 "지도", PRD MAP-01~06).
//
// 모바일: 지도가 화면 바닥(하단 탭 아래)까지 채우고, 지도 위에는 기준 위치 칩과 현위치 버튼(그리고 옮긴 뒤 "이 지역에서 다시 찾기")만.
//   필터 칩과 목록은 지도 칸 안 3단 시트(낮게, 반쯤, 끝까지)에 있다. 마커를 고르면 반쯤 높이에 상세 요약, 끝까지면 상세 본문.
//   지도를 끌거나 확대, 축소하면 시트는 낮게 접히고 하단 탭도 아래로 숨는다(2026-10-31 실기기 피드백, D-09 메모).
//   탭 숨김은 <html data-map-fold>와 map.css만 쓴다(셸 코드는 그대로, /today 번들 0). 탭에 키보드 초점이 오면 다시 펼친다.
// 데스크톱(1024 이상): 좌 칸에 시트 내용(개수, 칩, 목록 또는 상세), 우 지도는 (app)/@map/map 슬롯 자리로 포털한다.
// 지도 SDK 로딩 실패: 목록 보기로 자동 전환(T5.32). 카카오까지 실패하면 오류 블록.
// 모션은 CSS만(map.css). 축소 모드면 지도 이동도 즉시.
import { ChevronLeft, WifiOff } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { focusRing } from "@/components/ui/interaction";
import { mapCopy } from "@/copy/map";
import { useLoginOpen, useLoginPrompt } from "@/features/auth/login-prompt";
import type { PlaceDetailProps } from "@/features/place/detail/place-detail";
import { useReducedMotion } from "@/features/rec/use-reduced-motion";
import { naverPlaceSearchUrl } from "@/lib/naver/directions";
import { cn } from "@/lib/utils";
import {
  CrowdColdBlock,
  CrowdErrorBlock,
  CrowdRanking,
  LayerToggle,
  SaveDot,
} from "./crowd-parts";
import { useDesktopMapTarget } from "./desktop-slot";
import type { MapData } from "./load-map";
import {
  MapCanvas,
  type CanvasCircle,
  type CanvasMarker,
  type MapProviderKind,
} from "./map-canvas";
import { MAP_SHEET_ID, MapSheet } from "./map-sheet";
import {
  MapPlaceDetail,
  MapPlaceDetailActions,
  MapPlaceDetailBody,
  preloadPlaceDetail,
} from "./place-detail-lazy";
import {
  BaseChip,
  BaseMarker,
  ClusterPill,
  EmptyBlock,
  FilterChipRow,
  HeaderSkeleton,
  HiddenNote,
  KakaoErrorBlock,
  ListLoading,
  LoadFailedBlock,
  LocateButton,
  MapFailedNote,
  NeedLocationBlock,
  OfflineBlock,
  PlaceList,
  ResearchButton,
  WalkPill,
} from "./parts";
import type { MapPlace } from "./places";
import { useMapScreen, type MapScreenState } from "./use-map-screen";
import { sheetCover, sheetLayout, tabsHidden } from "./view-state";
import "./map.css";

const copy = mapCopy;
const DESKTOP_QUERY = "(min-width: 64rem)";
/** 지도 위 칩 줄이 가리는 높이(위 12 + 칩 44 + 여유 8) */
const TOP_INSET_PX = 64;
const KEYS_HINT_ID = "lm-map-keys";
/** 모바일 떠 있는 층 전환이 가리는 높이(아래 틈 12 + 전환 52 + 여유 8) */
const TOGGLE_INSET_PX = 72;
const TAB_BAR_SELECTOR = '[data-slot="bottom-tab-bar"]';

function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

function useElementHeight(ref: React.RefObject<HTMLElement | null>) {
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setH(e.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return h;
}

/** 하단 탭 높이(홈 인디케이터 칸 포함)와 그 안의 홈 인디케이터 칸. 시트와 지도 가림 계산에 쓴다 */
function useTabBarSize(): { lift: number; safeBottom: number } {
  const [size, setSize] = useState({ lift: 0, safeBottom: 0 });
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(TAB_BAR_SELECTOR);
    if (!nav) return;
    const measure = () => {
      const lift = nav.offsetHeight;
      const safeBottom =
        Number.parseFloat(getComputedStyle(nav).paddingBottom) || 0;
      setSize((s) =>
        s.lift === lift && s.safeBottom === safeBottom
          ? s
          : { lift, safeBottom },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);
  return size;
}

/**
 * 시트가 낮게 접히면 하단 탭을 숨긴다(map.css가 <html data-map-fold>를 보고 탭을 아래로 민다).
 * 숨은 탭에 키보드 초점이 오면 onTabFocus(시트와 탭을 함께 펼친다). 화면을 떠나면 속성을 지운다.
 */
function useTabFold(hidden: boolean, onTabFocus: () => void) {
  const latest = useRef(onTabFocus);
  useEffect(() => {
    latest.current = onTabFocus;
  });
  useEffect(() => {
    const root = document.documentElement;
    if (!hidden) {
      delete root.dataset.mapFold;
      return;
    }
    root.dataset.mapFold = "";
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target;
      if (t instanceof Element && t.closest(TAB_BAR_SELECTOR)) latest.current();
    };
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      delete root.dataset.mapFold;
    };
  }, [hidden]);
}

function baseName(s: MapScreenState): string {
  return s.base.kind === "office" ? s.base.office.name : copy.base.here;
}

/** 서버가 판정한 상세 플래그(pollEntry T7.35, placeMemo T10.15) */
type DetailFlags = { pollEntry: boolean; placeMemo: boolean };

function detailProps(
  s: MapScreenState,
  place: MapPlace,
  { pollEntry, placeMemo }: DetailFlags,
): PlaceDetailProps {
  const b = s.base;
  return {
    place: {
      id: place.id,
      placeUrl: place.placeUrl,
      category: place.category,
      name: place.name,
      address: place.address,
      phone: place.phone,
      position: place.position,
      walkMinutes: place.walkMinutes,
      reason: null,
    },
    meal: s.meal,
    budgetKRW: s.budgetKRW,
    source: "map",
    origin: b.center
      ? b.kind === "office"
        ? { kind: "office", name: b.office.name, position: b.center }
        : { kind: "current", name: copy.base.here, position: b.center }
      : null,
    headingLevel: "h2",
    // 식당 메모 이름표(T10.15). 서버가 판정한 userPlaceMemo
    placeMemo,
    // 투표에 추가(T7.12, D-15 안건 9). 서버가 판정한 pollEntry가 꺼지면 넘기지 않아 메뉴에 없다
    onAddToPoll: !pollEntry
      ? undefined
      : () =>
          void import("@/features/poll/create/add-to-poll").then((m) =>
            m.addPlaceToPoll(
              {
                placeId: place.id,
                placeUrl: place.placeUrl,
                name: place.name,
                category: place.category,
                position: place.position,
              },
              "map",
              s.meal,
            ),
          ),
  };
}

export function MapScreen({
  data,
  providerKind,
  pollEntry = false,
  placeMemo = false,
  crowdMap = false,
}: {
  data: MapData;
  providerKind: MapProviderKind;
  /** 투표 진입점 플래그(서버 판정, T7.35) */
  pollEntry?: boolean;
  /** 식당 메모 플래그(서버 판정, T10.15) */
  placeMemo?: boolean;
  /** 모두의 지도 플래그(서버 판정, T12.5). 꺼지면 전환이 없고 화면은 지금과 같다(AC-CROWD-6) */
  crowdMap?: boolean;
}) {
  const s = useMapScreen(data, crowdMap);
  const flags: DetailFlags = { pollEntry, placeMemo };
  const router = useRouter();
  const login = useLoginPrompt();
  // 로그인이 닫힌 환경(flags.auth 꺼짐)에서는 회사 위치 저장 버튼을 두지 않는다(gate.tsx)
  const loginOpen = useLoginOpen();
  const desktop = useDesktop();
  const reduced = useReducedMotion();
  const desktopTarget = useDesktopMapTarget();
  const stageRef = useRef<HTMLDivElement>(null);
  const stageH = useElementHeight(stageRef);
  const tabBar = useTabBarSize();
  const detailRef = useRef<HTMLDivElement>(null);
  const folding = s.mode === "map" && tabsHidden(s.snap, desktop);
  useTabFold(folding, () => s.sheetEvent("tabFocus"));

  // 식당을 고르면 상세 제목으로 초점을 옮긴다(지도 조작의 대체 수단, DESIGN.md 5장 접근성)
  // 상세 본문은 지연 로딩이라(place-detail-lazy.tsx) 아직 받는 중이면 제목이 생길 때 옮긴다
  const selectedId = s.selected?.id ?? null;
  useEffect(() => {
    if (!selectedId) return;
    const root = detailRef.current;
    if (!root) return;
    const focusTitle = () => {
      const h = root.querySelector<HTMLElement>("h2");
      if (!h) return false;
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
      return true;
    };
    if (focusTitle()) return;
    const mo = new MutationObserver(() => {
      if (focusTitle()) mo.disconnect();
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [selectedId]);

  // 식당 목록이 뜨면 상세 본문을 유휴 시점에 미리 받는다(첫 로드에서 뺀 몫, T8.10)
  const placesReady = !s.loadingPlaces && s.places.length > 0;
  useEffect(() => {
    if (placesReady) preloadPlaceDetail();
  }, [placesReady]);

  function onToggleFilter(key: Parameters<MapScreenState["toggleFilter"]>[0]) {
    // 즐겨찾기는 로그인한 사용자만(둘러보기는 로그인 유도)
    if (key === "favorites" && !data.signedIn) {
      login.prompt("save");
      return;
    }
    s.toggleFilter(key);
  }

  /* ---------- 화면 전체 상태 ---------- */

  const naverHref = naverPlaceSearchUrl(
    copy.states.kakaoError.naverQuery,
    s.base.kind === "office" ? s.base.center : null,
  );
  let full: ReactNode = null;
  if (s.mode === "loadFailed")
    full = <LoadFailedBlock onRetry={() => router.refresh()} />;
  else if (s.mode === "needLocation" && s.needReason)
    full = (
      <NeedLocationBlock
        reason={s.needReason}
        signedIn={data.signedIn}
        onRetry={() => void s.locateBase()}
        onSaveOffice={loginOpen ? () => login.prompt("save") : undefined}
      />
    );
  else if (s.mode === "offline") full = <OfflineBlock />;
  else if (s.mode === "kakaoError")
    full = (
      <KakaoErrorBlock
        naverHref={naverHref}
        onRetry={() => void s.query.refetch()}
      />
    );

  if (full) {
    return (
      <Frame announce={s.announce} loginSheet={login.sheet} list>
        <div className="flex flex-col px-(--lm-layout-gutter) pt-10 pb-8 desktop:px-10 desktop:pt-14">
          {full}
        </div>
      </Frame>
    );
  }

  /* ---------- 시트 머리와 본문 ---------- */

  const toggle = s.crowdMap ? (
    <LayerToggle layer={s.layer} onChange={s.setLayer} />
  ) : null;
  const header = (
    <SheetHeader
      s={s}
      onToggleFilter={onToggleFilter}
      toggle={desktop ? toggle : null}
    />
  );
  const body = <SheetBody s={s} detailRef={detailRef} flags={flags} />;

  /* ---------- 지도 실패: 목록 보기 (T5.32) ---------- */

  if (s.mode === "list") {
    return (
      <Frame announce={s.announce} loginSheet={login.sheet} list>
        <div className="flex flex-col gap-6 px-(--lm-layout-gutter) pt-6 pb-8 desktop:px-10 desktop:pt-14">
          <MapFailedNote onRetry={() => s.dispatchMap("retry")} />
          {s.selected ? (
            <div ref={detailRef} className="flex flex-col gap-2">
              <BackButton onClick={() => s.select(null)} />
              <MapPlaceDetail
                {...detailProps(s, s.selected, flags)}
                footerClassName="bottom-[calc(var(--lm-layout-tab-bar-height)+env(safe-area-inset-bottom,0px))] bg-background"
              />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <SheetHeader
                s={s}
                onToggleFilter={onToggleFilter}
                toggle={toggle}
                inline
              />
              {body}
            </div>
          )}
        </div>
        {desktopTarget
          ? createPortal(
              <div className="flex size-full items-center justify-center">
                <p className="type-caption text-muted-foreground">
                  {copy.states.mapError.pane}
                </p>
              </div>,
              desktopTarget,
            )
          : null}
      </Frame>
    );
  }

  /* ---------- 지도 + 시트 ---------- */

  // 칸은 하단 탭 아래까지 이어진다. 아래 가림 = 지금 단계의 시트(와 탭) 높이
  const layout = sheetLayout({
    stage: stageH,
    tabLift: tabBar.lift,
    safeBottom: tabBar.safeBottom,
  });
  const cover = sheetCover(layout, s.snap, stageH);
  // 모두의 지도 전환은 모바일에서 시트 윗변 위에 뜬다(D-49 A). 그만큼 지도 맞춤에서 비운다
  const inset = desktop
    ? { top: 72, bottom: 0 }
    : {
        top: TOP_INSET_PX,
        bottom: cover + (toggle ? TOGGLE_INSET_PX : 0),
      };
  const layoutKey = desktop ? "desktop" : `${stageH}:${tabBar.lift}`;

  const canvas = (
    <MapLayer
      s={s}
      inset={inset}
      layoutKey={layoutKey}
      reduced={reduced}
      providerKind={providerKind}
      desktop={desktop}
      floating={
        toggle && !desktop && s.snap !== "full" ? (
          <div
            className="lm-map-float pointer-events-auto absolute left-1/2 z-10 -translate-x-1/2"
            style={{ bottom: cover + 12 }}
          >
            {toggle}
          </div>
        ) : null
      }
    />
  );

  return (
    <Frame announce={s.announce} loginSheet={login.sheet}>
      {desktop ? null : (
        // 모바일은 지도(마커 최대 45개)가 시트보다 먼저 와서 Tab으로 목록까지 멀다. 초점이 올 때만 보이는 건너뛰기(T8.9)
        <button
          type="button"
          onClick={() => {
            s.sheetEvent("sheetTap");
            document.getElementById(MAP_SHEET_ID)?.focus();
          }}
          className={cn(
            "sr-only type-label focus-visible:not-sr-only focus-visible:fixed focus-visible:top-3 focus-visible:left-(--lm-layout-gutter) focus-visible:z-50 focus-visible:inline-flex focus-visible:h-11 focus-visible:items-center focus-visible:rounded-button focus-visible:border focus-visible:border-border focus-visible:bg-card focus-visible:px-4",
            focusRing,
          )}
        >
          {copy.skipToList}
        </button>
      )}
      <div
        ref={stageRef}
        // 모바일: 칸은 하단 탭 아래까지(아래 음수 여백으로 탭이 칸 아랫부분 위에 겹친다). isolate라 탭이 시트보다 위에 그려진다
        className="relative isolate -mb-[calc(var(--lm-layout-tab-bar-height)+env(safe-area-inset-bottom,0px))] h-[calc(100dvh-env(safe-area-inset-top,0px))] min-h-[30rem] overflow-hidden desktop:isolation-auto desktop:mb-0 desktop:flex desktop:h-auto desktop:min-h-0 desktop:flex-1 desktop:flex-col desktop:overflow-visible"
      >
        {desktop ? (
          desktopTarget ? (
            createPortal(canvas, desktopTarget)
          ) : null
        ) : (
          <div className="absolute inset-0">{canvas}</div>
        )}
        <MapSheet
          snap={s.snap}
          onSnapChange={s.setSnap}
          onLowTap={() => s.sheetEvent("sheetTap")}
          desktop={desktop}
          tabLift={tabBar.lift}
          safeBottom={tabBar.safeBottom}
          header={header}
          lowLine={<LowLine s={s} />}
          footer={
            s.selected ? (
              <MapPlaceDetailActions {...detailProps(s, s.selected, flags)} />
            ) : null
          }
          bodyClassName="px-(--lm-layout-gutter) desktop:px-10"
        >
          {body}
        </MapSheet>
      </div>
    </Frame>
  );
}

/* ---------- 틀 ---------- */

function Frame({
  children,
  announce,
  loginSheet,
  list = false,
}: {
  children: ReactNode;
  announce: string;
  loginSheet: ReactNode;
  list?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col",
        list &&
          "mx-auto w-full max-w-(--lm-layout-max-width) desktop:max-w-none",
      )}
    >
      <h1 className="sr-only">{copy.screenTitle}</h1>
      <p id={KEYS_HINT_ID} className="sr-only">
        {copy.mapKeysHint}
      </p>
      {children}
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      {loginSheet}
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "-ml-2 inline-flex h-11 items-center gap-1 self-start rounded-button pr-3 pl-1 type-label text-muted-foreground hover:text-foreground active:text-foreground",
        focusRing,
      )}
    >
      <ChevronLeft aria-hidden className="size-5" strokeWidth={1.5} />
      {copy.sheet.back}
    </button>
  );
}

function SheetHeader({
  s,
  onToggleFilter,
  toggle = null,
  inline = false,
}: {
  s: MapScreenState;
  /** 목록 보기(T5.32)처럼 바깥이 여백을 이미 가진 곳 */
  inline?: boolean;
  onToggleFilter: (key: Parameters<MapScreenState["toggleFilter"]>[0]) => void;
  /** 모두의 지도 전환(데스크톱 좌 칸, 목록 보기). 모바일은 지도 위에 뜬다 */
  toggle?: ReactNode;
}) {
  // 로그인이 닫힌 환경에서는 쓸 수 없는 즐겨찾기 칩을 숨긴다
  const loginOpen = useLoginOpen();
  const wrap = inline
    ? "flex flex-col gap-3 pb-3 desktop:gap-5"
    : "flex flex-col gap-3 px-(--lm-layout-gutter) pb-3 desktop:gap-5 desktop:px-10 desktop:pt-14 desktop:pb-4";
  if (s.selected) {
    return (
      <div className={wrap}>
        {toggle}
        <BackButton onClick={() => s.select(null)} />
      </div>
    );
  }
  if (s.layer === "all") {
    // 콜드 스타트와 오류는 본문이 제목을 가진다
    const titled =
      s.loadingPlaces ||
      s.crowdStatus === "loading" ||
      (s.crowdStatus === "ready" && s.ranked.length > 0);
    return (
      <div className={wrap}>
        {toggle}
        {titled ? (
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <h2 className="type-label">{copy.crowd.title}</h2>
            {s.ranked.length > 0 ? (
              <span className="type-caption text-muted-foreground">
                {copy.crowd.sort}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }
  if (s.loadingPlaces) {
    return (
      <div className={wrap}>
        {toggle}
        <HeaderSkeleton />
      </div>
    );
  }
  const emptyInRadius = s.places.length === 0;
  return (
    <div className={wrap}>
      {toggle}
      <div className="flex items-baseline justify-between gap-3 pt-1">
        <h2 className="type-label">
          {s.filterCount > 0
            ? copy.countFiltered(s.filtered.length)
            : copy.count(s.walk, s.places.length, s.capped)}
        </h2>
        <span className="ml-auto flex shrink-0 items-baseline gap-3">
          <HiddenNote count={s.hiddenCount} href={s.hiddenHref} />
          <span className="type-caption text-muted-foreground">
            {copy.sortHint}
          </span>
        </span>
      </div>
      {!s.online ? (
        <p className="flex items-center gap-1.5 type-caption text-muted-foreground">
          <WifiOff aria-hidden className="size-3.5" strokeWidth={1.5} />
          {copy.states.offline.stale}
        </p>
      ) : null}
      {/* 걷는 거리 안에 0곳이면 칩은 소용이 없어 숨긴다(필터로 0곳일 때는 남김) */}
      {emptyInRadius ? null : (
        <FilterChipRow
          filters={s.filters}
          onToggle={onToggleFilter}
          categoryOpen={s.categoryOpen}
          onCategoryOpen={s.setCategoryOpen}
          categories={s.categories}
          onCategory={s.setCategory}
          hideFavorites={!loginOpen}
        />
      )}
    </div>
  );
}

/** 낮게 접힌 시트의 한 줄: 머리의 개수와 같은 말 */
function LowLine({ s }: { s: MapScreenState }) {
  if (s.loadingPlaces) return <>{copy.states.loading}</>;
  if (s.layer === "all") return <>{copy.crowd.title}</>;
  return (
    <>
      {s.filterCount > 0
        ? copy.countFiltered(s.filtered.length)
        : copy.count(s.walk, s.places.length, s.capped)}
    </>
  );
}

function SheetBody({
  s,
  detailRef,
  flags,
}: {
  s: MapScreenState;
  detailRef: React.RefObject<HTMLDivElement | null>;
  flags: DetailFlags;
}) {
  if (s.loadingPlaces)
    return (
      <ListLoading
        label={s.mode === "locating" ? copy.states.locating : undefined}
      />
    );
  if (s.selected) {
    return (
      <div ref={detailRef} key={s.selected.id} className="lm-map-rise">
        <MapPlaceDetailBody {...detailProps(s, s.selected, flags)} />
      </div>
    );
  }
  if (s.layer === "all") {
    const back = () => s.setLayer("mine");
    let crowdBody: ReactNode;
    if (s.crowdStatus === "loading") crowdBody = <ListLoading />;
    else if (s.crowdStatus === "offline") crowdBody = <OfflineBlock />;
    else if (s.crowdStatus === "error")
      crowdBody = <CrowdErrorBlock onRetry={s.retryCrowd} onBack={back} />;
    else if (s.ranked.length === 0)
      crowdBody = <CrowdColdBlock onBack={back} />;
    else crowdBody = <CrowdRanking rows={s.ranked} onSelect={s.openCrowd} />;
    // 층을 바꾸면 본문이 8px 떠오른다(map.css lm-map-rise, 축소 모드면 즉시)
    return (
      <div key="crowd" className="lm-map-rise pb-8">
        {crowdBody}
      </div>
    );
  }
  if (s.filtered.length === 0) {
    const filtered = s.places.length > 0;
    return (
      <div className="pt-2 pb-8">
        <EmptyBlock
          filtered={filtered}
          walk={s.walk}
          expandTo={s.expandTo}
          onExpand={s.expand}
          onReset={s.resetFilters}
        />
      </div>
    );
  }
  return (
    <div className="pb-8">
      <PlaceList
        places={s.filtered}
        selectedId={null}
        onSelect={(id) => s.select(id)}
      />
    </div>
  );
}

/* ---------- 지도 칸 ---------- */

function MapLayer({
  s,
  inset,
  layoutKey,
  reduced,
  providerKind,
  desktop,
  floating,
}: {
  s: MapScreenState;
  inset: { top: number; bottom: number };
  layoutKey: string;
  reduced: boolean;
  providerKind: MapProviderKind;
  desktop: boolean;
  /** 지도 위 아래쪽에 뜨는 것(모두의 지도 전환) */
  floating: ReactNode;
}) {
  const base = s.base;
  const circles: CanvasCircle[] = [];
  if (base.center)
    circles.push({
      id: "base",
      center: base.center,
      radiusM: s.radiusM,
      tone: "base",
    });
  if (s.area)
    circles.push({
      id: "area",
      center: s.area,
      radiusM: s.radiusM,
      tone: "area",
    });

  const markers: CanvasMarker[] = [];
  if (base.center)
    markers.push({
      id: "__base",
      position: base.center,
      zIndex: 1,
      node: <BaseMarker kind={base.kind} />,
    });
  // 모두의 지도: 숫자 원만(D-49 A). 기준을 넘는 곳이 0곳이거나 숫자를 못 받았으면 식당 마커를 그리지 않는다(AC-MAP-2)
  if (s.layer === "all" && s.crowdStatus === "ready")
    for (const p of s.crowdMarkers) {
      const selected = p.id === s.selected?.id;
      markers.push({
        id: `crowd:${p.id}`,
        position: p.position,
        zIndex: selected ? 100 : 10,
        node: (
          <SaveDot
            place={p}
            selected={selected}
            onSelect={() => s.openCrowd(p)}
          />
        ),
      });
    }
  const byId = new Map(s.filtered.map((p) => [p.id, p]));
  for (const g of s.layer === "all" ? [] : s.groups) {
    if (g.kind === "single") {
      const p = byId.get(g.id);
      if (!p) continue;
      const selected = p.id === s.selected?.id;
      markers.push({
        id: p.id,
        position: p.position,
        zIndex: selected ? 100 : 10,
        node: (
          <WalkPill
            place={p}
            selected={selected}
            onSelect={() => s.select(p.id)}
          />
        ),
      });
    } else {
      markers.push({
        id: `__cluster:${g.ids.join(",")}`,
        position: g.position,
        zIndex: 20,
        node: (
          <ClusterPill
            count={g.ids.length}
            onOpen={() => s.openCluster(g.ids)}
          />
        ),
      });
    }
  }

  const focus = s.selected
    ? { key: s.selected.id, position: s.selected.position }
    : null;

  return (
    <MapCanvas
      key={s.mapLoad.attempt}
      providerKind={providerKind}
      initialCenter={
        s.searchCenter ?? base.center ?? { lat: 37.5665, lng: 126.978 }
      }
      circles={circles}
      markers={s.loadingPlaces ? markers.slice(0, 1) : markers}
      fit={s.fit}
      focus={focus}
      moveTo={s.moveTo}
      inset={inset}
      layoutKey={layoutKey}
      reducedMotion={reduced}
      onLoaded={() => s.dispatchMap("loaded")}
      onFailed={() => s.dispatchMap("failed")}
      onUserMoved={s.onUserMoved}
      onView={s.setView}
      onMapTap={() => {
        if (s.selected) s.select(null);
      }}
      onGesture={desktop ? undefined : () => s.sheetEvent("mapGesture")}
      describedById={KEYS_HINT_ID}
      className="size-full"
    >
      {s.mapLoad.status === "loading" ? (
        <Skeleton aria-hidden className="absolute inset-0 z-[1] rounded-none" />
      ) : null}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 px-(--lm-layout-gutter) pt-3",
          desktop && "px-6 pt-6",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="pointer-events-auto flex min-w-0 flex-1">
            {base.center ? (
              <BaseChip
                name={baseName(s)}
                kind={base.kind}
                onReturn={s.area ? s.returnToBase : null}
              />
            ) : null}
          </div>
          <div className="pointer-events-auto">
            <LocateButton
              onClick={() => void s.moveToHere()}
              busy={s.locating}
            />
          </div>
        </div>
        {s.showResearch && s.online ? (
          <div className="pointer-events-auto flex justify-center">
            <ResearchButton onClick={s.research} />
          </div>
        ) : null}
      </div>
      {floating}
    </MapCanvas>
  );
}
