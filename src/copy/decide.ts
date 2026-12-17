// 여기로 갈게요 결정의 늦게 보이는 문구 (REC-13, FB-08, D-48). 홈 첫 로드 밖 모듈(decide-pick, decision-run, where-band,
// decided-elsewhere)만 가져온다(홈 JS 예산). 처음 그릴 때 보이는 짧은 문구는 home.ts today.decide에 있다.
import { withRo } from "@/lib/format/josa";

export const decideCopy = {
  failed: "저장하지 못했습니다. 다시 눌러 주세요.",
  offline: "연결되면 정할 수 있습니다.",
  /** 고르기 원의 이름(decide-pick) */
  goTo: (name: string) => `${withRo(name)} 갈게요`,
  decided: (meal: string) => `오늘 ${meal}으로 정했습니다`,
  /** 추천 세 곳 밖(근처 목록, 지도 길찾기)으로 정했을 때 카드 위 한 줄 */
  elsewhere: (name: string, meal: string) =>
    `오늘 ${meal}은 ${withRo(name)} 정했습니다`,
  cancel: "취소",
  /** 상세(PLACE-04, T11.9) */
  here: "여기로 갈게요",
  decidedShort: "오늘 갈 곳",
  thisPlace: "이 식당",
  cancelOf: (name: string) => `${name} 결정 취소`,
  /** 결정 없이 끝난 끼니(FB-08) */
  where: (meal: string) => `${meal} 어디서 드셨어요?`,
  whereLabel: (meal: string) => `${meal} 기록`,
  whereOther: "다른 곳",
  whereOtherLabel: "근처 식당 목록에서 찾기",
  whereNone: "안 먹었어요",
} as const;
