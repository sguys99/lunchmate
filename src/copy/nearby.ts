// 근처 식당 목록 문구 (REC-14, D-48 목록 A 숫자 열). 컴포넌트 안에 문장을 직접 쓰지 않는다.
// 문체: 상태 안내는 습니다체, 제안은 해요체 (rules.md 2.2절).
import { withRo } from "@/lib/format/josa";

export const nearbyCopy = {
  back: "오늘",
  backLabel: "오늘 추천으로 돌아가기",
  title: "근처 식당",
  count: (walk: number, n: number) => `걸어서 ${walk}분 안 ${n}곳`,
  tabsLabel: "목록 갈래",
  tabs: { all: "전체", visited: "가본 곳", fresh: "안 가본 곳" },
  sortLabel: "정렬",
  sort: { near: "가까운 순", often: "자주 간 순", stale: "오래 안 간 순" },
  mealOnly: {
    lunch: "점심에 갈 수 있는 곳만 보입니다",
    dinner: "저녁에 갈 수 있는 곳만 보입니다",
  },
  walkUnit: "분",
  visitsUnit: "번",
  never: "안 가봄",
  decided: (meal: string) => `오늘 ${meal}`,
  marks: {
    up: "좋았어요",
    down: "별로였어요",
    favorite: "즐겨찾기",
    blocked: "다시 안 갈 곳",
  },
  ago: (days: number) =>
    days <= 0
      ? "오늘"
      : days === 1
        ? "어제"
        : days < 30
          ? `${days}일 전`
          : days < 60
            ? "한 달 전"
            : `${Math.floor(days / 30)}달 전`,
  record: {
    visits: "다녀온 횟수",
    last: "마지막",
    mine: "내 평가",
    none: "남기지 않음",
    history: "내 기록",
    fresh: "아직 다녀온 적이 없습니다.",
    notVisited: "안 갔어요",
    meal: { lunch: "점심", dinner: "저녁" },
    source: {
      rec: "추천에서",
      poll: "투표로",
      map: "지도에서",
      detail: "상세에서",
    },
    walk: (m: number) => `도보 ${m}분`,
    close: "닫기",
    go: "여기로 갈게요",
    goTo: (name: string) => `${withRo(name)} 갈게요`,
    decided: "오늘 갈 곳으로 정했습니다",
    cancel: "결정 취소",
    info: "식당 정보",
    infoOf: (name: string) => `${name} 식당 정보, 네이버 지도`,
  },
  states: {
    loading: "근처 식당과 내 기록을 불러오는 중입니다",
    emptyVisited: "아직 다녀온 곳이 없습니다",
    emptyVisitedBody:
      "원을 눌러 갈 곳을 정하거나 길찾기를 하면 이곳에 쌓입니다.",
    emptyFresh: "근처를 모두 가 봤습니다",
    emptyFreshBody: "걷는 거리를 넓히면 새 곳이 보입니다.",
    showFresh: "안 가본 곳 보기",
    showAll: "전체 보기",
    recordError: "내 기록을 불러오지 못했습니다. 식당 목록만 보입니다.",
    signedOut: "로그인하면 다녀온 횟수와 내 평가가 함께 보입니다.",
  },
} as const;
