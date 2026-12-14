// REC-15 "많이 저장한 곳" 배지 문구 (T12.6, D-49). badges.ts와 따로 둔다:
// badgeCopy는 홈 첫 로드에 실리고(Turbopack은 한 모듈의 안 쓰는 내보내기도 남긴다), 이 배지는 배지 줄(place-badges, 지연 청크)만 그린다.
// T12.6 완료 기준 "홈 번들 증가 0"을 지키려고 나눴다. 툴팁 설명은 badge-descriptions.ts.
export const mostSavedBadgeCopy = {
  label: "많이 저장한 곳",
  ariaLabel: "근처에서 많이 저장한 곳",
} as const;
