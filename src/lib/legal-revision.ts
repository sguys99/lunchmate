// 개인정보 처리방침 개정 일정 (T12.11, T12.1 사용자 답 2026-12-14, PRD 11.5, D-49).
// 시행일 = 공지 시작 + 7일. 12단계 PR을 main에 합치는 날 두 값을 함께 채운다("YYYY-MM-DD", KST 날짜).
// null이면 새 문구, 처리방침의 변경 예정 절, 오늘 탭 공지가 모두 꺼진다.
// 홈 번들에 들어가는 파일이라 처리방침 본문(src/copy/legal.ts)과 따로 둔다.

/** 공지 시작일(= 12단계 main 병합일) */
export const PRIVACY_NOTICE_FROM: string | null = "2026-12-15";
/** 새 처리방침 시행일(= 공지 시작 + 7일) */
export const PRIVACY_EFFECTIVE: string | null = "2026-12-22";

/** current: 지금 판만, notice: 지금 판 + 변경 예정(오늘 탭 한 줄 공지, 플래그와 무관), revised: 새 판 */
export type PrivacyPhase = "current" | "notice" | "revised";

/** todayKey는 kstDateKey(now). "YYYY-MM-DD"는 문자열 비교가 곧 날짜 비교다 */
export function privacyPhase(
  todayKey: string,
  from: string | null = PRIVACY_NOTICE_FROM,
  effective: string | null = PRIVACY_EFFECTIVE,
): PrivacyPhase {
  if (!from || !effective) return "current";
  if (todayKey >= effective) return "revised";
  return todayKey >= from ? "notice" : "current";
}
