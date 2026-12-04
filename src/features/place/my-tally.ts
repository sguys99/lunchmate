// 근처 식당별 내 기록 집계 (REC-14, AC-REC-7, D-48). 순수 함수, React와 네트워크 의존 없음.
// 입력은 본인 행만(visits + 내 후기 평가, 즐겨찾기, 다시 안 갈 곳). 카카오 값은 place_id뿐이다.
//
// 규칙 (D-48)
// - 방문 횟수 = 다녀옴(visited) + 답 없는 결정(candidate). 안 갔어요(not_visited)는 세지 않는다.
// - 마지막 방문 = 센 방문 중 가장 늦은 KST 방문일. daysAgo는 오늘(KST 날짜 키)과의 날 수.
// - 내 표시 우선순위: 다시 안 갈 곳 > 즐겨찾기 > 가장 최근 평가(👍/👎). 없으면 null(화면은 비워 둔다).
// - 기록 요약(history)은 센 방문과 안 갔어요를 모두 최신순 5개까지(상세 시트의 "내 기록").

export type TallyVisit = {
  placeId: string;
  /** KST 방문일 YYYY-MM-DD */
  visitedOn: string;
  meal: "lunch" | "dinner";
  source: "rec" | "poll" | "map" | "detail";
  status: "candidate" | "visited" | "not_visited";
  rating: "up" | "down" | null;
};

export type MyMark = "up" | "down" | "favorite" | "blocked" | null;

export type PlaceTally = {
  visits: number;
  lastVisitedOn: string | null;
  daysAgo: number | null;
  mark: MyMark;
  history: readonly TallyVisit[];
};

const HISTORY_MAX = 5;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 두 KST 날짜 키 사이 날 수(b - a). 형식이 틀리면 null */
export function dayDiff(a: string, b: string): number | null {
  const ma = DATE_RE.exec(a);
  const mb = DATE_RE.exec(b);
  if (!ma || !mb) return null;
  const ta = Date.UTC(+ma[1]!, +ma[2]! - 1, +ma[3]!);
  const tb = Date.UTC(+mb[1]!, +mb[2]! - 1, +mb[3]!);
  return Math.round((tb - ta) / 86_400_000);
}

const counted = (v: TallyVisit) => v.status !== "not_visited";

export function tallyOne(
  placeId: string,
  visits: readonly TallyVisit[],
  favorites: ReadonlySet<string>,
  blocked: ReadonlySet<string>,
  today: string,
): PlaceTally {
  const mine = visits
    .filter((v) => v.placeId === placeId)
    .sort((x, y) =>
      x.visitedOn < y.visitedOn ? 1 : x.visitedOn > y.visitedOn ? -1 : 0,
    );
  const real = mine.filter(counted);
  const last = real[0]?.visitedOn ?? null;
  const rating = mine.find((v) => v.rating !== null)?.rating ?? null;
  const mark: MyMark = blocked.has(placeId)
    ? "blocked"
    : favorites.has(placeId)
      ? "favorite"
      : rating;
  return {
    visits: real.length,
    lastVisitedOn: last,
    daysAgo: last === null ? null : dayDiff(last, today),
    mark,
    history: mine.slice(0, HISTORY_MAX),
  };
}

/** 목록 전체. placeIds 순서대로 Map */
export function tallyPlaces(
  placeIds: readonly string[],
  visits: readonly TallyVisit[],
  favorites: ReadonlySet<string>,
  blocked: ReadonlySet<string>,
  today: string,
): Map<string, PlaceTally> {
  const out = new Map<string, PlaceTally>();
  for (const id of placeIds)
    out.set(id, tallyOne(id, visits, favorites, blocked, today));
  return out;
}
