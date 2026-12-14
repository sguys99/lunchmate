// 오늘 탭 처리방침 변경 한 줄 공지 (T12.11, T12.1 답, PRD 11.5). 약관 파일 규칙대로 습니다체 100%, 금지 문자 없음.
// 홈 공지 조각(features/rec/privacy-notice.tsx)만 읽는다. 처리방침 본문(legal.ts)을 홈 쪽 번들에 싣지 않으려고 따로 둔다.

export const legalNoticeCopy = {
  /** date: "12월 22일" */
  privacyChange: (date: string) => `개인정보 처리방침이 ${date}부터 바뀝니다.`,
  view: "보기",
  close: "공지 닫기",
} as const;
