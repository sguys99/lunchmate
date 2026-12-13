// 추천 엔진 문구 (T5.6, T5.10). 추천 이유 조각은 명사형이라 문체 비율에서 빠진다(copy-guide 4.1절).
// 조각은 쉼표로 잇는다(중간점 금지). 할인, 제휴는 추천 이유에 절대 쓰지 않는다(제품 원칙 6).
// 기피 판정 한계 안내는 상태 안내라 습니다체.

export const recCopy = {
  reason: {
    separator: ", ",
    /** "도보 약 4분"은 src/lib/format formatWalkMinutes가 만든다 */
    likedPlace: {
      today: (label: string) => `오늘 👍한 ${label}`,
      yesterday: (label: string) => `어제 👍한 ${label}`,
      recent: (label: string) => `최근 👍한 ${label}`,
      lastWeek: (label: string) => `지난주 👍한 ${label}`,
      older: (label: string) => `예전에 👍한 ${label}`,
    },
    craving: (label: string) => `요즘 땡기는 ${label}`,
    favorite: (label: string) => `좋아하는 ${label}`,
    likedCategory: (label: string) => `👍한 적 있는 ${label}`,
    /** 제보 가격이 있을 때. band는 "9천 원대" */
    budgetReported: (band: string) => `예산 안 1인 ${band}`,
    reputation: (percent: number) => `👍 ${percent}%`,
    novelty: (label: string) => `최근 3일 안 먹은 ${label}`,
    newPlace: "새로 찾은 곳",
    /** 오래 안 간 단골(T12.9): 즐겨찾기인데 마지막 방문이 21~30일 전이면 주 수(내림), 31일 이상이면 오랜만 */
    longAgo: {
      weeks: (weeks: number) => `${weeks}주 만이에요`,
      long: "오랜만이에요",
    },
  },
  /**
   * "왜 추천했나요?" 펼치기 (REC-07, T5.19). 점수 요소를 사람이 읽는 문장으로. 설명이라 습니다체.
   * 조사(을/를, 이/가)는 src/features/rec/why.ts가 받침을 보고 붙인다.
   */
  why: {
    title: "왜 추천했나요?",
    distance: (minutes: number) => `도보 약 ${minutes}분 거리라 가깝습니다.`,
    /** 문장은 하나, 때만 바꾼다. 예: "최근 이 집에 👍를 남겼습니다." */
    likedPlace: {
      when: {
        today: "오늘",
        yesterday: "어제",
        recent: "최근",
        lastWeek: "지난주",
        older: "예전에",
      },
      line: (when: string) => `${when} 이 집에 👍를 남겼습니다.`,
    },
    craving: (labelWithParticle: string) =>
      `요즘 땡긴다고 고른 ${labelWithParticle} 먼저 찾았습니다.`,
    /** 좋아하는 음식(ONB-06). labelWithParticle은 "국밥을" */
    favorite: (labelWithParticle: string) =>
      `좋아하는 음식으로 ${labelWithParticle} 골라 두셔서 조금 더 자주 보여 드립니다.`,
    likedCategory: (label: string) => `👍를 남긴 적 있는 ${label} 집입니다.`,
    budget: (band: string) => `제보된 1인 가격이 ${band}로 예산 안입니다.`,
    reputation: (percent: number) => `후기의 ${percent}%가 👍입니다.`,
    novelty: (labelWithParticle: string) =>
      `최근 3일 동안 ${labelWithParticle} 먹지 않았습니다.`,
    newPlace: "아직 가 본 기록이 없는 곳입니다.",
    longAgo: (days: number) =>
      `즐겨찾기한 곳인데 마지막 방문이 ${days}일 전입니다.`,
    coldStart: "후기가 3건 미만이라 만족도는 중립으로 계산했습니다.",
    noAds: "할인과 광고는 추천에 반영하지 않습니다.",
  },
  /** 기피 음식 판정 한계 (D-07 안건 4, T5.6). 못 먹는 음식 설정 화면과 상세에서 쓴다 */
  avoidLimit:
    "못 먹는 음식은 식당 이름과 업종으로만 거릅니다. 메뉴 재료까지는 보지 못하니, 못 먹는 재료가 있다면 주문 전에 꼭 확인해 주세요.",
  /**
   * 오늘(홈) 큰 카드 더 보기 메뉴 (REC-08, T5.20). 메뉴 항목은 명사형 라벨, 결과와 오류는 습니다체.
   * 메뉴는 누른 뒤에 받는 묶음이라 홈 첫 로드 문구(home.ts)와 나눠 둔다.
   */
  cardActions: {
    favoriteOn: "즐겨찾기에 담기",
    favoriteOff: "즐겨찾기에서 빼기",
    block: "다시 안 갈래요",
    addToPoll: "투표에 추가",
    /** 이번 끼니 문이 닫혀 있었다(D-40). 알리면서 그 자리 카드를 다른 곳으로 바꾼다 */
    closedToday: "문이 닫혀 있어요",
    toasts: {
      blocked: "다시 추천하지 않습니다.",
      blockedUnfavorited: "즐겨찾기에서도 뺐습니다.",
      undo: "되돌리기",
      undone: "되돌렸습니다.",
      blockLimit:
        "다시 안 갈 곳은 300곳까지 둘 수 있습니다. 나 탭에서 정리해 주세요.",
      blockFailed: "저장하지 못했습니다. 잠시 후 다시 눌러 주세요.",
      closedToday: "닫혀 있다고 알렸습니다. 다른 곳을 골랐습니다.",
      closedTodayLimit:
        "오늘 알릴 수 있는 제보를 모두 썼습니다. 다른 곳은 골라 드렸습니다.",
      undoFailed: "되돌리지 못했습니다. 잠시 후 다시 눌러 주세요.",
    },
  },
} as const;
