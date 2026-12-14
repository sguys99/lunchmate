// 모두의 지도 E2E (T12.5, MAP-07~09, AC-MAP-1, AC-MAP-2, D-49 A).
//
// 실행: 플래그를 켠 개발 서버에서만 돈다(꺼져 있으면 건너뜀).
//   NEXT_PUBLIC_CROWD=true next dev --port 3105
//   NEXT_PUBLIC_CROWD=true PLAYWRIGHT_BASE_URL=http://localhost:3105 playwright test --project=mobile --project=desktop e2e/crowd-map.spec.ts
//   CROWD_SHOTS=1을 더하면 docs/design/shots/t12-5-impl/에 캡처를 남긴다(390 라이트, 다크, 1280 라이트, 콜드 스타트).
// - 카카오, 네이버 SDK는 가짜(음식점 12곳), 집계는 /api/read fetchPlaceStats를 가로채 지어낸 숫자로 응답한다.
//   실제 집계(스냅숏 k=3)와 실제 네이버 지도 위 겹침은 범위 밖이다.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { mockRecommendSdks } from "./helpers/kakao-places-fake";

const HERE = { latitude: 37.5701234, longitude: 126.9812345 };
const SHOTS = "docs/design/shots/t12-5-impl";

/** 정렬한 place_id 순서대로 붙이는 숫자. null은 k-익명으로 가려진 값 */
const CROWD: readonly [number | null, number | null, number | null][] = [
  [41, 12, 9],
  [28, 9, 5],
  [19, 6, 11],
  [14, 4, null],
  [9, 3, null],
  [6, null, 4],
  [4, null, null],
  [null, 3, null],
];

/**
 * 캡처 전용: 가짜 네이버 지도(map-sdk-mocks.ts)는 마커를 칸 가운데 한 점에 쌓는다. 캡처에서만 1px = 0.00004도로
 * 마커와 반경 원을 제자리에 놓고 getBounds도 같은 축척으로 바꾼다(겹침 판정이 그림과 맞게). 바탕 지도 그림은 없다.
 */
const PROJECT_MARKERS = `(() => {
  const S = 0.00004;
  const patch = (n) => {
    const M = n.maps.Map, K = n.maps.Marker, LL = n.maps.LatLng, B = n.maps.LatLngBounds;
    M.prototype.getBounds = function () {
      const r = this.el.getBoundingClientRect(), hw = (r.width / 2) * S, hh = (r.height / 2) * S;
      return new B(new LL(this.c.lat() - hh, this.c.lng() - hw), new LL(this.c.lat() + hh, this.c.lng() + hw));
    };
    const place = (el, map, p) => {
      el.style.left = "calc(50% + " + (p.lng() - map.c.lng()) / S + "px)";
      el.style.top = "calc(50% - " + (p.lat() - map.c.lat()) / S + "px)";
    };
    function Marker(o) { K.call(this, o); this.m = o.map; place(this.d, this.m, this.p); }
    Marker.prototype = K.prototype;
    n.maps.Marker = Marker;
    n.maps.Circle = function (o) {
      const d = document.createElement("div"), r = o.radius / (S * 111320);
      d.style.cssText = "position:absolute;pointer-events:none;border-radius:50%;border:1px dashed var(--muted-foreground);width:" + 2 * r + "px;height:" + 2 * r + "px;translate:-50% -50%";
      place(d, o.map, o.center); o.map.el.appendChild(d);
      this.setCenter = function () {}; this.setRadius = function () {}; this.setMap = function (m) { if (!m) d.remove(); };
    };
  };
  let v;
  Object.defineProperty(window, "naver", { configurable: true, get: () => v, set: (x) => { patch(x); v = x; } });
})();`;

async function fakeStats(page: Page, cold: boolean) {
  await page.route("**/api/read", async (route) => {
    const body = route.request().postDataJSON() as {
      fn: string;
      args: [string[]];
    };
    if (body.fn !== "fetchPlaceStats") return route.continue();
    const ids = [...body.args[0]].sort();
    await route.fulfill({
      json: {
        ok: true,
        rows: ids.map((place_id, i) => {
          const [saves, regulars, week] = cold
            ? [null, null, null]
            : (CROWD[i] ?? [null, null, null]);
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
        }),
      },
    });
  });
}

async function openCrowd(page: Page, cold = false) {
  await mockRecommendSdks(page, { count: 12 });
  await fakeStats(page, cold);
  if (process.env.CROWD_SHOTS) await page.addInitScript(PROJECT_MARKERS);
  await page.goto("/map");
  // 내 지도 목록이 뜬 뒤 바꾼다(칸 크기를 재기 전에는 전환 자리가 정해지지 않는다)
  await expect(page.locator("ul li button").first()).toBeVisible();
  // Playwright click은 누르기 전에 지도 칸(overflow hidden)을 스크롤해 캡처가 어긋난다. 사용자 누르기와 같은 click만 보낸다
  await page.getByRole("tab", { name: "모두의 지도" }).dispatchEvent("click");
}

const shot = (page: Page, name: string) =>
  process.env.CROWD_SHOTS
    ? page.screenshot({
        path: `${SHOTS}/${name}__${test.info().project.name === "desktop" ? 1280 : 390}.png`,
        animations: "disabled",
        style: readFileSync("e2e/visual/screenshot.css", "utf8"),
      })
    : Promise.resolve();

test.describe("모두의 지도 (T12.5)", () => {
  test.skip(
    process.env.NEXT_PUBLIC_CROWD !== "true",
    "플래그 crowdMap이 켜진 서버에서만",
  );
  test.use({ geolocation: HERE, permissions: ["geolocation"] });

  test("저장 많은 순 순위, null은 그리지 않는다 (AC-MAP-1)", async ({
    page,
  }) => {
    await openCrowd(page);
    await expect(
      page.getByRole("heading", { name: "이 근처에서 많이 저장한 곳" }),
    ).toBeVisible();
    const rows = page.locator("ol > li button");
    await expect(rows).toHaveCount(CROWD.length);
    // 오른쪽 큰 저장 수가 내림차순, 저장 null인 곳은 맨 뒤이고 숫자가 없다
    const saves = await rows.evaluateAll((els) =>
      els.map(
        (el) =>
          el.querySelector(".type-numeric-md")?.textContent?.trim() ?? null,
      ),
    );
    expect(saves).toEqual(CROWD.map(([s]) => (s === null ? null : String(s))));
    await expect(rows.nth(3)).not.toContainText("이번 주");
    await expect(rows.nth(6)).not.toContainText("단골");
    // 지도 숫자 원: 순위에 든 곳만(겹치면 순위가 높은 곳만 그리므로 순위 수 이하)
    const dots = page.locator('button[aria-label*="위, "]');
    expect(await dots.count()).toBeGreaterThan(0);
    expect(await dots.count()).toBeLessThanOrEqual(CROWD.length);
    await shot(page, "crowd__light");
    if (process.env.CROWD_SHOTS) {
      await page.emulateMedia({ colorScheme: "dark" });
      await shot(page, "crowd__dark");
      await page.emulateMedia({ colorScheme: "light" });
    }
    // 행을 누르면 기존 상세가 열린다
    await rows.first().click();
    await expect(
      page.getByRole("button", { name: "목록으로", exact: true }),
    ).toBeVisible();
  });

  test("기준을 넘는 곳 0곳: 빈 상태와 내 지도로 돌아가기 (AC-MAP-2)", async ({
    page,
  }) => {
    await openCrowd(page, true);
    await expect(
      page.getByRole("heading", {
        name: "아직 이 근처에 모인 숫자가 없습니다.",
      }),
    ).toBeVisible();
    await expect(page.locator('button[aria-label*="위, "]')).toHaveCount(0);
    await shot(page, "cold__light");
    await page.getByRole("button", { name: "내 지도로 돌아가기" }).click();
    await expect(page.getByRole("tab", { name: "내 지도" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
