// 네이버 지도 검색 링크 (PLACE-04). 주소 형식의 출처와 데이터 규칙은 directions.ts 머리말에 있다.
// 홈 큰 카드 "식당 정보"가 첫 로드에 쓰므로 길찾기 URL과 나눠 둔다(홈 JS 예산, T11.8).
import type { LatLng } from "@/lib/map/types";

export const NAVER_MAP_WEB = "https://map.naver.com";
/** 검색 링크의 지도 줌. 동네 식당이 보이는 정도 */
const SEARCH_ZOOM = 17;

/** 좌표를 7자리(약 1cm)로 자른다. 지수 표기와 긴 꼬리를 막는다 */
export function coord(n: number): string {
  if (!Number.isFinite(n)) throw new RangeError("좌표가 올바르지 않습니다");
  return String(Math.round(n * 1e7) / 1e7);
}

/**
 * "네이버 플레이스에서 보기" (PLACE-04, 영업시간, 메뉴, 사진). 카카오 id로는 네이버 장소를 찾을 수 없어
 * 이름 검색에 그 식당 좌표를 지도 중심으로 붙인다(동명 식당이 섞이지 않게, D-10 안건 7).
 */
export function naverPlaceSearchUrl(
  name: string,
  position: LatLng | null,
): string {
  const base = `${NAVER_MAP_WEB}/p/search/${encodeURIComponent(name.trim())}`;
  if (!position) return base;
  return `${base}?c=${coord(position.lng)},${coord(position.lat)},${SEARCH_ZOOM},0,0,0,dh`;
}
