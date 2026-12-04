"use client";
// 오늘(홈) 화면 (T5.15~T5.25, G3 D1, DESIGN.md 5장 "오늘(홈) 화면", PRD REC-01~12, 12장).
//
// 흐름: 서버가 넘긴 사용자 값(사무실 핀, 예산, 도보 분, 못 먹는 음식, 다시 안 갈 곳) → 기준 위치 → 카카오 FD6 반경 검색
//   (세션 메모리, src/lib/kakao/queries.ts) → 후보 변환(candidates.ts) → 추천 엔진(브라우저, 시드 고정) → 카드.
// 구성: 머리(기준 위치 칩, 끼니 토글, 날짜, 제목) → [어제 피드백 띠 자리, T6.8] → 큰 카드 → 대안 두 장 → 하단 고정 행동 줄.
// 상태: 로딩(같은 자리 스켈레톤), 0곳(넓히기, 예산 풀기), 1~2곳(있는 만큼 + 안내), 카카오 오류(다시 시도 + 네이버 지도),
//   오프라인(받은 묶음이 있으면 그대로, 없으면 안내), 위치 없음(로그인 유도 또는 사무실 추가), 저장 값 읽기 실패.
// 모션: CSS만(today.css). 첫 화면 페이드 하나, 다시 뽑기 셔플, 대안 교환. 축소 모드면 바로 바꾼다.
// 데이터 규칙: 카카오 값과 현위치 좌표는 메모리(TanStack Query, today-store)에만 둔다. 서버, 분석 이벤트로 보내지 않는다.
// 카드 행동(T5.20, REC-08): 길찾기는 하단 줄과 그냥 골라줘 결과(상세와 같은 흐름, 방문 후보 저장), "상세"는 바텀시트,
//   즐겨찾기, 다시 안 갈래요, 투표에 추가(플래그)는 큰 카드 "상세" 옆 더 보기. 모두 누른 뒤에 받는 묶음이다(홈 첫 로드 예산).
// 다시 안 갈래요: 그 카드만 빼고(세션 다시 안 갈 곳 + 하드 필터) 같은 자리를 다음 후보로 채운다(refillDeck). 되돌리기는 원래 묶음.
// 분석 이벤트(T5.39): recommendation_shown(같은 묶음 한 번), recommendation_reshuffled, card_swiped(대안을 큰 카드로),
//   just_pick_clicked. directions_clicked와 favorite_added는 상세와 같은 흐름이 보낸다.
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type ReactNode,
} from "react";
import { focusRing } from "@/components/ui/interaction";
import { homeCopy } from "@/copy/home";
import {
  notifyLoginSoon,
  useLoginOpen,
} from "@/features/auth/login-prompt/gate";
import { currentPathForNext } from "@/features/auth/login-prompt/triggers";
import { locateOnce } from "@/features/onboarding/geolocation";
import { FeedbackBandSlot } from "@/features/feedback/band-slot";
import { shouldShowTastePrompt } from "@/features/taste/prompt-rule";
import { TasteBandSlot } from "@/features/taste/slot";
import { isCategorySlug } from "@/features/place/categories";
import { searchRadiusFromWalkMinutes } from "@/lib/format/number";
import {
  prefetchKakaoSearch,
  restaurantsInRadiusQuery,
} from "@/lib/kakao/queries";
import { DEFAULT_MAP_CENTER } from "@/lib/map/constants";
import type { DirectionsOrigin } from "@/lib/naver/directions";
import { useOnlineStatus } from "@/lib/network";
import type { RecoHistory, RecoSettings } from "@/lib/reco/types";
import { endedMeal, getMeal, kstDateKey, type Meal } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  afterLocate,
  resolveBase,
  sortOffices,
  type BaseChoice,
  type HereState,
} from "./base-location";
import { preloadArt } from "./card-bits";
import type { TodayCard } from "./card-model";
import { CardMore } from "./card-more";
import {
  cardSwiped,
  firstShow,
  justPickClicked,
  recommendationReshuffled,
  recommendationShown,
  todayEvent,
} from "./events";
import { deckKey, JustPickLayer, useJustPick } from "./just-pick";
import type { TodayData } from "./load-today";
import {
  ActionBarSkeleton,
  ALT_LIST,
  AltRow,
  spotOf,
  TodayActionBar,
  TodayHero,
  TodayPicksSkeleton,
} from "./today-cards";
import { noticeText, TodayHeader } from "./today-header";
import { ShortNote } from "./today-states-light";
import { homeStatsQuery, preloadPlaceStats } from "./stats-query";
import { RELAXED_BUDGET_KRW, useTodaySession } from "./today-store";
import { preloadDirections, useCardDirections } from "./use-card-directions";
import { useReducedMotion } from "./use-reduced-motion";
import { DecidePick } from "./decide-pick";
import { useDecision, useMealDecided } from "./use-decision";
import "./today.css";

const copy = homeCopy.today;
/** 퇴장 애니메이션 끝 이벤트가 오지 않을 때(탭 숨김 등) 바꿔 끼우는 안전 시간. exit fast(180ms)보다 넉넉하게 */
const EXIT_FALLBACK_MS = 400;

type Shuffle = "idle" | "leaving" | "entering";
type Engine = typeof import("./engine");
const loadEngine = () => import("./engine");
/** 빈 상태, 오류, 오프라인, 위치 없음 카드. 처음 필요할 때 받는다(공통 상태 컴포넌트와 Base UI 버튼이 홈 첫 로드 밖) */
const states = () => import("./today-states");
const EmptyDeck = lazy(() => states().then((m) => ({ default: m.EmptyDeck })));
const KakaoErrorCard = lazy(() =>
  states().then((m) => ({ default: m.KakaoErrorCard })),
);
const LoadFailedCard = lazy(() =>
  states().then((m) => ({ default: m.LoadFailedCard })),
);
const NeedLocationCard = lazy(() =>
  states().then((m) => ({ default: m.NeedLocationCard })),
);
const preloadStaleNote = () => import("./today-stale-note");
const StaleNote = lazy(preloadStaleNote);
const OfflineCard = lazy(() =>
  states().then((m) => ({ default: m.OfflineCard })),
);
/** 로그인 유도 시트(T4.13). 감싸개와 로그인 문구까지 누른 뒤에 받는다(홈 첫 로드 예산) */
const LoginPromptSheet = lazy(() =>
  import("@/features/auth/login-prompt/use-login-prompt").then((m) => ({
    default: m.LoginPromptSheet,
  })),
);
/** 투표 시트 도우미(T7.11, T7.12). 누른 뒤에 받는다(홈 첫 로드 200KB 예산) */
const pollEntry = () => import("@/features/poll/create/add-to-poll");
/** 투표 만들기 시트 자리(T7.11, T7.12). 진입점이 보일 때만 비동기로 받는다(홈 첫 로드 밖) */
const HomePollEntries = lazy(
  () => import("@/features/poll/create/home-entries"),
);
/** "상세" 바텀시트(T5.20). 처음 누를 때 받는다(시트 진입점, 상세 문구, 빈 집계가 홈 첫 로드 밖) */
const loadDetail = () => import("./today-detail");
const TodayDetail = lazy(loadDetail);
/** 근처 식당 목록(REC-14, D-48). 링크에 손이 닿을 때 미리 받는다 */
const loadNearby = () => import("./nearby-list");
/** "어디서 드셨어요?" 띠(FB-08). 조건이 맞을 때만 받는다 */
const WhereBand = lazy(() => import("./where-band"));
const WHERE_DISMISSED_KEY = "lm-where-dismissed";
function readWhereDismissed(): string | null {
  try {
    return window.localStorage.getItem(WHERE_DISMISSED_KEY);
  } catch {
    return null;
  }
}
const NearbyList = lazy(loadNearby);
const preloadDetail = () => {
  void loadDetail().then(
    (m) => m.preload(),
    () => undefined,
  );
};
type Swap = { phase: "out"; slot: number } | { phase: "in" } | null;

export type TodayScreenProps = {
  data: TodayData;
  /** 친구랑 정하기, 회식 모드 진입점(REC-10, flags.pollEntry). 서버가 판정해 넘긴다 */
  showEntries: boolean;
  /** 투표에 추가(7단계, flags.pollEntry). 없으면 더 보기에 보이지 않는다 */
  onAddToPoll?: (card: TodayCard) => void;
  /** 식당 메모(T10.15, flags.userPlaceMemo): 큰 카드 메모 배지, 상세 이름표, 카카오 오류 때 즐겨찾기에서 고르기. 서버가 판정해 넘긴다 */
  placeMemo?: boolean;
  /** 여기로 갈게요 결정(REC-13, D-48, flags.decideButton). 서버가 판정해 넘긴다 */
  decide?: boolean;
};

/** 묶음 안 번호 순서. 묶음이 바뀌어 길이가 달라도 0..n-1의 순열이 되게 맞춘다 */
function normalizeOrder(order: readonly number[], n: number): number[] {
  const kept = order.filter((i) => i < n);
  for (let i = 0; i < n; i++) if (!kept.includes(i)) kept.push(i);
  return kept.slice(0, n);
}

export function TodayScreen({
  data,
  showEntries,
  onAddToPoll,
  placeMemo = false,
  decide = false,
}: TodayScreenProps) {
  const router = useRouter();
  const session = useTodaySession();
  const { patch, redraw, setMap } = session;
  const reduced = useReducedMotion();
  const online = useOnlineStatus();
  const [login, setLogin] = useState<{ open: boolean; next: string } | null>(
    null,
  );
  // 로그인이 닫힌 환경(flags.auth 꺼짐)에서는 시트 대신 "곧 열립니다" 토스트(gate.tsx)
  const loginOpen = useLoginOpen();
  const promptSave = () => {
    if (!loginOpen) {
      notifyLoginSoon();
      return;
    }
    setLogin({ open: true, next: currentPathForNext(window.location) });
  };
  const [announcement, setAnnouncement] = useState("");
  const [shuffle, setShuffle] = useState<Shuffle>("idle");
  const [swap, setSwap] = useState<Swap>(null);
  const pending = useRef<(() => void) | null>(null);
  const fallback = useRef<number | null>(null);
  const heroRef = useRef<HTMLElement>(null);

  /* ---------- 시각과 끼니 (T5.15, REC-01) ---------- */

  const [now, setNow] = useState(() => new Date(data.nowIso));
  const lastAuto = useRef(getMeal(new Date(data.nowIso)));
  // 1분마다 시각을 새로 보고, 15:00(KST)을 넘기면 저녁으로 자동 전환한다(수동으로 고른 적이 없을 때)
  useEffect(() => {
    const t = window.setInterval(() => {
      const next = new Date();
      setNow(next);
      const m = getMeal(next);
      if (m === lastAuto.current) return;
      lastAuto.current = m;
      const store = useTodaySession.getState();
      if (store.mealOverride !== null) return;
      store.redraw();
      setAnnouncement(copy.meal.changed(copy.meal[m]));
    }, 60_000);
    return () => window.clearInterval(t);
  }, []);
  const autoMeal = getMeal(now);
  const meal: Meal = session.mealOverride ?? autoMeal;

  /* ---------- 기준 위치 (T5.16, REC-02) ---------- */

  const offices = useMemo(() => sortOffices(data.offices), [data.offices]);
  const base = resolveBase(session.choice, offices, session.here);
  const center = base.center;
  const walk = session.walkOverride ?? data.prefs.walk;
  const radiusM = searchRadiusFromWalkMinutes(walk);

  const locate = useCallback(async () => {
    patch({ here: { status: "locating" } });
    const r = await locateOnce();
    const here: HereState = r.ok
      ? { status: "ok", position: { lat: r.target.lat, lng: r.target.lng } }
      : { status: r.reason };
    const next = afterLocate(here, data.offices);
    patch({ here, choice: next.choice, notice: next.notice, order: [0, 1, 2] });
  }, [patch, data.offices]);

  // 카카오 검색 모듈과 SDK, 집계 읽기 청크를 측위와 나란히 미리 받는다(T5.41, AC-REC-4). 검색 자체는 기준점이 정해진 뒤 쿼리가 한다
  useEffect(() => {
    prefetchKakaoSearch();
    preloadPlaceStats();
  }, []);

  // 처음 현위치가 기준이면(사무실 없음) 한 번 찾는다
  const needsFirstLocate = base.kind === "here" && base.state.status === "idle";
  useEffect(() => {
    if (needsFirstLocate) void locate();
  }, [needsFirstLocate, locate]);

  // 첫 시드(묶음 재현용). 세션에 이미 있으면 그대로 쓴다(탭을 오가도 같은 묶음)
  const seedMissing = session.draw.seed === null;
  useEffect(() => {
    if (seedMissing) redraw();
  }, [seedMissing, redraw]);

  /* ---------- 후보와 묶음 (REC-03, REC-05) ---------- */

  // 계산 묶음은 카카오 검색과 나란히 받는다(첫 로드 번들 밖). 받지 못하면(오프라인 청크 실패) 오류 안내와 다시 시도
  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineFailed, setEngineFailed] = useState(false);
  const [engineAttempt, setEngineAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    preloadArt();
    loadEngine().then(
      (m) => {
        if (alive) setEngine(m);
      },
      () => {
        if (alive) setEngineFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [engineAttempt]);

  const query = useQuery({
    ...restaurantsInRadiusQuery(center ?? DEFAULT_MAP_CENTER, radiusM),
    enabled: center !== null && online && !data.loadFailed,
  });
  const places = query.data?.places;
  // 받은 결과가 생기면(온라인) "연결 전 결과" 줄 청크를 미리 받아 둔다. 끊긴 뒤에는 받을 수 없기 때문이다(T8.3)
  const hasPlaces = Boolean(places);
  useEffect(() => {
    if (hasPlaces && online) void preloadStaleNote().catch(() => {});
  }, [hasPlaces, online]);

  const placesById = useMemo(
    () => new Map((places ?? []).map((p) => [p.id, p])),
    [places],
  );
  // 우리 DB 집계(👍, 가격 제보, 폐업, 웨이팅, 할인 표시, T6.11). 후보 집합마다 한 번. 실패하거나 오프라인이면
  // 중립값(콜드 스타트)으로 카드를 낸다. 받는 동안만 스켈레톤을 유지해 카드가 눈앞에서 바뀌지 않게 한다.
  const placeIds = useMemo(() => (places ?? []).map((p) => p.id), [places]);
  // 본인 메모(T10.15)도 같은 요청에서 받는다. 메모는 카드 배지 표시 전용이고 엔진에는 넘기지 않는다
  const memoOn = placeMemo && data.signedIn;
  const statsQuery = useQuery({
    ...homeStatsQuery(placeIds, memoOn),
    enabled: placeIds.length > 0 && online,
  });
  const statsRows = statsQuery.data?.rows;
  const memos = statsQuery.data?.memos;
  // 카드 대표 메뉴(T10.16e): 표시 전용, 엔진에 넘기지 않는다(AC-MENU-2)
  const menus = statsQuery.data?.menus;
  const statsSettled =
    placeIds.length === 0 ||
    statsQuery.isSuccess ||
    statsQuery.isError ||
    !online;
  const candidates = useMemo(
    () =>
      engine && places && center && statsSettled
        ? engine.toCandidates(places, center, engine.statsLookup(statsRows))
        : null,
    [engine, places, center, statsSettled, statsRows],
  );
  const budgetKRW = session.budgetRelaxed
    ? RELAXED_BUDGET_KRW
    : meal === "lunch"
      ? data.prefs.lunch
      : data.prefs.dinner;
  const settings = useMemo<RecoSettings>(
    () => ({
      meal,
      budgetKRW,
      walkMinutes: walk,
      avoid: data.avoid,
      craving: {
        categories: data.craving.categories.filter(isCategorySlug),
        until: data.craving.until ? new Date(data.craving.until) : null,
      },
      liked: data.liked.filter(isCategorySlug),
    }),
    [meal, budgetKRW, walk, data.avoid, data.craving, data.liked],
  );
  const sessionBlocked = session.blocked;
  const sessionDisliked = session.reroll.disliked;
  const history = useMemo<RecoHistory>(
    // 방문과 내 평가(선호 P, 반복 R, T6.11). 카테고리는 이번 후보의 카카오 값에서만 찾는다(저장하지 않는 값).
    // 다시 안 갈 곳은 서버 목록 + 이번 세션에 누른 곳. 다시 뽑기 3연속 약한 부정은 세션 메모리 값.
    // 투표 승리(pollWins)는 7단계가 채운다.
    () => ({
      visits: engine
        ? engine.toVisits(data.history, (id) => {
            const p = placesById.get(id);
            return p ? engine.kakaoCategorySlug(p.categoryName) : null;
          })
        : [],
      blocked: new Set([...data.blocked, ...sessionBlocked]),
      sessionDisliked,
    }),
    [
      engine,
      data.history,
      placesById,
      data.blocked,
      sessionBlocked,
      sessionDisliked,
    ],
  );
  const { seed, at, seen, fallback: fallbackSeen } = session.draw;
  // 다시 안 갈래요로 한 자리를 비운 묶음. 같은 시드인 동안만 쓴다(다시 뽑기, 끼니, 기준 위치를 바꾸면 새 묶음)
  const held =
    session.held && session.held.seed === seed ? session.held.slots : null;
  const deck = useMemo(() => {
    if (!engine || !candidates || seed === null) return null;
    const input = { candidates, settings, history, seen, now: new Date(at) };
    return held
      ? engine.refillDeck(input, seed, held)
      : engine.drawDeck(input, seed, fallbackSeen);
  }, [
    engine,
    candidates,
    settings,
    history,
    seen,
    at,
    seed,
    fallbackSeen,
    held,
  ]);
  const drawnAt = useMemo(() => new Date(at), [at]);
  const cards = useMemo(
    () =>
      engine && deck
        ? engine.toCards(deck.result.picks, placesById, meal, drawnAt)
        : [],
    [engine, deck, placesById, meal, drawnAt],
  );
  const order = normalizeOrder(session.order, cards.length);

  /* ---------- 같이 정하기 (T7.11, T7.12, REC-10, D-15) ---------- */

  /** 진입 로직은 누른 뒤 받는 모듈(add-to-poll)에 있다. 여기서는 값만 넘긴다(홈 첫 로드 200KB 예산) */
  const homePoll = {
    meal,
    cards,
    offices: data.offices,
    choice: session.choice,
  };
  /** 비로그인 진입: 로그인 유도 시트를 열고 돌아올 경로(D-15 안건 15) */
  const needLogin = (next: string) => {
    if (!loginOpen) {
      notifyLoginSoon();
      return;
    }
    setLogin({ open: true, next });
  };
  /** 카드 더 보기 "투표에 추가" (D-15 안건 9) */
  const addCardToPoll = showEntries
    ? (card: TodayCard) => {
        if (!data.signedIn) {
          promptSave();
          return;
        }
        void pollEntry().then((m) => m.addHomeCard(card, meal));
      }
    : onAddToPoll;
  const heroIndex = order[0] ?? 0;
  const hero = cards[heroIndex];
  const key = deckKey(cards);
  const shortage = engine && deck ? engine.shortageOf(deck.result, walk) : null;
  /* ---------- 여기로 갈게요 (REC-13, D-48) ---------- */
  const decision = useDecision({
    enabled: decide,
    meal,
    todayKey: kstDateKey(now),
    signedIn: data.signedIn,
    online,
    algoVersion: deck?.result.algoVersion ?? "",
    onLogin: promptSave,
  });
  /* ---------- 근처 식당 목록 (REC-14, D-48) ---------- */
  const [nearbyOpen, setNearbyOpen] = useState(false);
  const nearbyBase = useMemo(
    () =>
      decide && engine && candidates
        ? engine.nearbyRows(candidates, placesById, settings, now)
        : null,
    [decide, engine, candidates, placesById, settings, now],
  );
  // 브라우저 뒤로 가기로 닫는다(목록은 홈 안의 한 화면이라 주소는 그대로)
  useEffect(() => {
    if (!nearbyOpen) return;
    const onPop = () => setNearbyOpen(false);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [nearbyOpen]);
  const openNearby = (forMeal: Meal | null = null) => {
    setNearbyMeal(forMeal);
    window.history.pushState({ lmNearby: true }, "");
    setNearbyOpen(true);
    window.scrollTo({ top: 0 });
  };
  /* ---------- "어디서 드셨어요?" (FB-08, D-48) ---------- */
  const todayKey = kstDateKey(now);
  const ended = decide && data.signedIn && online ? endedMeal(now) : null;
  const endedDecided = useMealDecided(ended, todayKey, ended !== null);
  // 안 먹었어요, 고른 뒤: 그날 그 끼니는 다시 묻지 않는다(이 기기 편의 값, 날짜와 끼니만)
  const [whereDismissed, setWhereDismissed] = useState<string | null>(() =>
    typeof window === "undefined" ? null : readWhereDismissed(),
  );
  const whereKey = ended ? `${todayKey}:${ended}` : null;
  const dismissWhere = () => {
    if (!whereKey) return;
    setWhereDismissed(whereKey);
    try {
      window.localStorage.setItem(WHERE_DISMISSED_KEY, whereKey);
    } catch {}
  };
  const showWhere =
    ended !== null && endedDecided === false && whereDismissed !== whereKey;
  const [nearbyMeal, setNearbyMeal] = useState<Meal | null>(null);
  const decidedHere =
    decide &&
    decision.decidedId !== null &&
    cards.some((c) => c.id === decision.decidedId);

  /* ---------- 지도 동기화(데스크톱 우측, @map 슬롯) ---------- */

  const activeId = hero?.id ?? null;
  useEffect(() => {
    setMap({
      base: center ? { kind: base.kind, center, radiusM } : null,
      pins: cards.map((c) => ({
        id: c.id,
        name: c.name,
        position: c.position,
      })),
      activeId,
    });
    // cards는 key가 같으면 같은 곳들이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setMap, center, base.kind, radiusM, key, activeId]);

  /* ---------- 분석 이벤트 (T5.39, PRD 10.2) ---------- */

  const round = session.draw.round;
  useEffect(() => {
    if (!deck || cards.length === 0) return;
    // 같은 묶음은 탭을 오가 다시 그려져도 한 번만
    if (!firstShow(`${round}:${key}`)) return;
    todayEvent(
      recommendationShown({
        meal,
        baseKind: base.kind,
        algoVersion: deck.result.algoVersion,
        placeIds: cards.map((c) => c.id),
        menuCards: cards.filter((c) => menus?.[c.id]).length,
      }),
    );
    // 같은 묶음에서는 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, key]);

  /* ---------- 카드 행동 (T5.20, REC-08) ---------- */

  const origin = useMemo<DirectionsOrigin | null>(() => {
    if (base.kind === "office") {
      return { kind: "office", name: base.office.name, position: base.center };
    }
    return base.center
      ? {
          kind: "current",
          name: copy.location.options.here,
          position: base.center,
        }
      : null;
    // base는 렌더마다 새 객체다. 기준 위치가 같으면 같은 출발지
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.kind, base.kind === "office" ? base.office.name : null, center]);
  const cardDirections = useCardDirections({
    meal,
    origin,
    signedIn: data.signedIn,
    online,
  });
  // 오늘 길찾기를 누르면 답하지 않은 어제 피드백 띠를 한 줄로 접는다(T6.8, D-11 안건 2)
  const directions = {
    opening: cardDirections.opening,
    open: (card: TodayCard) => {
      patch({ directedOn: kstDateKey(new Date()) });
      cardDirections.open(card);
    },
  };
  // 카드가 보이면 길찾기 흐름을 받아 둔다(누르는 순간 탭 안에서 동기로 앱, 새 탭을 열게)
  const hasCards = cards.length > 0;
  useEffect(() => {
    if (hasCards) void preloadDirections().catch(() => undefined);
  }, [hasCards]);

  const [detail, setDetail] = useState<{
    open: boolean;
    card: TodayCard;
  } | null>(null);
  const openDetail = (card: TodayCard) => setDetail({ open: true, card });

  // 다시 안 갈래요: 뺀 곳의 원래 묶음(되돌리기용). 장소 id만 담긴 메모리 값
  const cardsRef = useRef(cards);
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);
  const beforeBlock = useRef(
    new Map<string, { seed: number; slots: readonly string[] }>(),
  );
  // 두 함수는 스토어(getState)와 ref만 읽어, 카드가 바뀐 뒤 토스트의 되돌리기에서 불러도 맞게 동작한다
  function blockCard(placeId: string) {
    const s = useTodaySession.getState();
    const ids = cardsRef.current.map((c) => c.id);
    const blocked = new Set([...s.blocked, placeId]);
    if (s.draw.seed !== null && ids.includes(placeId)) {
      beforeBlock.current.set(placeId, { seed: s.draw.seed, slots: ids });
      s.patch({
        blocked,
        held: {
          seed: s.draw.seed,
          slots: ids.map((id) => (id === placeId ? null : id)),
        },
      });
    } else {
      s.patch({ blocked });
    }
    setDetail(null);
    setAnnouncement(copy.blockedReplaced);
    // 누른 메뉴와 큰 카드가 바뀌므로 포커스를 새 큰 카드로
    requestAnimationFrame(() =>
      heroRef.current?.focus({ preventScroll: true }),
    );
  }
  function restoreCard(placeId: string) {
    const s = useTodaySession.getState();
    const blocked = new Set(s.blocked);
    blocked.delete(placeId);
    const before = beforeBlock.current.get(placeId);
    beforeBlock.current.delete(placeId);
    s.patch(
      before && before.seed === s.draw.seed
        ? { blocked, held: { seed: before.seed, slots: before.slots } }
        : { blocked },
    );
    setAnnouncement(copy.blockRestored);
  }

  /* ---------- 셔플 (T5.18, REC-05) ---------- */

  const finishShuffle = useCallback(() => {
    if (fallback.current !== null) window.clearTimeout(fallback.current);
    fallback.current = null;
    const apply = pending.current;
    pending.current = null;
    if (!apply) return;
    apply();
    setShuffle("entering");
  }, []);

  useEffect(
    () => () => {
      if (fallback.current !== null) window.clearTimeout(fallback.current);
    },
    [],
  );

  /** 지금 묶음을 흐리게 내보낸 뒤 apply로 바꾸고 새 블록을 순서대로 보인다. 축소 모드면 바로 */
  function shuffleThen(apply: () => void, message: string) {
    setAnnouncement(message);
    if (reduced || cards.length === 0 || shuffle === "leaving") {
      apply();
      return;
    }
    pending.current = apply;
    setShuffle("leaving");
    fallback.current = window.setTimeout(finishShuffle, EXIT_FALLBACK_MS);
  }

  function onDeckAnimationEnd(e: AnimationEvent<HTMLDivElement>) {
    // 등장 페이드(첫 화면, 다시 뽑기 순차 등장)가 모두 끝나면 data-played를 단다(today.css가 그 뒤 등장 애니메이션을 끈다).
    // 다른 탭에 갔다 돌아오면 Next.js가 숨겨 둔 화면을 다시 보이는데(display: none → 보임), CSS 애니메이션은 이때 처음부터
    // 다시 재생돼 이미 받은 카드가 0.3초 동안 투명했다가 나타났다. React 상태가 아니라 DOM 속성이라 다시 그리지 않는다.
    // 묶음이 바뀌면(key) 새 요소라 속성 없이 다시 등장한다. 퇴장(leaving)은 이 속성과 무관하게 재생된다.
    if (
      e.animationName === "lm-today-fade-in" &&
      shuffle !== "leaving" &&
      e.currentTarget
        .getAnimations?.({ subtree: true })
        .every((a) => a.playState === "finished")
    ) {
      e.currentTarget.dataset.played = "";
    }
    if (e.target !== e.currentTarget) return;
    if (shuffle === "leaving" && e.animationName === "lm-today-fade-out") {
      finishShuffle();
    }
  }

  function reroll() {
    const count = session.rerolls + 1;
    const shownCategories = cards.map((c) => c.category);
    shuffleThen(() => {
      const prev = useTodaySession.getState().reroll;
      redraw(cards.map((c) => c.id));
      patch({
        rerolls: count,
        reroll: engine ? engine.noteReroll(prev, shownCategories) : prev,
      });
      todayEvent(recommendationReshuffled(count));
    }, copy.rerolled);
  }

  function changeMeal(next: Meal) {
    if (next === meal) return;
    shuffleThen(() => {
      patch({ mealOverride: next });
      redraw();
    }, copy.meal.changed(copy.meal[next]));
  }

  function chooseBase(choice: BaseChoice) {
    setShuffle("idle");
    if (choice.kind === "here") {
      patch({ choice, notice: null, order: [0, 1, 2] });
      void locate();
      return;
    }
    if (base.kind === "office" && base.office.id === choice.id) return;
    patch({ choice, notice: null, order: [0, 1, 2] });
    redraw();
    const office = offices.find((o) => o.id === choice.id);
    if (office) setAnnouncement(copy.location.changed(office.name));
  }

  function widen(to: number) {
    setShuffle("idle");
    patch({ walkOverride: to, order: [0, 1, 2] });
    setAnnouncement(copy.shortage.widened(to));
  }

  function relaxBudget() {
    patch({ budgetRelaxed: true, order: [0, 1, 2] });
    setAnnouncement(copy.shortage.budgetRelaxed);
  }

  /* ---------- 대안 교환 (REC-04) ---------- */

  function applySwap(slot: number) {
    const next = [...order];
    const a = next[0];
    const b = next[slot];
    if (a === undefined || b === undefined) return;
    next[0] = b;
    next[slot] = a;
    patch({ order: next });
    return cards[b];
  }

  function promote(slot: number) {
    if (pick.rolling || swap) return;
    const name = cards[order[slot] ?? -1]?.name ?? "";
    // D1에는 넘기기가 없다. 대안을 큰 카드로 올리는 것이 "다음 카드 보기"에 해당한다(position은 묶음 안 순서)
    todayEvent(cardSwiped(order[slot] ?? slot));
    if (reduced) {
      applySwap(slot);
      setAnnouncement(copy.single.swapped(name));
      // 누른 대안 버튼이 사라지므로 포커스를 새 큰 카드로 옮긴다(T5.25)
      requestAnimationFrame(() => heroRef.current?.focus());
      return;
    }
    swapDone.current = false;
    setSwap({ phase: "out", slot });
    swapTimer.current = window.setTimeout(
      () => finishSwap(slot, name),
      EXIT_FALLBACK_MS,
    );
  }

  const swapDone = useRef(false);
  const swapTimer = useRef<number | null>(null);
  function finishSwap(slot: number, name: string) {
    if (swapTimer.current !== null) window.clearTimeout(swapTimer.current);
    swapTimer.current = null;
    if (swapDone.current) return;
    swapDone.current = true;
    applySwap(slot);
    setSwap({ phase: "in" });
    setAnnouncement(copy.single.swapped(name));
    requestAnimationFrame(() =>
      heroRef.current?.focus({ preventScroll: true }),
    );
  }

  function onHeroAnimationEnd(e: AnimationEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (swap?.phase === "out" && e.animationName === "lm-today-fade-out") {
      const name = cards[order[swap.slot] ?? -1]?.name ?? "";
      finishSwap(swap.slot, name);
    } else if (swap?.phase === "in") {
      setSwap(null);
    }
  }
  // 교환 등장 끝 이벤트가 오지 않을 때를 대비
  useEffect(() => {
    if (swap?.phase !== "in") return;
    const t = window.setTimeout(() => setSwap(null), 600);
    return () => window.clearTimeout(t);
  }, [swap]);

  /* ---------- 그냥 골라줘 (T5.22, REC-12) ---------- */

  const pick = useJustPick({
    cards,
    reduced,
    onPicked: (card) => todayEvent(justPickClicked(meal, card.id)),
    onSettle: (index) => {
      // 결과가 대안이면 큰 카드로 올려 둔다(닫은 뒤 바로 그 카드, 지도 핀도 따라감)
      const slot = order.indexOf(index);
      if (slot > 0) applySwap(slot);
    },
  });

  /* ---------- 그리기 ---------- */

  const header = (
    <TodayHeader
      meal={meal}
      now={now}
      onMeal={changeMeal}
      base={base}
      offices={offices}
      signedIn={data.signedIn}
      onChoose={chooseBase}
      onSaveOffice={loginOpen ? promptSave : undefined}
      notice={noticeText(session.notice)}
      aside={
        nearbyBase ? (
          <button
            type="button"
            onClick={() => openNearby()}
            onPointerEnter={() => void loadNearby()}
            onFocus={() => void loadNearby()}
            className={cn(
              "-my-3 inline-flex min-h-11 items-center rounded-sm type-caption text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground",
              focusRing,
            )}
          >
            {copy.decide.nearby(nearbyBase.length)}
          </button>
        ) : undefined
      }
    />
  );

  const locating =
    base.kind === "here" &&
    (base.state.status === "locating" || base.state.status === "idle");
  const needLocation =
    base.kind === "here" &&
    (base.state.status === "denied" || base.state.status === "unavailable")
      ? base.state.status
      : null;

  /** 친구랑 정하기, 회식 모드(지연 로딩). inline: 대안 제목 줄 오른쪽 작은 글자(D-25), 아니면 따로 한 줄 */
  const pollEntries = (inline: boolean) =>
    showEntries ? (
      <Suspense
        fallback={
          <span aria-hidden className={inline ? "h-6" : "mt-4 min-h-11"} />
        }
      >
        <HomePollEntries
          homePoll={homePoll}
          signedIn={data.signedIn}
          disabled={!online || cards.length < 2}
          onNeedLogin={needLogin}
          inline={inline}
        />
      </Suspense>
    ) : null;

  let body: ReactNode;
  /** 카드나 스켈레톤이 하단 행동 줄을 쓰는가(아래 여백을 줄이 맡는다) */
  let docked = false;
  if (data.loadFailed) {
    body = <LoadFailedCard onRetry={() => router.refresh()} />;
  } else if (needLocation) {
    body = (
      <NeedLocationCard
        reason={needLocation}
        signedIn={data.signedIn}
        onRetry={() => void locate()}
        onSaveOffice={loginOpen ? promptSave : undefined}
      />
    );
  } else if (!online && !places) {
    body = <OfflineCard />;
  } else if (engineFailed) {
    body = (
      <LoadFailedCard
        onRetry={() => {
          setEngineFailed(false);
          setEngineAttempt((n) => n + 1);
        }}
      />
    );
  } else if (query.isError) {
    body = (
      <KakaoErrorCard
        center={base.kind === "office" ? base.center : null}
        onRetry={() => void query.refetch()}
        favoriteMemos={memoOn}
      />
    );
  } else if (locating || !deck || !shortage) {
    docked = true;
    body = (
      <>
        <TodayPicksSkeleton
          label={
            locating ? copy.location.locating : homeCopy.states.loading.label
          }
          className="mt-3"
        />
        <ActionBarSkeleton />
      </>
    );
  } else if (shortage.kind === "empty" || !hero) {
    body = (
      <EmptyDeck
        shortage={
          shortage.kind === "empty"
            ? shortage
            : { kind: "empty", count: 0, widenTo: null, overBudget: 0 }
        }
        walk={walk}
        onWiden={widen}
        onRelaxBudget={relaxBudget}
        signedIn={data.signedIn}
      />
    );
  } else {
    docked = true;
    const alts = order.slice(1);
    const phase =
      shuffle === "leaving"
        ? "leaving"
        : shuffle === "entering"
          ? "entering"
          : "first";
    body = (
      <>
        <div
          key={`${session.draw.round}:${key}`}
          data-phase={phase}
          onAnimationEnd={onDeckAnimationEnd}
          className="lm-today-deck mt-3 flex flex-col pb-2"
        >
          {decide && decision.decidedId && !decidedHere
            ? (() => {
                const p = placesById.get(decision.decidedId);
                if (!p) return null;
                const target = { id: p.id, name: p.name, placeUrl: p.placeUrl };
                return (
                  <p
                    role="status"
                    className="mb-3 flex min-h-11 items-center justify-between gap-3 rounded-card border border-success px-4 type-body-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Check
                        aria-hidden
                        className="size-4 shrink-0 text-success"
                        strokeWidth={2}
                      />
                      <span className="truncate">
                        {copy.decide.elsewhere(p.name, copy.meal[meal])}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={copy.decide.cancelOf(p.name)}
                      onClick={() => void decision.cancel(target)}
                      className={cn(
                        "-mr-1 inline-flex min-h-11 shrink-0 items-center rounded-sm px-1 type-caption text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground",
                        focusRing,
                      )}
                    >
                      {copy.decide.cancel}
                    </button>
                  </p>
                );
              })()
            : null}
          <div
            data-swap={swap?.phase}
            onAnimationEnd={onHeroAnimationEnd}
            className={cn(
              "lm-today-hero transition-opacity duration-(--lm-duration-base) ease-standard motion-reduce:transition-none",
              decidedHere && decision.decidedId !== hero.id && "opacity-50",
            )}
          >
            <TodayHero
              key={hero.id}
              card={hero}
              memo={memos?.[hero.id]}
              menu={menus?.[hero.id]}
              heroRef={heroRef}
              spot={spotOf(pick, heroIndex)}
              order={copy.single.order(1, cards.length)}
              why={engine?.whyLines(hero.pick, drawnAt) ?? []}
              onDetail={openDetail}
              onDetailIntent={preloadDetail}
              decided={decide && decision.decidedId === hero.id}
              more={
                <span className="flex items-center">
                  <CardMore
                    card={hero}
                    online={online}
                    signedIn={data.signedIn}
                    onBlocked={blockCard}
                    onRestored={restoreCard}
                    onLogin={promptSave}
                    onAddToPoll={addCardToPoll}
                  />
                  {decide ? (
                    <DecidePick
                      name={hero.name}
                      on={decision.decidedId === hero.id}
                      disabled={!online || decision.busy}
                      onToggle={() =>
                        decision.decidedId === hero.id
                          ? void decision.cancel(hero)
                          : void decision.decide(hero, 1)
                      }
                      className="-my-2.5 -mr-2"
                    />
                  ) : null}
                </span>
              }
              footer={
                decide && decision.decidedId === hero.id ? (
                  <p
                    role="status"
                    className="mt-2 flex items-center gap-2 type-caption text-success"
                  >
                    <Check aria-hidden className="size-3.5" strokeWidth={2} />
                    {copy.decide.decided(copy.meal[meal])}
                  </p>
                ) : null
              }
            />
          </div>

          {alts.length > 0 ? (
            <section aria-labelledby="today-alt" className="mt-3">
              {/* 제목 줄 오른쪽에 같이 정하기 두 진입점(D-25) */}
              <div className="flex min-h-6 items-center justify-between gap-3">
                <h2
                  id="today-alt"
                  className="type-caption text-muted-foreground"
                >
                  {decide && data.signedIn && !decision.everDecided
                    ? copy.decide.hint
                    : alts.length > 1
                      ? copy.single.alternatives
                      : copy.single.alternativesOne}
                </h2>
                {pollEntries(true)}
              </div>
              <ul className={cn("mt-2", ALT_LIST)}>
                {alts.map((idx, i) => {
                  const card = cards[idx];
                  if (!card) return null;
                  return (
                    <li
                      key={card.id}
                      data-reveal
                      style={{ "--reveal": 3 + i } as CSSProperties}
                      className={cn(
                        decide && "flex items-center",
                        decidedHere &&
                          decision.decidedId !== card.id &&
                          "opacity-50 transition-opacity duration-(--lm-duration-base) motion-reduce:transition-none",
                      )}
                    >
                      {decide ? (
                        <DecidePick
                          name={card.name}
                          on={false}
                          disabled={!online || decision.busy}
                          onToggle={() => {
                            promote(i + 1);
                            void decision.decide(card, i + 2);
                          }}
                          className="ml-1.5"
                        />
                      ) : null}
                      <div
                        className={
                          decide ? "min-w-0 flex-1 [&>button]:pl-1" : undefined
                        }
                      >
                        <AltRow
                          card={card}
                          spot={spotOf(pick, idx)}
                          order={copy.single.order(i + 2, cards.length)}
                          onPromote={() => promote(i + 1)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {shortage.kind === "short" ? (
            <ShortNote
              shortage={shortage}
              onWiden={widen}
              onRelaxBudget={relaxBudget}
              className="mt-4"
            />
          ) : null}

          {alts.length > 0 ? null : pollEntries(false)}
        </div>

        <TodayActionBar
          hero={hero}
          pick={pick}
          heroIndex={heroIndex}
          busy={shuffle === "leaving" || pick.rolling}
          opening={directions.opening}
          onDirections={directions.open}
          onReroll={reroll}
        />
        <JustPickLayer
          pick={pick}
          cards={cards}
          reduced={reduced}
          onDirections={directions.open}
        />
      </>
    );
  }

  const showStale =
    !online && Boolean(places) && docked && !data.loadFailed && !needLocation;

  if (nearbyOpen && nearbyBase) {
    return (
      <div className="mx-auto flex w-full max-w-(--lm-layout-max-width) flex-1 flex-col px-(--lm-layout-gutter) pt-1 desktop:max-w-(--lm-layout-desktop-list-max-width) desktop:px-10 desktop:pt-6">
        <Suspense
          fallback={
            <TodayPicksSkeleton
              label={copy.decide.nearbyLoading}
              className="mt-14"
            />
          }
        >
          <NearbyList
            base={nearbyBase}
            placesById={placesById}
            meal={meal}
            walk={walk}
            signedIn={data.signedIn}
            online={online}
            decidedId={decision.decidedId}
            busy={decision.busy}
            onDecide={(t) => {
              const rank = cards.findIndex((c) => c.id === t.id);
              // "어디서 드셨어요?"에서 연 목록은 지난 끼니로 기록한다(FB-08)
              if (nearbyMeal && nearbyMeal !== meal) {
                void decision.decide(t, null, "ask", nearbyMeal);
                dismissWhere();
                window.history.back();
                return;
              }
              void decision.decide(t, rank === -1 ? null : rank + 1, "list");
            }}
            onCancel={(t) => void decision.cancel(t)}
            onBack={() => window.history.back()}
          />
        </Suspense>
        <p aria-live="polite" className="sr-only">
          {decision.note}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-(--lm-layout-max-width) flex-1 flex-col px-(--lm-layout-gutter) pt-3 desktop:max-w-(--lm-layout-desktop-list-max-width) desktop:px-10 desktop:pt-8",
        docked ? "pb-0" : "pb-8 desktop:pb-12",
      )}
    >
      {header}
      {/* 어제 피드백 띠(T6.8, FB-01): 머리 바로 아래, 추천과 따로 불러온다. 비로그인, 오프라인이면 없음 */}
      <FeedbackBandSlot
        signedIn={data.signedIn}
        online={online}
        now={now}
        anchor={center}
        anchorPending={locating}
        directedToday={session.directedOn === kstDateKey(now)}
        whenHidden={
          // 결정 없이 끝난 끼니(FB-08, D-48)가 먼저, 그다음 설정을 건너뛴 사용자 취향 띠(T9.17, D-39). 피드백 띠가 없는 날에만 그 자리에
          showWhere && ended ? (
            <Suspense fallback={null}>
              <WhereBand
                meal={ended}
                picks={
                  ended === meal
                    ? cards.map((c) => ({
                        id: c.id,
                        name: c.name,
                        placeUrl: c.placeUrl,
                      }))
                    : []
                }
                onPick={(t, rank) => {
                  void decision.decide(t, rank, "ask", ended);
                  dismissWhere();
                }}
                onOther={() => openNearby(ended)}
                onNone={dismissWhere}
                className="mt-3"
              />
            </Suspense>
          ) : shouldShowTastePrompt({
              tastePrompt: data.tastePrompt,
              avoidCount: data.avoid.length,
              likedCount: data.liked.length,
              now,
            }) ? (
            <TasteBandSlot className="mt-3" />
          ) : null
        }
        className="mt-3"
      />
      {/* 탭이 열린 채 끊김: 세션 메모리의 결과를 "연결 전 결과"로 표시(T8.3, APP-02). 기기에는 저장하지 않는다 */}
      {showStale ? (
        <Suspense fallback={null}>
          <StaleNote className="mt-3" />
        </Suspense>
      ) : null}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <p aria-live="polite" className="sr-only">
        {decision.note}
      </p>
      <p aria-live="polite" className="sr-only">
        {deck?.recycled ? copy.recycled : ""}
      </p>
      <Suspense fallback={null}>{body}</Suspense>
      {detail ? (
        <Suspense fallback={null}>
          <TodayDetail
            open={detail.open}
            onOpenChange={(open) => setDetail((v) => (v ? { ...v, open } : v))}
            card={detail.card}
            place={placesById.get(detail.card.id)}
            meal={meal}
            budgetKRW={budgetKRW}
            origin={origin}
            pollEntry={showEntries}
            placeMemo={placeMemo}
          />
        </Suspense>
      ) : null}
      {login ? (
        <Suspense fallback={null}>
          <LoginPromptSheet
            open={login.open}
            trigger="save"
            next={login.next}
            onOpenChange={(open) => setLogin((v) => (v ? { ...v, open } : v))}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
