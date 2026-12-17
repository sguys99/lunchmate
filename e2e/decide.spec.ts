// 여기로 갈게요 결정 E2E (T11.3, REC-13, AC-REC-6, D-48 B 고르기 표시).
// 큰 카드 원을 누르면 그 끼니 방문 후보가 하나 생기고, 대안 원을 누르면 그 곳이 큰 카드로 올라오며 후보가 그 곳 하나로 바뀐다.
// 다시 누르면 취소되어 후보가 없어진다. 길찾기는 누르지 않는다.
// RUN_DB_E2E=1이고 NEXT_PUBLIC_DECIDE=true인 서버에서만 동작한다(클라우드 개발 DB, test_ 계정, 끝나면 정리).
// DECIDE_SHOTS=1이면 구현 캡처(DECIDE_DARK=1이면 다크).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { rest } from "../src/lib/supabase/rls/harness";
import { mockRecommendSdks } from "./helpers/kakao-places-fake";
import { capturePostHog } from "./helpers/posthog-events";
import { loadDbE2eEnv, readOwn, signInContext } from "./helpers/session";

const env = loadDbE2eEnv();
const OFFICE = { lat: 37.5665, lng: 126.978 };
const SHOTS = process.env.DECIDE_SHOTS === "1";
const DARK = process.env.DECIDE_DARK === "1";
const SHOT_DIR = join(process.cwd(), "docs/design/shots/t11-3-impl");
test.use({
  colorScheme: DARK ? "dark" : "light",
  // posthog-js는 HeadlessChrome 사용자 에이전트를 봇으로 보고 이벤트를 버린다(helpers/posthog-events.ts)
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
});

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOT_DIR, { recursive: true });
  const size = test.info().project.name === "mobile" ? "390" : "1280";
  await page.waitForTimeout(450);
  await page.screenshot({
    path: join(
      SHOT_DIR,
      `decide-impl__${name}__${size}__${DARK ? "dark" : "light"}.png`,
    ),
  });
}

async function setup(
  page: Page,
  context: BrowserContext,
  baseURL: string,
  label: string,
) {
  await mockRecommendSdks(page);
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const st = document.createElement("style");
      st.textContent = "nextjs-portal{display:none!important}";
      document.head.append(st);
    });
  });
  const signed = await signInContext(context, env!, baseURL, label);
  const token = signed.session.access_token;
  const userId = signed.user.id;
  const agreed = await rest(env!, `profiles?user_id=eq.${userId}`, {
    method: "PATCH",
    token,
    body: {
      terms_agreed_at: new Date().toISOString(),
      birth_confirmed_at: new Date().toISOString(),
      nickname: `test_${label}`,
    },
  });
  expect(agreed.status).toBe(200);
  await rest(env!, `preferences?user_id=eq.${userId}`, {
    method: "PATCH",
    token,
    body: { taste_prompt_dismissed_at: new Date().toISOString() },
  });
  const office = await rest(env!, "offices", {
    method: "POST",
    token,
    body: { user_id: userId, name: "회사", lat: OFFICE.lat, lng: OFFICE.lng },
  });
  expect(office.status).toBe(201);
  return { token, cleanup: signed.cleanup };
}

type Visit = { place_id: string; status: string };

test.describe("여기로 갈게요 (T11.3, AC-REC-6)", () => {
  test.skip(!env, "RUN_DB_E2E=1과 개발 DB 키가 필요합니다");

  test("고르기, 바꾸기, 취소: 그 끼니 후보는 늘 0개 또는 1개", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const events = await capturePostHog(context);
    const s = await setup(
      page,
      context,
      baseURL!,
      `decide${test.info().project.name}`,
    );
    try {
      await page.goto("/today");
      const deck = page.locator(".lm-today-deck");
      await expect(deck.locator("article h2")).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('[data-slot="loading-region"]')).toHaveCount(0);
      const heroName = (await deck.locator("article h2").innerText()).trim();
      const heroPick = deck.locator("article button[aria-pressed]");
      // 원은 늦게 받는 조각이라 잠깐 기다린 뒤에만 플래그 꺼짐으로 본다
      await heroPick.waitFor({ timeout: 10_000 }).catch(() => {});
      if ((await heroPick.count()) === 0)
        test.skip(true, "NEXT_PUBLIC_DECIDE=true 서버가 아닙니다");
      await expect(page.getByText("원을 눌러 갈 곳을 정해요")).toBeVisible();
      await shot(page, "before");

      // 1. 큰 카드 고르기
      await heroPick.click();
      await expect(heroPick).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(
          async () =>
            (
              await readOwn<Visit[]>(
                env!,
                s.token,
                "visits?select=place_id,status&status=eq.candidate",
              )
            ).length,
        )
        .toBe(1);
      await shot(page, "decided");

      // 2. 대안으로 바꾸기: 그 곳이 큰 카드로 올라오고 후보는 그 곳 하나
      const altPick = deck.locator("li button[aria-pressed]").first();
      await altPick.click();
      await expect(deck.locator("article h2")).not.toHaveText(heroName);
      await expect(
        deck.locator("article button[aria-pressed]"),
      ).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(async () => {
          const rows = await readOwn<Visit[]>(
            env!,
            s.token,
            "visits?select=place_id,status&status=eq.candidate",
          );
          return rows.length;
        })
        .toBe(1);
      await shot(page, "switched");

      // 3. 다시 누르면 취소
      await deck.locator("article button[aria-pressed]").click();
      await expect(
        deck.locator("article button[aria-pressed]"),
      ).toHaveAttribute("aria-pressed", "false");
      await expect
        .poll(
          async () =>
            (
              await readOwn<Visit[]>(
                env!,
                s.token,
                "visits?select=place_id&status=eq.candidate",
              )
            ).length,
        )
        .toBe(0);

      // 4. 분석 이벤트(PRD 10.2): 정하기 2번, 바꾸기와 취소 1번씩. 이름과 좌표는 없다
      const sent = (name: string) =>
        events.filter((e) => e.event === name).map((e) => e.properties);
      await expect
        .poll(() => sent("place_decision_cancelled").map((p) => p.source), {
          timeout: 15_000,
        })
        .toEqual(["switch", "cancel"]);
      const decided = sent("place_decided");
      expect(decided.map((p) => [p.source, p.rank])).toEqual([
        ["rec", 1],
        ["alt", 2],
      ]);
      for (const p of decided) {
        expect(p.place_id).toMatch(/^\d+$/);
        expect(["lunch", "dinner"]).toContain(p.meal);
        expect(p.algo_version).toBeTruthy();
      }
      expect(JSON.stringify(decided)).not.toContain(heroName);
    } finally {
      await s.cleanup();
    }
  });

  test("상세에서 정하기와 취소: 방문 출처 detail, 홈 카드 원과 같은 상태 (PLACE-04, T11.9)", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const events = await capturePostHog(context);
    const s = await setup(
      page,
      context,
      baseURL!,
      `dd${test.info().project.name}`,
    );
    type Row = { place_id: string; source: string };
    const candidates = () =>
      readOwn<Row[]>(
        env!,
        s.token,
        "visits?select=place_id,source&status=eq.candidate",
      );
    try {
      await page.goto("/today");
      const deck = page.locator(".lm-today-deck");
      await expect(deck.locator("article h2")).toBeVisible({ timeout: 20_000 });
      const heroName = (await deck.locator("article h2").innerText()).trim();
      const heroPick = deck.locator("article button[aria-pressed]");
      await heroPick.waitFor({ timeout: 10_000 }).catch(() => {});
      if ((await heroPick.count()) === 0)
        test.skip(true, "NEXT_PUBLIC_DECIDE=true 서버가 아닙니다");

      await page.getByRole("button", { name: `${heroName} 상세` }).click();
      const dialog = page.getByRole("dialog");
      const pick = dialog.getByRole("button", { name: /갈게요$/ });
      await expect(pick).toHaveAttribute("aria-pressed", "false", {
        timeout: 15_000,
      });
      await shot(page, "detail-before");

      // 1. 정하기: 후보 하나, 출처 detail
      await pick.click();
      await expect(
        dialog.getByRole("button", { name: /결정 취소$/ }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(async () => (await candidates()).map((r) => r.source))
        .toEqual(["detail"]);
      await shot(page, "detail-decided");

      // 2. 취소
      await dialog.getByRole("button", { name: /결정 취소$/ }).click();
      await expect(pick).toHaveAttribute("aria-pressed", "false");
      await expect.poll(async () => (await candidates()).length).toBe(0);

      // 3. 다시 정하고 닫으면 홈 큰 카드 원도 차 있다(같은 쿼리 키)
      await pick.click();
      await expect.poll(async () => (await candidates()).length).toBe(1);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(heroPick).toHaveAttribute("aria-pressed", "true");

      const sent = (name: string) =>
        events.filter((e) => e.event === name).map((e) => e.properties);
      await expect
        .poll(() => sent("place_decided").map((p) => [p.source, p.rank]), {
          timeout: 15_000,
        })
        .toEqual([
          ["detail", null],
          ["detail", null],
        ]);
      expect(sent("place_decision_cancelled").map((p) => p.source)).toEqual([
        "cancel",
      ]);
      expect(JSON.stringify(sent("place_decided"))).not.toContain(heroName);
    } finally {
      await s.cleanup();
    }
  });

  test("근처 목록: 열기, 내 기록 시트, 목록에서 정하기, 뒤로 (REC-14)", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const events = await capturePostHog(context);
    const s = await setup(
      page,
      context,
      baseURL!,
      `nearby${test.info().project.name}`,
    );
    try {
      await page.goto("/today");
      const deck = page.locator(".lm-today-deck");
      await expect(deck.locator("article h2")).toBeVisible({ timeout: 20_000 });
      const link = page.getByRole("button", { name: /^근처 \d+곳 보기$/ });
      await link.waitFor({ timeout: 10_000 }).catch(() => {});
      if ((await link.count()) === 0)
        test.skip(true, "NEXT_PUBLIC_DECIDE=true 서버가 아닙니다");
      await link.click();
      await expect(
        page.getByRole("heading", { name: "근처 식당" }),
      ).toBeVisible();
      await expect(page.getByRole("tab", { name: /^전체/ })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      const rows = page.locator("ul[role=tabpanel] > li");
      await expect(rows.first()).toBeVisible();
      await expect(rows.first()).toContainText("안 가봄");
      await shot(page, "nearby");

      // 마지막 행(추천 밖일 가능성이 큰 먼 곳)을 열어 정한다
      const last = rows.last();
      const name = (
        await last.locator(".type-label").first().innerText()
      ).trim();
      await last.locator("button").click();
      const sheet = page.getByRole("dialog", { name });
      await expect(sheet.getByText("다녀온 횟수")).toBeVisible();
      await shot(page, "record");
      await sheet.getByRole("button", { name: /갈게요$/ }).click();
      await expect(last).toContainText(/오늘 (점심|저녁)/);
      await expect
        .poll(async () =>
          (
            await readOwn<{ place_id: string; source: string }[]>(
              env!,
              s.token,
              "visits?select=place_id,source&status=eq.candidate",
            )
          ).map((r) => r.source),
        )
        .toEqual(["map"]);
      await shot(page, "nearby-decided");

      // 뒤로: 홈. 추천 세 곳 밖이면 카드 위 결정 한 줄, 안이면 그 카드 원이 눌림
      await page
        .getByRole("button", { name: "오늘 추천으로 돌아가기" })
        .click();
      await expect(deck.locator("article h2")).toBeVisible();
      const strip = page.getByRole("status").filter({ hasText: name });
      const pressed = deck.locator('button[aria-pressed="true"]');
      await expect(strip.or(pressed).first()).toBeVisible();
      await shot(page, "home-after-list");

      const sent = (name: string) =>
        events.filter((e) => e.event === name).map((e) => e.properties);
      await expect
        .poll(() => sent("place_decided").map((p) => p.source), {
          timeout: 15_000,
        })
        .toEqual(["list"]);
      const opened = sent("nearby_list_opened");
      expect(opened).toHaveLength(1);
      expect(opened[0]!.total).toBeGreaterThan(0);
      expect(opened[0]!.visited_count).toBe(0);
    } finally {
      await s.cleanup();
    }
  });

  test("어디서 드셨어요? → 목록에서 고르기 → 같은 날 질문 (FB-08, FB-01)", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Seoul",
        hour: "2-digit",
        hour12: false,
      }).format(new Date()),
    );
    test.skip(hour < 14, "점심이 끝난 뒤(KST 14시~)에만 확인할 수 있습니다");
    const mealName = hour >= 21 ? "저녁" : "점심";
    const s = await setup(
      page,
      context,
      baseURL!,
      `where${test.info().project.name}`,
    );
    try {
      await page.goto("/today");
      await expect(page.locator(".lm-today-deck article h2")).toBeVisible({
        timeout: 20_000,
      });
      const where = page.getByRole("region", { name: `${mealName} 기록` });
      if (
        (await page
          .getByRole("button", { name: /^근처 \d+곳 보기$/ })
          .count()) === 0
      )
        test.skip(true, "NEXT_PUBLIC_DECIDE=true 서버가 아닙니다");
      await expect(
        where.getByRole("heading", { name: `${mealName} 어디서 드셨어요?` }),
      ).toBeVisible({ timeout: 15_000 });
      await shot(page, "where");

      await where
        .getByRole("button", { name: "근처 식당 목록에서 찾기" })
        .click();
      const row = page.locator("ul[role=tabpanel] > li").first();
      const name = (
        await row.locator(".type-label").first().innerText()
      ).trim();
      await row.locator("button").click();
      await page
        .getByRole("dialog", { name })
        .getByRole("button", { name: /갈게요$/ })
        .click();

      // 홈으로 돌아오고, 그 끼니 후보가 생기며, 같은 날 질문 띠가 묻는다
      await expect(page.locator(".lm-today-deck article h2")).toBeVisible();
      await expect
        .poll(async () =>
          (
            await readOwn<{ meal: string; source: string }[]>(
              env!,
              s.token,
              "visits?select=meal,source&status=eq.candidate",
            )
          ).map((r) => `${r.meal}:${r.source}`),
        )
        .toEqual([`${hour >= 21 ? "dinner" : "lunch"}:rec`]);
      await expect(where).toHaveCount(0);
      await expect(
        page.getByText(
          new RegExp(`^${mealName}(에 가신 곳은| .+,) 어땠어요\\?$`),
        ),
      ).toBeVisible({ timeout: 15_000 });
      await shot(page, "same-day");
      await page.getByRole("button", { name: "좋았어요" }).first().click();
      await expect(page.getByText("알려 줘서 고마워요")).toBeVisible();
    } finally {
      await s.cleanup();
    }
  });
});
