// 모두의 지도 시안 문구 (T12.4, docs/specs/T12.md 3장). 컴포넌트 안에 문장을 직접 쓰지 않는다 (CLAUDE.md 4장).
// 문체 (rules.md 2.2절): 안내, 빈 상태, 오류는 습니다체, 제안과 질문은 해요체. 버튼, 라벨은 명사형.
// 시안 확인 화면 /design-lab/crowd-map/{a,b,c} 전용이다. 게이트 뒤 고른 안의 문구만 src/copy/map.ts로 옮긴다.

/** 저장, 단골, 이번 주 중 값이 있는 것만 "저장 24, 단골 9"처럼 읽는다(null은 빠짐) */
function statsText(s: {
  saves: number | null;
  regulars: number | null;
  week: number | null;
}) {
  return [
    s.saves === null ? null : `저장 ${s.saves}`,
    s.regulars === null ? null : `단골 ${s.regulars}`,
    s.week === null ? null : `이번 주 ${s.week}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export const crowdLabCopy = {
  metaTitle: "모두의 지도 시안",
  names: {
    a: "A 저장 수만큼 커지는 점",
    b: "B 알약 핀에 저장 꼬리표",
    c: "C 상위 5곳 순위 핀",
  },
  index: {
    title: "모두의 지도 시안 (T12.4)",
    body: "같은 목업 데이터로 마커 표현만 다른 3안입니다. 쿼리: ?state=loading|empty|error|offline (empty는 콜드 스타트), ?layer=mine, ?select=<id>",
  },

  layer: {
    label: "지도 보기",
    crowd: "모두의 지도",
    mine: "내 지도",
    switched: {
      crowd: "모두의 지도로 바꿨습니다. 많이 저장한 순서로 보여 드립니다.",
      mine: "내 지도로 바꿨습니다.",
    },
  },

  ranking: {
    title: "이 근처에서 많이 저장한 곳",
    sort: "저장 많은 순",
    rest: (n: number) => `그 밖에 ${n}곳`,
    rank: (n: number) => `${n}위`,
  },

  numbers: {
    saves: "저장",
    regulars: "단골",
    week: "이번 주",
    walk: "도보",
    walkUnit: "분",
  },

  /** 마커 읽기: "정담국밥, 1위, 저장 41, 단골 12, 이번 주 9, 도보 약 4분" */
  marker: (
    name: string,
    rank: number | null,
    s: { saves: number | null; regulars: number | null; week: number | null },
    walk: number,
  ) =>
    [
      name,
      rank === null ? null : `${rank}위`,
      statsText(s) || null,
      `도보 약 ${walk}분`,
    ]
      .filter(Boolean)
      .join(", "),
  statsText,

  cold: {
    title: "아직 이 근처에 모인 숫자가 없습니다.",
    body: "3명 이상이 저장하거나 다녀간 식당부터 여기에 보입니다. 마음에 드는 곳을 저장하면 이 지도도 채워집니다.",
    action: "내 지도로 돌아가기",
  },
  error: {
    title: "모두의 지도 숫자를 불러오지 못했습니다.",
    body: "내 지도와 식당 정보는 그대로 볼 수 있습니다.",
    back: "내 지도로 돌아가기",
  },
} as const;
