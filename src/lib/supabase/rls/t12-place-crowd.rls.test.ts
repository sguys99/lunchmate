// T12.3 RLS, 집계 테스트: 모두의 지도 저장, 단골, 이번 주 (docs/specs/T12.md 2장, 7장)
// 마이그레이션: supabase/migrations/20261214100000_t12_2_place_crowd.sql
//
// 실행: pnpm test:rls (RUN_RLS_TESTS=1). 평소 pnpm test에서는 건너뛴다. 마이그레이션 전(saves 열 없음)에도 건너뛴다.
// 역할: 본인 = 자기 세션, 타인 = 다른 사용자 세션, 비로그인 = publishable 키만. 단언은 모두 이 세 역할로 한다.
// secret 키는 준비에만 쓴다: 사용자 생성, 삭제, 가입 시각과 방문일을 과거로 돌리기(adminPatch), 스냅숏 갱신(adminRpc).
// 공용 클라우드 DB라서 갱신은 테스트 전용 place_id(9로 시작하는 15자리)에만 부른다. 실제 사용자 데이터로는 돌지 않는다.
// 끝나면 사용자를 지운 뒤 같은 place_id로 다시 갱신해 스냅숏 행도 지운다.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  adminPatch,
  adminRpc,
  createTestUser,
  deleteAuthUser,
  loadRlsEnv,
  newRunId,
  rest,
  rpc,
  type RlsEnv,
  type TestUser,
} from "./harness";

const env = loadRlsEnv();

async function columnReady(e: RlsEnv): Promise<boolean> {
  try {
    const r = await rpc<Record<string, unknown>[]>(e, "place_stats", {
      p_place_ids: ["1"],
    });
    return (
      r.error === null && r.data?.[0] !== undefined && "saves" in r.data[0]
    );
  } catch {
    return false;
  }
}

const ready = env !== null && (await columnReady(env));

/** 테스트 전용 장소 id(숫자 15자리, 실제 카카오 id와 겹치지 않게 9로 시작) */
function placeId(): string {
  return `9${String(Math.floor(Math.random() * 1e14)).padStart(14, "0")}`;
}

function kstDate(msAgo: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() - msAgo));
}

const DAY = 86_400_000;

type Crowd = {
  saves: number | null;
  regulars: number | null;
  week_visitors: number | null;
};

describe.skipIf(!ready)(
  "T12.3 모두의 지도 집계와 접근 (본인, 타인, 비로그인)",
  { timeout: 120_000 },
  () => {
    const e = env as RlsEnv;
    const runId = newRunId();
    let a: TestUser;
    let b: TestUser;
    let c: TestUser;
    let fresh: TestUser; // 가입 1일 미만
    let out: TestUser; // 집계 제외(opt-out)
    let idle: TestUser; // 다녀온 기록 0건 (AC-CROWD-3, T12.12)

    const P_SAVE3 = placeId();
    const P_SAVE2 = placeId();
    const P_FRESH = placeId();
    const P_OUT = placeId();
    const P_REG = placeId();
    const P_SAME = placeId();
    const P_IDLE = placeId();
    const ALL = [P_SAVE3, P_SAVE2, P_FRESH, P_OUT, P_REG, P_SAME, P_IDLE];

    async function favorite(user: TestUser, place: string) {
      const r = await rest(e, "favorites", {
        method: "POST",
        token: user.token,
        body: { place_id: place },
      });
      expect(r.error).toBeNull();
    }

    /** 다녀온 방문 1건. daysAgo > 0이면 방문일을 그만큼 과거로 돌린다(서버가 오늘로 정하므로) */
    async function visited(
      user: TestUser,
      place: string,
      meal: "lunch" | "dinner",
      daysAgo = 0,
    ) {
      const ins = await rest<{ id: string }[]>(e, "visits", {
        method: "POST",
        token: user.token,
        body: { place_id: place, meal, source: "rec" },
      });
      expect(ins.error).toBeNull();
      const id = ins.data?.[0]?.id ?? "";
      const upd = await rest(e, `visits?id=eq.${id}`, {
        method: "PATCH",
        token: user.token,
        body: { status: "visited" },
      });
      expect(upd.error).toBeNull();
      if (daysAgo > 0) {
        await adminPatch(e, "visits", `id=eq.${id}`, {
          visited_on: kstDate(daysAgo * DAY),
        });
      }
    }

    async function crowd(place: string, token?: string): Promise<Crowd> {
      const r = await rpc<Crowd[]>(
        e,
        "place_stats",
        { p_place_ids: [place] },
        token,
      );
      expect(r.error).toBeNull();
      const row = r.data?.[0];
      return {
        saves: row?.saves ?? null,
        regulars: row?.regulars ?? null,
        week_visitors: row?.week_visitors ?? null,
      };
    }

    /** private 스키마를 Data API로 직접 읽어 보기(노출되지 않아야 한다) */
    async function readPrivate(token?: string) {
      const headers: Record<string, string> = {
        apikey: e.publishableKey,
        "Accept-Profile": "private",
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${e.url}/rest/v1/place_crowd?select=*`, {
        headers,
      });
      return { status: res.status, body: await res.text() };
    }

    beforeAll(async () => {
      [a, b, c, fresh, out, idle] = await Promise.all([
        createTestUser(e, runId, "a"),
        createTestUser(e, runId, "b"),
        createTestUser(e, runId, "c"),
        createTestUser(e, runId, "fresh"),
        createTestUser(e, runId, "out"),
        createTestUser(e, runId, "idle"),
      ]);
      // fresh만 빼고 가입 2일 전으로
      await adminPatch(
        e,
        "profiles",
        `user_id=in.(${[a, b, c, out, idle].map((u) => u.id).join(",")})`,
        { created_at: new Date(Date.now() - 2 * DAY).toISOString() },
      );
      // 본인은 자기 opt-out 열을 고칠 수 있다
      const optOut = await rest<unknown[]>(e, `profiles?user_id=eq.${out.id}`, {
        method: "PATCH",
        token: out.token,
        body: { crowd_opt_out: true },
      });
      expect(optOut.error).toBeNull();
      expect(optOut.data).toHaveLength(1);

      // 저장: 3명, 2명, 2명 + 1일 미만, 2명 + opt-out
      for (const u of [a, b, c]) await favorite(u, P_SAVE3);
      for (const u of [a, b]) await favorite(u, P_SAVE2);
      for (const u of [a, b, fresh]) await favorite(u, P_FRESH);
      for (const u of [a, b, out]) await favorite(u, P_OUT);
      for (const u of [a, b, idle]) await favorite(u, P_IDLE);

      // 단골: a, b, c는 서로 다른 2일. fresh, out은 오늘 1번(셀 계정이면 이번 주에 들어갈 사람)
      for (const u of [a, b, c]) {
        await visited(u, P_REG, "lunch", 1);
        await visited(u, P_REG, "lunch");
      }
      for (const u of [fresh, out]) await visited(u, P_REG, "lunch");
      // 같은 날 두 번: a, b는 2일, c는 오늘 점심과 저녁
      for (const u of [a, b]) {
        await visited(u, P_SAME, "dinner", 3);
        await visited(u, P_SAME, "dinner");
      }
      await visited(c, P_SAME, "lunch");
      await visited(c, P_SAME, "dinner");

      const r = await adminRpc<number>(e, "refresh_place_crowd", {
        p_place_ids: ALL,
      });
      expect(r.error).toBeNull();
    }, 120_000);

    afterAll(async () => {
      await Promise.all(
        [a, b, c, fresh, out, idle].map((u) => u && deleteAuthUser(e, u.id)),
      );
      // 사용자가 지워졌으니 다시 갱신하면 이 place_id의 스냅숏 행이 사라진다
      await adminRpc(e, "refresh_place_crowd", { p_place_ids: ALL });
    }, 60_000);

    it("저장 2명이면 null, 3명이면 3 (비로그인, 로그인 같은 값)", async () => {
      expect((await crowd(P_SAVE2)).saves).toBeNull();
      expect((await crowd(P_SAVE3)).saves).toBe(3);
      expect((await crowd(P_SAVE3, b.token)).saves).toBe(3);
    });

    it("서로 다른 2일이면 단골, 같은 날 두 번은 단골이 아니다", async () => {
      expect(await crowd(P_REG)).toEqual({
        saves: null,
        regulars: 3,
        week_visitors: 3,
      });
      // c는 단골이 아니어서 2명 → null, 이번 주는 3명
      expect(await crowd(P_SAME)).toEqual({
        saves: null,
        regulars: null,
        week_visitors: 3,
      });
    });

    it("가입 1일 미만, 다녀온 기록 0건, opt-out 계정은 세지 않는다 (AC-CROWD-3)", async () => {
      expect((await crowd(P_FRESH)).saves).toBeNull();
      expect((await crowd(P_OUT)).saves).toBeNull();
      expect((await crowd(P_IDLE)).saves).toBeNull();
      // P_REG 이번 주에 fresh, out도 다녀왔지만 3명 그대로(5명 아님)
      expect((await crowd(P_REG)).week_visitors).toBe(3);
    });

    it("스냅숏 테이블은 본인, 타인, 비로그인 모두 직접 읽지 못한다", async () => {
      for (const token of [a.token, b.token, undefined]) {
        const r = await readPrivate(token);
        expect(r.status).toBeGreaterThanOrEqual(400);
        expect(r.body).not.toContain(P_SAVE3);
        const pub = await rest(e, "place_crowd?select=*", { token });
        expect(pub.error).not.toBeNull();
      }
    });

    it("갱신 함수는 로그인 사용자와 비로그인이 부르지 못한다", async () => {
      for (const token of [a.token, undefined]) {
        const r = await rpc(
          e,
          "refresh_place_crowd",
          { p_place_ids: [P_SAVE2] },
          token,
        );
        expect(r.error).not.toBeNull();
      }
    });

    it("다른 사람의 즐겨찾기 원본과 opt-out 값은 읽거나 고치지 못한다", async () => {
      const byB = await rest<unknown[]>(
        e,
        `favorites?user_id=eq.${a.id}&place_id=eq.${P_SAVE3}`,
        { token: b.token },
      );
      expect(byB.data ?? []).toEqual([]);
      const anon = await rest<unknown[]>(
        e,
        `favorites?user_id=eq.${a.id}&place_id=eq.${P_SAVE3}`,
      );
      expect(anon.data ?? []).toEqual([]);

      const patchOther = await rest<unknown[]>(
        e,
        `profiles?user_id=eq.${out.id}`,
        { method: "PATCH", token: b.token, body: { crowd_opt_out: false } },
      );
      expect(patchOther.data ?? []).toEqual([]);
    });

    // 마지막에 둔다: P_SAVE2 스냅숏을 바꾼다
    it("새 저장은 스냅숏을 다시 만들기 전까지 숫자를 바꾸지 않는다 (AC-CROWD-5)", async () => {
      await favorite(c, P_SAVE2);
      expect((await crowd(P_SAVE2)).saves).toBeNull();
      const r = await adminRpc(e, "refresh_place_crowd", {
        p_place_ids: [P_SAVE2],
      });
      expect(r.error).toBeNull();
      expect((await crowd(P_SAVE2)).saves).toBe(3);
    });
  },
);
