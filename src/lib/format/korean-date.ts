// 날짜 키 "YYYY-MM-DD"를 한국어 날짜로 (T12.11 처리방침 시행일). 홈 첫 로드에 싣지 않으려고 legal-revision.ts와 따로 둔다.
/** "2026-12-22" → "12월 22일", withYear면 "2026년 12월 22일" */
export function koreanDate(key: string, withYear = false): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${withYear ? `${y}년 ` : ""}${m}월 ${d}일`;
}
