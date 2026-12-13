// 기능 플래그 레지스트리 (T0.25). 플래그 판정의 단일 진입점은 isEnabled(key) 입니다.
// 미완성 기능은 플래그로 숨긴 채 푸시한다 (CLAUDE.md 11장).
//
// 규칙
// - 플래그는 아래 FLAGS 에만 추가한다. 키 이름은 camelCase, 기본값은 false.
// - source.type "env": 검증된 클라이언트 env(NEXT_PUBLIC_*)를 읽는다. 빌드 시 값이 인라인된다.
// - source.type "const": 코드 상수. 해제할 때 소유 작업(owner)에서 값을 바꾸거나 플래그를 지운다.
// - productionOff: Vercel Production(VERCEL_ENV=production)에서는 env 값과 무관하게 항상 꺼진다.
//   VERCEL_ENV 는 서버 전용이므로 이 판정은 서버에서만 유효하다. 브라우저에서는 productionOff 플래그를 항상 끈다
//   (클라이언트 번들이 값을 알 수 없으므로 안전한 쪽으로 닫는다). 필요한 UI는 서버에서 판정해 props 로 내려준다.
// - 나중에 PostHog 원격 플래그를 붙이려면 evaluateFlag 의 입력(FlagContext)에 원격 값을 추가하면 된다.
import { clientEnv, type ClientEnv } from "./env/client";

type EnvFlagKey = {
  [K in keyof ClientEnv]-?: ClientEnv[K] extends boolean ? K : never;
}[keyof ClientEnv];

export type FlagSource =
  { type: "env"; key: EnvFlagKey } | { type: "const"; value: boolean };

export type FlagDefinition = {
  description: string;
  /** 소스 값이 없을 때의 기본값 */
  default: boolean;
  source: FlagSource;
  /** 이 플래그를 만들고 해제할 작업 ID (docs/tasks.md) */
  owner: string;
  /** true 면 Vercel Production 에서 항상 꺼진다 */
  productionOff?: boolean;
};

export const FLAGS = {
  designLab: {
    description: "/design-lab 시안 페이지 노출. 프로덕션에서는 항상 꺼짐.",
    default: false,
    source: { type: "env", key: "NEXT_PUBLIC_DESIGN_LAB" },
    owner: "T0.25",
    productionOff: true,
  },
  appShell: {
    description:
      "앱 화면(오늘, 지도, 투표, 나) 묶음. 2026-10-31 프로덕션에서도 켬(사용자 결정, 5단계 마무리): 오늘과 지도는 비로그인 둘러보기(AUTH-07, T4.8)로 열린다. 나와 로그인 경로는 auth 플래그가 따로 막는다.",
    default: false,
    source: { type: "const", value: true },
    owner: "T2.6 (해제: 2026-10-31 5단계 마무리, productionOff 제거)",
  },
  auth: {
    description:
      '로그인 묶음: /login(인앱 안내 포함), /auth/sign-in, /auth/callback, /auth/sign-out, /auth/delete-account, 약관 동의 /welcome/terms, 온보딩 /welcome/onboarding(T4.16), 약관 3종 /terms, /privacy, /location(T10.3 최종본), 계정 /me/account, proxy의 경로 보호와 약관 확인. 2026-11-02 T9.2에서 프로덕션에도 공개(D-22, 주소는 lunchmate-kr.vercel.app 유지). 끄면 나 탭과 로그인 유도가 "곧 열립니다" 안내로 돌아간다.',
    default: false,
    source: { type: "const", value: true },
    owner:
      "T4.6 (해제: 2026-11-02 T9.2, pollEntry, adminConsole, betaFeedback과 함께 productionOff 제거)",
  },
  pollEntry: {
    description:
      "홈과 상세의 투표 관련 진입점과 투표 화면 (친구랑 정하기, 회식 모드, 투표에 추가, 투표 탭, 투표방). 2026-11-01 T7.35에서 개발과 Preview는 켬, 2026-11-02 T9.2에서 auth와 함께 프로덕션에도 공개(D-22). 서버에서 판정해 props로 내려준다.",
    default: false,
    source: { type: "const", value: true },
    owner: "T5.20, T5.23 (해제 T7.35, 프로덕션 2026-11-02 T9.2)",
  },
  adminConsole: {
    description:
      "관리자 화면 /admin (MOD-06, T8.5). 마이그레이션 20261101180000(admin_* 함수) 적용 전에는 목록이 오류 상태로 보인다. 2026-11-02 T9.2에서 로그인 묶음과 함께 프로덕션에 공개(D-22). 관리자 role 확인은 레이아웃과 DB 함수가 따로 하므로 관리자가 아니면 들어올 수 없다.",
    default: false,
    source: { type: "const", value: true },
    owner: "T8.5 (해제: 2026-11-02 T9.2)",
  },
  betaFeedback: {
    description:
      "나 탭 머리 아래의 베타 의견 보내기 줄과 시트(T9.4, D-23). 마이그레이션 20261102120000(beta_feedback) 적용 전에는 보내기가 실패 안내로 끝난다. 로그인 사용자에게만 보인다. 2026-11-02 T9.2에서 auth와 함께 프로덕션에 공개(D-22). 베타가 끝나면(T9.13) 값을 false로. 서버에서 판정해 props로 내려준다.",
    default: false,
    source: { type: "const", value: true },
    owner: "T9.4 (해제: 2026-11-02 T9.2, 끄기: T9.13 베타 종료)",
  },
  userPlaceMemo: {
    description:
      '나만 보는 식당 메모(T10.15, D-32, D-33 시안 B): 상세 이름표와 작은 시트, 홈 카드 메모 배지(배지 2개 미만일 때), 나 탭 즐겨찾기 이름표, 카카오 장애 때 이름 대체와 홈 "즐겨찾기에서 고르기". 테이블 place_memos(20261103100000). 끄면 화면에서 메모를 모두 숨기고 setPlaceMemoAction이 disabled를 돌려준다(데이터는 지우지 않음, 지우려면 사용자 승인 뒤 새 마이그레이션). 서버에서 판정해 props로 내려준다.',
    default: false,
    source: { type: "const", value: true },
    owner: "T10.15 (해제: 2026-11-03 구현 완료)",
  },
  menuReports: {
    description:
      "메뉴와 메뉴별 가격 제보(T10.16, PRD MENU, D-35 조합 A + C): 홈 큰 카드 가격 칸의 대표 메뉴(제보 2건 이상), 상세 메뉴판과 그 자리 한 줄 더하기, 식후 피드백 시트의 먹은 메뉴 칩. 테이블 menu_reports, 집계 place_menus(20261103200000). 끄면 화면에서 메뉴를 모두 숨기고 쓰기 액션이 disabled를 돌려준다(데이터는 지우지 않음). 2026-11-03 T10.16h에서 베타(11/16) 전에 모든 환경에서 켬(사용자 결정). 코드 상수라 브라우저에서도 같은 값이다.",
    default: false,
    source: { type: "const", value: true },
    owner: "T10.16 (해제: 2026-11-03 T10.16h)",
  },
  decideButton: {
    description:
      '여기로 갈게요 결정(REC-13, D-48 B 고르기 표시), 근처 식당 목록(REC-14, D-48 목록 A), 같은 날 식후 질문과 "어디서 드셨어요?" 띠(FB-01, FB-08). 끄면 홈은 지금 그대로(길찾기만 방문 후보를 만든다). 11단계를 다 만들고 확인한 뒤 Vercel에 NEXT_PUBLIC_DECIDE=true를 넣어 켠다.',
    default: false,
    source: { type: "env", key: "NEXT_PUBLIC_DECIDE" },
    owner: "T11.3 (해제: T11.7)",
  },
  crowdMap: {
    description:
      '모두의 지도(12단계, docs/specs/T12.md): 12단계 화면 전부. 지금은 홈 카드 이유 줄의 오래 안 간 단골 "3주 만이에요"(T12.9, load-today가 즐겨찾기 place_id를 읽는다). 끄면 홈은 지금 그대로. 12단계를 다 만들고 확인한 뒤 Vercel에 NEXT_PUBLIC_CROWD=true를 넣어 켠다(T12.13).',
    default: false,
    source: { type: "env", key: "NEXT_PUBLIC_CROWD" },
    owner: "T12.9 (해제: T12.13)",
  },
} as const satisfies Record<string, FlagDefinition>;

export type FlagKey = keyof typeof FLAGS;

/** 판정에 쓰는 실행 환경 값. 테스트에서 주입할 수 있도록 분리했다. */
export type FlagContext = {
  /** 소스 값(env 플래그의 boolean). 없으면 default */
  envValues: Partial<Record<EnvFlagKey, boolean>>;
  /** process.env.VERCEL_ENV. 브라우저에서는 undefined */
  vercelEnv: string | undefined;
  /** 브라우저에서 실행 중인지 */
  inBrowser: boolean;
};

/** 순수 함수: 정의와 환경으로 플래그 값을 계산한다. */
export function evaluateFlag(def: FlagDefinition, ctx: FlagContext): boolean {
  if (def.productionOff && (ctx.inBrowser || ctx.vercelEnv === "production")) {
    return false;
  }
  const value =
    def.source.type === "const"
      ? def.source.value
      : ctx.envValues[def.source.key];
  return value ?? def.default;
}

/** 플래그 단일 진입점. 서버 컴포넌트, 라우트 핸들러에서 호출한다. */
export function isEnabled(key: FlagKey): boolean {
  const def: FlagDefinition = FLAGS[key];
  const inBrowser = typeof window !== "undefined";
  const envValues: FlagContext["envValues"] =
    def.source.type === "env"
      ? { [def.source.key]: clientEnv()[def.source.key] }
      : {};
  return evaluateFlag(def, {
    envValues,
    vercelEnv: process.env.VERCEL_ENV,
    inBrowser,
  });
}
