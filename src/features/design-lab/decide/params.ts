// 결정 버튼, 근처 목록 시안 쿼리 (T11.1, D-48). 서버 라우트가 읽으므로 "use client" 파일 밖에 둔다.
//   /design-lab/decide/<a|b|c>?view=home|decided|same|where&state=ready|loading|empty|error|offline
//     home 결정 전 / decided 결정 뒤 / same 같은 날 식후 질문(FB-01, 14시 뒤) / where 결정 없이 지난 끼니(FB-08)
//   /design-lab/nearby/<a|b|c>?view=list|record&state=...  (record: 참프루 기록 시트를 연 채)
import { parseDesignState, type DesignState } from "@/features/design-lab/mock";

export type DecideView = "home" | "decided" | "same" | "where";
const VIEWS: readonly DecideView[] = ["home", "decided", "same", "where"];

type Raw = Readonly<Record<string, string | readonly string[] | undefined>>;

function first(raw: Raw, key: string): string {
  const v = raw[key];
  return ((typeof v === "string" ? v : v?.[0]) ?? "").trim().toLowerCase();
}

export function parseDecideParams(raw: Raw): {
  view: DecideView;
  state: DesignState;
} {
  const v = first(raw, "view");
  return {
    view: (VIEWS as readonly string[]).includes(v) ? (v as DecideView) : "home",
    state: parseDesignState(raw),
  };
}

export function parseNearbyParams(raw: Raw): {
  record: boolean;
  state: DesignState;
} {
  return {
    record: first(raw, "view") === "record",
    state: parseDesignState(raw),
  };
}
