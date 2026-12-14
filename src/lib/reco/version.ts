// 추천 알고리즘 버전 (T5.4, PRD 7장 "가중치 버전").
// 추천 이벤트(PRD 10.2절)의 algo_version 속성과 RecoResult.algoVersion에 그대로 실린다.
// constants.ts의 가중치, 하드 필터 판정 규칙, 샘플링 규칙을 바꾸면 반드시 올린다(베타 중 비교용).
// 2026-11-01.1 (T6.11): 투표 승리 약한 긍정, 다시 뽑기 3연속 카테고리 약한 부정, 카테고리 모르는 방문 기록 처리.
// 2026-11-03.1 (T9.16): 끼니 적합도. 점심 술집 하드 필터, 카페류 P 감점(요즘 땡겨요면 예외).
// 2026-11-03.2 (T9.17): 좋아하는 음식 P 가산(0.15 ÷ (1 + 그 카테고리 👍👎 수)), 이유 "좋아하는 ○○", 좋아하는 카페는 끼니 감점 없음.
// 2026-11-04.1 (T9.18): 이번 끼니 "오늘 쉬어요" 제보 1명 W 감점, 2명 하드 필터.
// 2026-11-13.1 (T9.19, D-44): 끼니 성격 하드 필터. 점심 술집, 치킨, 술집 이름, 간식 제외, 저녁 간식 제외, 카페 P 감점 삭제.
// 2026-11-26.1 (D-46): 점심 고기 위주(육류,고기, 삼겹살, 갈비, 곱창, 양꼬치) 하드 필터. 닭요리, 탕, 이름에 식사 메뉴가 있으면 제외 안 함.
// 2026-12-14.1 (T12.10, D-49): 후기 3건 미만 C에 사회 신호 사전값(저장, 단골). flags.crowdMap 켜짐일 때만 이 버전을 보고하고,
//   꺼짐이면 점수가 그대로라 이전 버전(ALGO_VERSION)을 보고해 algo_version별 비교가 이어지게 한다.
export const ALGO_VERSION = "2026-11-26.1";
export const ALGO_VERSION_CROWD = "2026-12-14.1";

/** 이번 추천에 실을 algo_version. crowdPrior는 RecoSettings.crowdPrior(flags.crowdMap) */
export const algoVersion = (crowdPrior: boolean | undefined) =>
  crowdPrior ? ALGO_VERSION_CROWD : ALGO_VERSION;
