// 모두의 지도 집계 제외와 처리방침 변경 공지 E2E (T12.11, SET-07, PRD 11.5).
//
// 실행: 플래그를 켠 개발 서버에서
//   NEXT_PUBLIC_CROWD=true next dev --port 3111
//   RUN_DB_E2E=1 NEXT_PUBLIC_CROWD=true PLAYWRIGHT_BASE_URL=http://localhost:3111 playwright test --project=mobile e2e/crowd-opt-out.spec.ts
//   CROWD_OPT_OUT_SHOTS=1을 더하면 docs/design/shots/t12-11-impl/에 390 라이트, 다크 캡처를 남긴다.
// - 집계 제외: test_rls_ 사용자 세션으로 설정 화면에서 켜고 끈 뒤 본인 세션 REST(RLS)로 저장 값을 확인한다. 끝나면 사용자를 지운다.
// - 공지: 개정 일정(src/lib/legal-revision.ts)이 공지 기간일 때만 돈다(날짜가 비어 있으면 건너뜀).
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { rest } from "../src/lib/supabase/rls/harness";
import { privacyPhase } from "../src/lib/legal-revision";
import { kstDateKey } from "../src/lib/time/kst";
import { mockRecommendSdks } from "./helpers/kakao-places-fake";
import { loadDbE2eEnv, readOwn, signInContext } from "./helpers/session";

const env = loadDbE2eEnv();
const SHOTS = "docs/design/shots/t12-11-impl";
const LABEL = "내 저장과 방문을 모두의 지도 숫자에서 빼기";

async function shots(page: Page, name: string) {
  if (!process.env.CROWD_OPT_OUT_SHOTS) return;
  const style = readFileSync("e2e/visual/screenshot.css", "utf8");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({
      path: `${SHOTS}/${name}__${scheme}__390.png`,
      animations: "disabled",
      style,
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.describe("집계 제외와 처리방침 공지 (T12.11)", () => {
  test.use({
    geolocation: { latitude: 37.5701234, longitude: 126.9812345 },
    permissions: ["geolocation"],
  });
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "mobile", "390만");
  });

  test("설정에서 켜고 끄면 본인 행에 저장된다 (SET-07)", async ({
    page,
    context,
    baseURL,
  }) => {
    test.skip(
      !env,
      "RUN_DB_E2E=1과 Supabase 값(.env.local)이 있어야 실행합니다",
    );
    test.skip(
      process.env.NEXT_PUBLIC_CROWD !== "true" &&
        privacyPhase(kstDateKey(new Date())) === "current",
      "플래그 crowdMap이 켜졌거나 처리방침 공지가 시작된 서버에서만",
    );
    const signed = await signInContext(context, env!, baseURL!, "crowd");
    const token = signed.session.access_token;
    const user = signed.user.id;
    try {
      const agreed = await rest(env!, `profiles?user_id=eq.${user}`, {
        method: "PATCH",
        token,
        body: {
          terms_agreed_at: new Date().toISOString(),
          birth_confirmed_at: new Date().toISOString(),
          nickname: "test_점심",
        },
      });
      expect(agreed.status).toBe(200);
      const office = await rest(env!, "offices", {
        method: "POST",
        token,
        body: { user_id: user, name: "회사", lat: 37.5665, lng: 126.978 },
      });
      expect(office.status).toBe(201);

      const stored = async () =>
        (
          await readOwn<{ crowd_opt_out: boolean }[]>(
            env!,
            token,
            `profiles?user_id=eq.${user}&select=crowd_opt_out`,
          )
        )[0]?.crowd_opt_out;

      await page.goto("/me/settings");
      const box = page.getByRole("checkbox", { name: LABEL });
      await expect(box).not.toBeChecked();
      await box.click();
      await expect(box).toBeChecked();
      await expect.poll(stored).toBe(true);
      await page.reload();
      await expect(page.getByRole("checkbox", { name: LABEL })).toBeChecked();
      await page.getByText(LABEL).scrollIntoViewIfNeeded();
      await shots(page, "me-settings-crowd");

      await page.getByRole("checkbox", { name: LABEL }).click();
      await expect.poll(stored).toBe(false);
    } finally {
      await signed.cleanup();
    }
  });

  test("오늘 탭 카드 아래 한 줄 공지, 닫으면 다시 안 보인다 (11.5)", async ({
    page,
  }) => {
    test.skip(
      privacyPhase(kstDateKey(new Date())) !== "notice",
      "처리방침 공지 기간에만",
    );
    await mockRecommendSdks(page, { count: 4 });
    await page.goto("/today");
    const notice = page.getByText(/개인정보 처리방침이 .+부터 바뀝니다\./);
    await expect(notice).toBeVisible({ timeout: 20_000 });
    await notice.scrollIntoViewIfNeeded();
    await shots(page, "today-notice");

    await page.getByRole("link", { name: "보기", exact: true }).click();
    await expect(page).toHaveURL(/\/privacy#changes$/);
    await expect(
      page.getByRole("heading", { name: "변경 예정" }),
    ).toBeVisible();
    await shots(page, "privacy-changes");

    await page.goto("/today");
    await page.getByRole("button", { name: "공지 닫기" }).click();
    await expect(notice).toBeHidden();
    await page.reload();
    await expect(page.locator(".lm-today-deck article h2").first()).toBeVisible(
      { timeout: 20_000 },
    );
    await expect(notice).toBeHidden();
  });
});
