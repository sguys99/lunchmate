// 12단계 마무리 캡처 (T12.12): 플래그를 켠 화면을 390, 1280, 라이트, 다크로 한 번에 남긴다.
//
// 실행: 플래그를 켠 개발 서버에서
//   NEXT_PUBLIC_CROWD=true next dev --port 3112
//   T12_CHECK=1 RUN_DB_E2E=1 NEXT_PUBLIC_CROWD=true PLAYWRIGHT_BASE_URL=http://localhost:3112 \
//     pnpm exec playwright test --project=mobile --project=desktop --workers=1 e2e/t12-12-check.spec.ts
// - 로그인은 프로젝트마다 test_rls_ 사용자 1명(인증 rate limit), 끝나면 지운다.
// - 집계 숫자는 /api/read를 가로채 지어낸 값(스냅숏 cron 전이라 실제 값은 모두 null).
// - 오늘 탭 공지와 처리방침 변경 예정 절은 src/lib/legal-revision.ts 날짜를 잠시 채운 서버에서만 보인다(없으면 건너뜀).
import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { adminPatch, rest, rpc } from "../src/lib/supabase/rls/harness";
import { markWebFontsSeen } from "./helpers/fonts";
import { fakePlaceId, mockRecommendSdks } from "./helpers/kakao-places-fake";
import { loadDbE2eEnv, signInContext } from "./helpers/session";

const env = loadDbE2eEnv();
const DIR = "docs/design/shots/t12-12-check";
const OFFICE = { lat: 37.5665, lng: 126.978 };
/** fakePlaceId(i) 순서대로 [저장, 단골, 이번 주]. 그 밖은 저장만 */
const CROWD: [number | null, number | null, number | null][] = [
  [24, 9, 5],
  [12, null, 4],
  [7, 3, null],
  [4, null, null],
];
const crowdOf = (id: string) => {
  const i = Array.from({ length: 45 }, (_, k) => fakePlaceId(k)).indexOf(id);
  const [saves, regulars, week] = CROWD[i] ?? [
    i >= 0 ? 15 + (i % 5) : null,
    null,
    null,
  ];
  return { saves, regulars, week };
};

async function fakeCrowd(page: Page) {
  await page.route("**/api/read", async (route) => {
    const body = route.request().postDataJSON() as { fn: string };
    if (body.fn !== "fetchHomeStats" && body.fn !== "placeStatsAction")
      return route.continue();
    const res = await route.fetch();
    const json = await res.json();
    if (body.fn === "fetchHomeStats") {
      const rows = (json.rows ?? []) as { place_id: string }[];
      return route.fulfill({
        response: res,
        json: {
          ...json,
          rows: rows.map((r) => {
            const c = crowdOf(r.place_id);
            return {
              ...r,
              saves: c.saves,
              regulars: c.regulars,
              week_visitors: c.week,
            };
          }),
        },
      });
    }
    return route.fulfill({
      response: res,
      json: (json as { placeId: string }[]).map((r) => ({
        ...r,
        crowd: crowdOf(r.placeId),
      })),
    });
  });
}

const style = readFileSync("e2e/visual/screenshot.css", "utf8");
const width = () => (test.info().project.name === "mobile" ? 390 : 1280);

async function shots(page: Page, name: string, full = false) {
  mkdirSync(DIR, { recursive: true });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(350);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect.soft(overflow, `${name} 가로 넘침`).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: `${DIR}/${name}__${scheme}__${width()}.png`,
      animations: "disabled",
      fullPage: full,
      style,
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (width() === 390) {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect.soft(overflow, `${name} 360 가로 넘침`).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: `${DIR}/${name}__light__360.png`,
      animations: "disabled",
      style,
    });
    await page.setViewportSize({ width: 390, height: 844 });
  }
}

test.describe("12단계 마무리 캡처 (T12.12)", () => {
  test.skip(
    !env ||
      process.env.T12_CHECK !== "1" ||
      process.env.NEXT_PUBLIC_CROWD !== "true",
    "T12_CHECK=1, RUN_DB_E2E=1, 플래그 crowdMap이 켜진 서버에서만",
  );
  test.use({
    geolocation: { latitude: 37.5701234, longitude: 126.9812345 },
    permissions: ["geolocation"],
  });

  test("홈 배지, 띠 저장 제안, 상세 숫자 줄, 설정, 투표, 회식", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    await markWebFontsSeen(context);
    await mockRecommendSdks(page, { count: 4 });
    await fakeCrowd(page);
    const signed = await signInContext(
      context,
      env!,
      baseURL!,
      `t12${width()}`,
    );
    const token = signed.session.access_token;
    const uid = signed.user.id;
    try {
      const agreed = await rest(env!, `profiles?user_id=eq.${uid}`, {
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
        body: { user_id: uid, name: "회사", lat: OFFICE.lat, lng: OFFICE.lng },
      });
      expect(office.status).toBe(201);
      const placeId = fakePlaceId(3);
      const v = await rest<{ id: string }[]>(env!, "visits", {
        method: "POST",
        token,
        body: {
          user_id: uid,
          place_id: placeId,
          place_url: `https://place.map.kakao.com/${placeId}`,
          meal: "lunch",
          source: "rec",
        },
      });
      expect(v.status).toBe(201);
      const y = new Date(Date.now() + 9 * 3_600_000 - 86_400_000)
        .toISOString()
        .slice(0, 10);
      await adminPatch(env!, "visits", `id=eq.${v.data![0]!.id}`, {
        visited_on: y,
        created_at: `${y}T03:10:00Z`,
      });

      // 1. 홈: 배지 + 띠
      await page.goto("/today");
      await expect(
        page.locator(".lm-today-deck article h2").first(),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.locator('[data-badge="mostSaved"]').first(),
      ).toBeVisible();
      await shots(page, "home-badge");

      // 2. 띠 👍 → 저장 제안 → 저장
      const band = page.getByRole("region", { name: "어제 식사" });
      await expect(band).toBeVisible({ timeout: 15_000 });
      await band.getByRole("button", { name: "좋았어요" }).click();
      const offer = band.getByRole("button", {
        name: "즐겨찾기에 저장해 둘게요",
      });
      await expect(offer).toBeVisible();
      await band.scrollIntoViewIfNeeded();
      await shots(page, "band-offer");
      await offer.click();
      await expect(band.getByText("즐겨찾기에 저장했습니다.")).toBeVisible();
      await shots(page, "band-saved");

      // 3. 상세 숫자 줄
      await page.reload();
      const deck = page.locator(".lm-today-deck");
      await expect(deck.locator("article h2").first()).toBeVisible({
        timeout: 20_000,
      });
      await deck
        .locator("article")
        .first()
        .getByRole("button", { name: / 상세$/ })
        .click();
      const line = page.getByText(/^저장 \d+/);
      await expect(line).toBeVisible();
      console.log(
        "[a11y] 상세 숫자 줄:",
        await line.locator("xpath=ancestor::p[1]").ariaSnapshot(),
      );
      await shots(page, "detail-crowd");

      // 4. 나 탭 설정
      await page.goto("/me/settings");
      const label = page.getByText(
        "내 저장과 방문을 모두의 지도 숫자에서 빼기",
      );
      await expect(label).toBeVisible({ timeout: 20_000 });
      await label.scrollIntoViewIfNeeded();
      await shots(page, "me-settings-crowd");

      // 5. 투표방 후보 줄
      const places = [0, 1, 2].map(fakePlaceId);
      const r = await rpc<{ invite_code: string }[]>(
        env!,
        "create_poll",
        {
          p_kind: "lunch",
          p_title: `test_점심${Date.now().toString(36).slice(-4)}`,
          p_closes_at: new Date(Date.now() + 30 * 60_000).toISOString(),
          p_multi: false,
          p_place_ids: places,
          p_place_urls: places.map((p) => `https://place.map.kakao.com/${p}`),
          p_anchor_lat: OFFICE.lat,
          p_anchor_lng: OFFICE.lng,
          p_radius_m: 600,
        },
        token,
      );
      expect(r.error).toBeNull();
      await page.goto(`/poll/${r.data![0]!.invite_code}`);
      await expect(page.getByText(/저장 24$/)).toBeVisible({ timeout: 20_000 });
      console.log(
        "[a11y] 투표 후보 메타:",
        await page.getByText(/저장 24$/).ariaSnapshot(),
      );
      await shots(page, "poll-room-saves");

      // 6. 회식 후보 줄
      await page.goto("/poll/party");
      await expect(
        page.getByRole("heading", { name: "몇 명이 가나요?" }),
      ).toBeVisible({ timeout: 20_000 });
      await page.getByRole("button", { name: "10명" }).click();
      await page.getByRole("button", { name: "다음" }).click();
      await page.getByRole("button", { name: "4만 원" }).click();
      await page.getByRole("button", { name: "후보 찾기" }).click();
      const list = page.getByRole("list", { name: "회식 후보" });
      // 가짜 음식점이 4곳이라 후보도 4곳
      await expect(list.getByText(/저장 \d+/).first()).toBeVisible({
        timeout: 20_000,
      });
      console.log(
        "[a11y] 회식 후보:",
        await list.locator(":scope > li").first().ariaSnapshot(),
      );
      await shots(page, "party-saves");
    } finally {
      await signed.cleanup();
    }
  });

  // 공지 기간(src/lib/legal-revision.ts 날짜를 채운 서버)에서만. 로그인 없이 본다
  test("오늘 탭 공지와 처리방침 변경 예정 절", async ({ page, context }) => {
    await markWebFontsSeen(context);
    await mockRecommendSdks(page, { count: 4 });
    await page.goto("/today");
    const notice = page.getByText(/개인정보 처리방침이 .+부터 바뀝니다\./);
    const shown = await notice
      .waitFor({ timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!shown, "공지 기간이 아님");
    await notice.scrollIntoViewIfNeeded();
    await shots(page, "today-notice");
    await page.goto("/privacy#changes");
    await expect(
      page.getByRole("heading", { name: "변경 예정" }),
    ).toBeVisible();
    await shots(page, "privacy-changes");
  });
});
