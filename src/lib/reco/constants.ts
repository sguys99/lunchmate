// 추천 점수 가중치와 상수 (T5.7, PRD 7장). 값을 바꾸면 version.ts ALGO_VERSION을 올린다.
//
// S = w_d·D + w_p·P + w_b·B + w_c·C − w_r·R − w_w·W
//   D 거리, P 선호(👍👎, 요즘 땡겨요), B 예산 적합도, C 평판, R 반복 패널티, W 웨이팅 패널티(PLACE-08)
// 끼니 적합도: 끼니 성격(meal-kind.ts)으로 하드 필터(filter.ts). 요즘 땡겨요면 적용하지 않는다.
// 양의 가중치 합이 1이라 S는 대략 −0.8~1 사이다. 할인 정보는 어떤 항에도 들어가지 않는다(AC-DEAL-2).
import type { MealKind } from "./meal-kind";
import type { Meal } from "@/lib/time";

export const WEIGHTS = {
  d: 0.3,
  p: 0.3,
  b: 0.15,
  c: 0.25,
  r: 0.5,
  w: 0.3,
} as const;

/** 콜드 스타트 중립값. 피드백 0건이면 P, 후기 3건 미만이면 C */
export const NEUTRAL = 0.5;

/* 선호 P ------------------------------------------------------------ */

/**
 * 피드백 반감기(일). 최근 피드백일수록 크게 반영(basic-plan 7장 지수 감쇠). 기준 시각은 방문일(KST 정오).
 * 14일: 2주 전 👎은 절반, 한 달 전은 약 1/4, 석 달 전은 1/80 남짓이라 입맛 변화와 식당 변화를 따라간다.
 * 점심 앱은 같은 동네 식당을 주 단위로 돌므로 21일보다 빨리 잊는 쪽을 골랐다(후기 늦은 답 14일 창과도 맞다).
 */
export const FEEDBACK_HALF_LIFE_DAYS = 14;
/** 선호 계산에 읽는 방문 기록 기간(일). 반감기 6번이면 무게가 2% 아래라 더 읽을 이유가 없다 */
export const FEEDBACK_LOOKBACK_DAYS = 90;
/** 오래 안 간 단골(T12.9): 즐겨찾기인데 마지막 방문이 이 날 수 이상 전이면 이유 줄에 "3주 만이에요". 점수와 무관 */
export const LONG_AGO_DAYS = 21;
/** 투표 승리 1건의 신호 크기(👍 1건 = 1). 내가 고른 곳이 아닐 수 있어 약한 긍정(T6.11) */
export const POLL_WIN_SIGNAL = 0.3;
/** 다시 뽑기를 이 횟수 연속으로 누르는 동안 화면에 계속 있던 카테고리는 이번 세션 약한 부정(T6.11) */
export const RESHUFFLE_STREAK = 3;
/** 위 카테고리의 P에서 뺀다. 카테고리 👎 최대 폭(0.15)보다 작게: 넘긴 이유가 그 음식이 싫어서라는 확신이 낮다 */
export const RESHUFFLE_CATEGORY_PENALTY = 0.1;
/** 이 식당에 남긴 👍👎이 P를 움직이는 최대 폭 */
export const PLACE_PREF_SCALE = 0.35;
/** 같은 카테고리 다른 식당의 👍👎이 P를 움직이는 최대 폭 */
export const CATEGORY_PREF_SCALE = 0.15;
/** 요즘 이게 땡겨요(SET-05) 카테고리면 P에 더한다(7일 동안) */
export const CRAVING_BOOST = 0.25;
/**
 * 좋아하는 음식(ONB-06, D-39) 카테고리면 P에 더한다. 만료 없음. 카테고리 👍 최대 폭(0.15)과 같은 크기로,
 * 처음 며칠 피드백이 없을 때 취향을 대신한다. 그 카테고리에 👍👎을 남길 때마다 줄여(÷ (1 + 남긴 수)) 실제 기록을 따른다.
 * 요즘 땡겨요와 겹치면 큰 쪽(땡겨요)만 쓴다.
 */
export const LIKED_CATEGORY_BOOST = 0.15;

/* 끼니 적합도 (T9.16, T9.19 D-44: 점심 치킨, 카페 추천 지적 11/13, D-46: 점심 고깃집 11/26) */

/**
 * 이 끼니에 하드 필터로 빼는 끼니 성격(meal-kind.ts). 점심 술집, 치킨은 대부분 저녁 영업이고,
 * 고기 위주(구이집)도 대부분 저녁 영업이며, 카페, 베이커리, 간식은 한 끼로 약하다(T9.16의 카페 P 감점 0.2는 점수 차이 0.06이라 효과가 없었다).
 * 요즘 땡겨요(SET-05)로 그 카테고리를 고른 동안은 빼지 않는다. 회식 모드(PARTY)는 rank.ts의 자기 규칙을 쓴다.
 */
export const MEAL_EXCLUDED_KINDS = {
  lunch: ["drink", "snack", "grill"],
  dinner: ["snack"],
} as const satisfies Record<Meal, readonly MealKind[]>;

/* 오늘 쉬어요 (T9.18, D-40) ----------------------------------------- */

/** 이번 끼니 "오늘만 쉬어요" 제보가 서로 다른 이 수 이상이면 그 끼니 추천에서 뺀다. 1명은 W 감점만 */
export const CLOSED_TODAY_EXCLUDE = 2;

/* 예산 B ------------------------------------------------------------ */

/** 예산을 넘은 비율 × 이 값만큼 B가 깎인다. 2면 50% 넘을 때 0 */
export const BUDGET_OVER_SLOPE = 2;
/** 추정 가격이면 B를 중립 쪽으로 이 비율만 반영(확신이 낮음) */
export const ESTIMATE_BUDGET_CONFIDENCE = 0.5;

/* 평판 C ------------------------------------------------------------ */

/** 후기가 이 수 미만이면 C 중립 */
export const MIN_REVIEWS_FOR_REPUTATION = 3;
/** 👍 비율을 중립 쪽으로 당기는 가상 후기 수(후기 수 보정) */
export const REPUTATION_PRIOR_COUNT = 3;

/*
 * 사회 신호 사전값 (T12.10, CROWD-07, D-49). 후기 3건 미만이라 C가 중립일 때만, flags.crowdMap 켜짐일 때만:
 *   C0 = NEUTRAL + CROWD_PRIOR_MAX · f,  f = min(1, ln(1 + saves + CROWD_REGULAR_WEIGHT·regulars) / ln(1 + CROWD_SATURATION))
 * saves, regulars는 3명 미만이면 null(k-익명)이라 0으로 본다. 첫 값(3)에서 f≈0.40, 합 30에서 1로 포화.
 * 단골은 실제로 여러 날 다녀온 사람이라 한 탭 저장보다 강한 신호로 2배. week_visitors, 할인은 넣지 않는다.
 * 켜고 2주 뒤 algo_version별 수락률로 다시 정한다(T12.13). 0.15를 넘기지 않는다.
 */
export const CROWD_PRIOR_MAX = 0.1;
export const CROWD_REGULAR_WEIGHT = 2;
export const CROWD_SATURATION = 30;

/* 반복 R ------------------------------------------------------------ */

/** 반복 창: 오늘을 포함한 최근 3일(KST 달력 날짜, 오늘과 1, 2일 전) */
export const REPEAT_WINDOW_DAYS = 3;
/** 창 안에 이 식당을 갔으면 강한 감점 */
export const PLACE_REPEAT_PENALTY = 1;
/** 창 안에 같은 카테고리를 먹은 횟수마다 약한 감점 */
export const CATEGORY_REPEAT_STEP = 0.25;
export const CATEGORY_REPEAT_MAX = 0.5;

/* 샘플링 ------------------------------------------------------------ */

/** 추첨 대상: 남은 후보 중 점수 상위 몇 곳 */
export const SAMPLE_TOP_N = 10;
/** 카드 수 */
export const PICK_COUNT = 3;
/** 같은 카테고리 최대 장수(AC-REC-3) */
export const MAX_PER_CATEGORY = 2;
/** 추첨 무게 = max(S, 0) + 이 값. 점수가 0 이하인 곳도 상위 10곳 안이면 아주 작은 확률은 남긴다 */
export const SAMPLE_WEIGHT_FLOOR = 0.05;
