// 화면 설정 저장소 (T4.25, SET-04, D-04). Zustand + localStorage(이 기기에만).
// 저장 형식은 zustand persist와 같다. 설정 3개에 미들웨어(약 1KB)를 홈 첫 로드에 싣지 않으려고 직접 읽고 쓴다(T11.8).
// 서버 렌더와 첫 클라이언트 렌더가 같도록 기본값으로 시작하고, UiPrefsProvider가 마운트 뒤 rehydrateUiPrefs를 부른다.
// 첫 페인트의 화면 모드와 모션 속성은 그보다 먼저 init-script.ts가 같은 키에서 읽어 <html>에 단다.
import { create } from "zustand";
import {
  DEFAULT_UI_PREFS,
  sanitizeUiPrefs,
  UI_PREFS_STORAGE_KEY,
  UI_PREFS_VERSION,
  type ThemePreference,
  type UiPrefs,
} from "./prefs";

export type UiPrefsState = UiPrefs & {
  /** 저장된 값을 읽어 왔는가(그 전에는 기본값이라 설정 화면이 컨트롤을 잠근다) */
  hydrated: boolean;
  setTheme: (theme: ThemePreference) => void;
  setReduceMotion: (value: boolean) => void;
  setHaptics: (value: boolean) => void;
};

export const useUiPrefs = create<UiPrefsState>()(() => ({
  ...DEFAULT_UI_PREFS,
  hydrated: false,
  setTheme: (theme) => save({ theme }),
  setReduceMotion: (reduceMotion) => save({ reduceMotion }),
  setHaptics: (haptics) => save({ haptics }),
}));

/** 값을 바꾸고 이 기기에 적는다. 저장소가 막히면(사생활 보호 모드) 메모리로만 동작한다 */
function save(next: Partial<UiPrefs>): void {
  useUiPrefs.setState(next);
  try {
    localStorage.setItem(
      UI_PREFS_STORAGE_KEY,
      JSON.stringify({
        state: pickUiPrefs(useUiPrefs.getState()),
        version: UI_PREFS_VERSION,
      }),
    );
  } catch {
    // 저장하지 못해도 이번 화면에는 적용된다
  }
}

/** 저장된 값을 읽는다. 다른 버전이나 손댄 값이 와도 알려진 필드만 받고, 읽지 못하면 기본값 */
export function rehydrateUiPrefs(): void {
  let state: unknown;
  try {
    const raw = localStorage.getItem(UI_PREFS_STORAGE_KEY);
    state = raw ? (JSON.parse(raw) as { state?: unknown } | null)?.state : null;
  } catch {
    state = null;
  }
  useUiPrefs.setState({ ...sanitizeUiPrefs(state), hydrated: true });
}

/** 지금 설정 값만(함수 제외) */
export function pickUiPrefs(s: UiPrefs): UiPrefs {
  return { theme: s.theme, reduceMotion: s.reduceMotion, haptics: s.haptics };
}
