// 오늘(홈)의 늦게 받는 상태 화면 문구 (T5.21, T5.24, PRD 12장). 홈 첫 로드에 싣지 않으려고 home.ts에서 나눴다(T11.8).
// title은 지금 상태를 말하는 짧은 습니다체 문장(마침표 없음), body는 다음에 일어날 일이나 할 일만 말한다
// (title을 되풀이하지 않는다). 제안은 해요체.
import { commonCopy } from "./common";

export const homeStatesCopy = {
  empty: {
    title: (walkMinutes: number) =>
      `도보 ${walkMinutes}분 안에 조건에 맞는 식당이 없습니다`,
    body: (expandTo: number) => `${expandTo}분까지 넓혀볼까요?`,
    action: (expandTo: number) => `${expandTo}분까지 넓히기`,
  },
  error: {
    title: "식당 정보를 불러오지 못했습니다",
    // 재시도 1회가 끝난 뒤 보이는 화면이라 자동 재시도를 약속하지 않는다 (PRD 12장, copy-guide 4.3절)
    body: "잠시 후 다시 시도해 주세요.",
    action: commonCopy.actions.retry,
  },
  offline: {
    title: "인터넷에 연결되어 있지 않습니다",
    body: "연결되면 추천을 자동으로 다시 불러옵니다.",
    action: commonCopy.actions.retry,
  },

  /** 위치를 하나도 쓸 수 없을 때 (PRD 12장 사무실 미설정 + 권한 거부) */
  needLocation: {
    title: "위치를 알 수 없어 추천하지 못했습니다",
    denied:
      "위치 권한을 허용하면 현위치로 추천합니다. 회사 위치를 저장해 둘까요?",
    unavailable:
      "현위치를 확인하지 못했습니다. 다시 찾거나 회사 위치를 저장해 주세요.",
    /** 로그인이 닫힌 환경(flags.auth 꺼짐): 회사 위치를 저장할 수 없어 저장 제안을 뺀다 */
    deniedBrowse:
      "위치 권한을 허용하면 현위치로 추천합니다. 브라우저 설정에서 위치를 허용해 주세요.",
    unavailableBrowse:
      "현위치를 확인하지 못했습니다. 잠시 후 다시 찾아 주세요.",
    retry: "현위치 다시 찾기",
  },

  /** 후보 부족 (REC-09, PRD 12장) */
  shortage: {
    few: (count: number) => `조건에 맞는 곳이 ${count}곳뿐입니다.`,
    overBudget: (count: number) => `예산 조건을 풀면 ${count}곳이 더 있습니다.`,
    relaxBudget: "예산 조건 풀기",
    widen: (to: number) => `도보 ${to}분까지 넓혀볼까요?`,
    widenAction: (to: number) => `${to}분까지 넓히기`,
    /** 가장 넓은 도보 거리에서도 0곳일 때 */
    maxedBody: "못 먹는 음식이나 예산 조건을 바꿔볼까요?",
    editSettings: "조건 바꾸기",
  },

  /** 카카오 오류, 한도 초과의 네이버 지도 링크 (T5.24, PRD 12장) */
  naver: {
    link: "네이버 지도에서 주변 식당 보기",
    query: "음식점",
  },
} as const;
