// 결정 버튼과 근처 목록 시안 목업 (T11.1, D-48). 실제 카카오 데이터는 쓰지 않는다(CLAUDE.md 7장).
// 홈 카드는 실제 홈 부품(TodayHero, AltRow)이 받는 TodayCard 모양 그대로 만든다. pick은 표시에 쓰이지 않아 중립값.
import type { CategorySlug } from "@/features/place/categories";
import type { TodayCard } from "@/features/rec/card-model";
import type { RecoPick } from "@/lib/reco/types";

function neutralPick(
  id: string,
  name: string,
  category: CategorySlug,
): RecoPick {
  return {
    candidate: {
      id,
      name,
      category,
      categoryText: "",
      distanceM: 150,
      priceReport: null,
      thumbs: { up: 0, down: 0 },
      closedReports: 0,
      waiting: null,
      deal: null,
    },
    score: 0.5,
    factors: { D: 0.5, P: 0.5, B: 0.5, C: 0.5, R: 0, W: 0 },
    evidence: {
      walkMinutes: 3,
      price: { priceKRW: 13_000, source: "estimate" },
      lastUpAt: null,
      categoryLiked: false,
      craving: false,
      favorite: false,
      thumbsUpPercent: null,
      everVisited: false,
      categoryRecent: false,
      hasRecentHistory: false,
    },
    reason: "",
    reasonKinds: [],
  };
}

function card(
  id: string,
  name: string,
  category: CategorySlug,
  reason: string,
  walk: number,
  price: { value: string; krw: number },
  thumbs: number | null,
): TodayCard {
  return {
    id,
    name,
    category,
    placeUrl: `https://place.map.kakao.com/${id}`,
    position: { lat: 37.5045, lng: 127.0489 },
    reason,
    walk: { value: String(walk), unit: "분" },
    price: {
      value: price.value,
      unit: "원대",
      estimate: true,
      priceKRW: price.krw,
    },
    thumbs: { value: thumbs === null ? null : String(thumbs), unit: "%" },
    badges: [],
    score: 0.5,
    pick: neutralPick(id, name, category),
  };
}

export const DECIDE_CARDS: readonly [TodayCard, TodayCard, TodayCard] = [
  card(
    "9001",
    "참프루",
    "ilsik",
    "좋아하는 일식",
    3,
    { value: "1.3만", krw: 13_000 },
    null,
  ),
  card(
    "9002",
    "손가네",
    "hansik",
    "자주 가서 좋았던 곳",
    2,
    { value: "9천", krw: 9_000 },
    86,
  ),
  card(
    "9003",
    "싸다김밥 선정릉역점",
    "bunsik",
    "가깝고 가벼운 한 끼",
    2,
    { value: "8천", krw: 8_000 },
    null,
  ),
];

/* ---------- 근처 목록 ---------- */

export type MyMark = "up" | "down" | "favorite" | "blocked" | null;

export type NearbyRow = {
  id: string;
  name: string;
  category: CategorySlug;
  walk: number;
  /** 다녀옴 + 답 없는 결정(안 갔어요 제외) */
  visits: number;
  /** 마지막 방문이 며칠 전인지. 안 가봤으면 null */
  lastDaysAgo: number | null;
  mark: MyMark;
  /** 기록 요약용 최근 방문(최신 먼저) */
  history?: readonly {
    date: string;
    meal: "lunch" | "dinner";
    source: "rec" | "poll" | "map";
    rating: "up" | "down" | null;
  }[];
};

export const NEARBY_TOTAL = 42;
export const NEARBY_WALK = 10;

export const NEARBY_ROWS: readonly NearbyRow[] = [
  {
    id: "9002",
    name: "손가네",
    category: "hansik",
    walk: 2,
    visits: 7,
    lastDaysAgo: 1,
    mark: "favorite",
  },
  {
    id: "9003",
    name: "싸다김밥 선정릉역점",
    category: "bunsik",
    walk: 2,
    visits: 0,
    lastDaysAgo: null,
    mark: null,
  },
  {
    id: "9001",
    name: "참프루",
    category: "ilsik",
    walk: 3,
    visits: 4,
    lastDaysAgo: 3,
    mark: "up",
    history: [
      { date: "11.30", meal: "lunch", source: "rec", rating: "up" },
      { date: "11.21", meal: "lunch", source: "poll", rating: "up" },
      { date: "11.12", meal: "dinner", source: "map", rating: null },
      { date: "10.29", meal: "lunch", source: "rec", rating: "up" },
    ],
  },
  {
    id: "9004",
    name: "버거스탠드",
    category: "fastfood",
    walk: 3,
    visits: 1,
    lastDaysAgo: 40,
    mark: "blocked",
  },
  {
    id: "9005",
    name: "한우국밥",
    category: "gukbap",
    walk: 4,
    visits: 2,
    lastDaysAgo: 12,
    mark: "down",
  },
  {
    id: "9006",
    name: "포메인 선릉점",
    category: "asian",
    walk: 4,
    visits: 0,
    lastDaysAgo: null,
    mark: null,
  },
  {
    id: "9007",
    name: "쌀국수 하노이",
    category: "asian",
    walk: 5,
    visits: 1,
    lastDaysAgo: 33,
    mark: null,
  },
  {
    id: "9008",
    name: "파스타랩",
    category: "yangsik",
    walk: 5,
    visits: 0,
    lastDaysAgo: null,
    mark: null,
  },
  {
    id: "9009",
    name: "순대국 명가",
    category: "gukbap",
    walk: 6,
    visits: 3,
    lastDaysAgo: 8,
    mark: "up",
  },
  {
    id: "9010",
    name: "샐러디 테헤란로점",
    category: "salad",
    walk: 6,
    visits: 0,
    lastDaysAgo: null,
    mark: null,
  },
  {
    id: "9011",
    name: "중화반점 홍",
    category: "jungsik",
    walk: 7,
    visits: 1,
    lastDaysAgo: 20,
    mark: "up",
  },
  {
    id: "9012",
    name: "돈까스 공방",
    category: "ilsik",
    walk: 8,
    visits: 0,
    lastDaysAgo: null,
    mark: null,
  },
];

export type NearbyTab = "all" | "visited" | "fresh";
export type NearbySort = "near" | "often" | "stale";

export function filterRows(
  rows: readonly NearbyRow[],
  tab: NearbyTab,
): NearbyRow[] {
  if (tab === "visited") return rows.filter((r) => r.visits > 0);
  if (tab === "fresh") return rows.filter((r) => r.visits === 0);
  return [...rows];
}

export function sortRows(
  rows: readonly NearbyRow[],
  sort: NearbySort,
): NearbyRow[] {
  const out = [...rows];
  if (sort === "often")
    out.sort((a, b) => b.visits - a.visits || a.walk - b.walk);
  else if (sort === "stale")
    out.sort(
      (a, b) =>
        (b.lastDaysAgo ?? -1) - (a.lastDaysAgo ?? -1) || a.walk - b.walk,
    );
  else out.sort((a, b) => a.walk - b.walk);
  return out;
}

/** 목록 전체 수(목업 12줄로 42곳 갈래 수를 흉내 낸다) */
export const NEARBY_COUNTS = {
  all: 42,
  visited: 9,
  fresh: 33,
  liked: 6,
} as const;
