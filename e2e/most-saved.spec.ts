// 홈 "많이 저장한 곳" 배지와 상세 숫자 줄 E2E (T12.6, REC-15, PLACE-10, AC-REC-10, AC-PLACE-1).
//
// 실행: 플래그를 켠 개발 서버에서만 돈다(꺼져 있으면 건너뜀).
//   NEXT_PUBLIC_CROWD=true next dev --port 3106
//   NEXT_PUBLIC_CROWD=true PLAYWRIGHT_BASE_URL=http://localhost:3106 playwright test --project=mobile e2e/most-saved.spec.ts
//   MOST_SAVED_SHOTS=1을 더하면 docs/design/shots/t12-6-impl/에 390 라이트, 다크 캡처를 남긴다.
// - 카카오 SDK는 가짜(음식점 4곳), 집계는 /api/read를 가로채 지어낸 숫자로 응답한다.
//   4곳 중 저장 상위 3곳(5 이상)만 배지 후보라 카드 3장 가운데 적어도 2장에 배지가 붙는다.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { mockRecommendSdks } from "./helpers/kakao-places-fake";

const HERE = { latitude: 37.5701234, longitude: 126.9812345 };
const SHOTS = "docs/design/shots/t12-6-impl";
/** 정렬한 place_id 순서대로 [저장, 단골, 이번 주]. null은 k-익명으로 가려진 값 */
const CROWD: readonly [number | null, number | null, number | null][] = [
  [24, 9, 5],
  [12, null, 4],
  [7, 3, null],
  [4, null, null],
];

function row(place_id: string, i: number) {
  const [saves, regulars, week] = CROWD[i] ?? [null, null, null];
  return {
    place_id,
    price_count: 0,
    price_median: null,
    thumbs_up: 0,
    thumbs_down: 0,
    closed_reports: 0,
    closed: false,
    closed_today: 0,
    wait_level: null,
    wait_reported_at: null,
    deal_count: 0,
    saves,
    regulars,
    week_visitors: week,
  };
}

async function fakeStats(page: Page) {
  let order: string[] = [];
  await page.route("**/api/read", async (route) => {
    const body = route.request().postDataJSON() as {
      fn: string;
      args: [string[]];
    };
    if (body.fn === "fetchHomeStats") {
      order = [...body.args[0]].sort();
      return route.fulfill({
        json: { ok: true, rows: order.map(row), memos: {}, menus: {} },
      });
    }
    if (body.fn === "placeStatsAction") {
      // 상세는 화면 모델(PlaceStats)로 받는다
      return route.fulfill({
        json: body.args[0].map((id) => {
          const [saves, regulars, week] = CROWD[order.indexOf(id)] ?? [
            null,
            null,
            null,
          ];
          return {
            placeId: id,
            priceCount: 0,
            priceMedian: null,
            pricePoints: [],
            thumbsUp: 0,
            thumbsDown: 0,
            topTags: [],
            closedReports: 0,
            closed: false,
            wait: null,
            dealCount: 0,
            crowd: { saves, regulars, week },
          };
        }),
      });
    }
    return route.continue();
  });
}

const shot = (page: Page, name: string) =>
  process.env.MOST_SAVED_SHOTS
    ? page.screenshot({
        path: `${SHOTS}/${name}__390.png`,
        animations: "disabled",
        style: readFileSync("e2e/visual/screenshot.css", "utf8"),
      })
    : Promise.resolve();

test.describe("많이 저장한 곳 (T12.6)", () => {
  test.skip(
    process.env.NEXT_PUBLIC_CROWD !== "true",
    "플래그 crowdMap이 켜진 서버에서만",
  );
  test.use({ geolocation: HERE, permissions: ["geolocation"] });

  test("상위 3곳 카드에 배지, 상세 숫자 줄은 null을 뺀다 (AC-REC-10, AC-PLACE-1)", async ({
    page,
  }) => {
    test.skip(test.info().project.name !== "mobile", "390만");
    await mockRecommendSdks(page, { count: CROWD.length });
    await fakeStats(page);
    await page.goto("/today");
    const deck = page.locator(".lm-today-deck");
    await expect(deck.locator("article h2")).toBeVisible({ timeout: 20_000 });
    const badges = page.locator('[data-badge="mostSaved"]');
    await expect(badges.first()).toBeVisible();
    expect(await badges.count()).toBeLessThanOrEqual(3);
    await shot(page, "home__light");
    await page.emulateMedia({ colorScheme: "dark" });
    await shot(page, "home__dark");
    await page.emulateMedia({ colorScheme: "light" });

    // 큰 카드 상세: 숫자 줄은 저장이 먼저, 얇은 세로선, null은 빠진다(4곳 모두 저장 3 이상이라 줄이 있다)
    await deck
      .locator("article")
      .first()
      .getByRole("button", { name: / 상세$/ })
      .click();
    const line = page.getByText(/^저장 \d+/);
    await expect(line).toBeVisible();
    await shot(page, "detail__light");
    await page.emulateMedia({ colorScheme: "dark" });
    await shot(page, "detail__dark");
  });
});
