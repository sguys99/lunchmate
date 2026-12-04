// T11.2 RLS 테스트: 결정, 바꾸기, 취소 (REC-13, AC-REC-6, D-48)
// 새 테이블이나 정책은 없다. 서버 액션(src/features/place/actions.ts)이 보내는 것과 같은 거름 조건의 삭제가
// 본인 답 없는 후보만 지우고, 답한 방문과 타인 행은 건드리지 못하는지 확인한다.
//
// 실행: pnpm test:rls (RUN_RLS_TESTS=1). 평소 pnpm test에서는 건너뛴다.
// 역할 3가지 (CLAUDE.md 10장): 본인 = A 세션, 타인 = B 세션, 비로그인 = publishable 키만.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTestUser,
  deleteAuthUser,
  loadRlsEnv,
  newRunId,
  rest,
  schemaReady,
  type RlsEnv,
  type TestUser,
} from "./harness";

const env = loadRlsEnv();
const ready = env !== null && (await schemaReady(env, "visits"));

const PLACE_A = "1100001";
const PLACE_B = "1100002";
const PLACE_C = "1100003";

type VisitRow = { id: string; place_id: string; status: string };

function kstToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** 서버 액션 clearOtherCandidates와 같은 조건 */
function othersFilter(userId: string, keep: string) {
  return `visits?user_id=eq.${userId}&visited_on=eq.${kstToday()}&meal=eq.lunch&status=eq.candidate&place_id=neq.${keep}`;
}

describe.skipIf(!ready)(
  "T11.2 결정 바꾸기와 취소 RLS (본인, 타인, 비로그인)",
  { timeout: 30_000 },
  () => {
    const e = env as RlsEnv;
    const runId = newRunId();
    let a: TestUser;
    let b: TestUser;
    const created: string[] = [];

    async function insert(user: TestUser, place: string) {
      const r = await rest<VisitRow[]>(e, "visits", {
        method: "POST",
        token: user.token,
        body: { place_id: place, meal: "lunch", source: "rec" },
      });
      expect(r.error).toBeNull();
      return r.data?.[0]?.id ?? "";
    }

    async function mine(user: TestUser) {
      const r = await rest<VisitRow[]>(
        e,
        `visits?select=id,place_id,status&user_id=eq.${user.id}&order=place_id`,
        { token: user.token },
      );
      return r.data ?? [];
    }

    beforeAll(async () => {
      a = await createTestUser(e, runId, "a");
      created.push(a.id);
      b = await createTestUser(e, runId, "b");
      created.push(b.id);
    }, 60_000);

    afterAll(async () => {
      await Promise.all(created.map((id) => deleteAuthUser(e, id)));
    }, 60_000);

    it("바꾸기: 본인 답 없는 다른 후보만 지우고, 답한 방문은 남는다", async () => {
      await insert(a, PLACE_A);
      const answered = await insert(a, PLACE_C);
      // 답한 방문(안 갔어요)은 status가 candidate가 아니다
      const upd = await rest(e, `visits?id=eq.${answered}`, {
        method: "PATCH",
        token: a.token,
        body: { status: "not_visited" },
      });
      expect(upd.error).toBeNull();
      await insert(a, PLACE_B);

      const del = await rest<VisitRow[]>(e, othersFilter(a.id, PLACE_B), {
        method: "DELETE",
        token: a.token,
      });
      expect(del.error).toBeNull();
      expect(del.data?.map((r) => r.place_id)).toEqual([PLACE_A]);
      expect((await mine(a)).map((r) => [r.place_id, r.status])).toEqual([
        [PLACE_B, "candidate"],
        [PLACE_C, "not_visited"],
      ]);
    });

    it("타인은 같은 조건으로 A의 후보를 지우지 못한다", async () => {
      const del = await rest<VisitRow[]>(e, othersFilter(a.id, "0"), {
        method: "DELETE",
        token: b.token,
      });
      expect(del.data ?? []).toHaveLength(0);
      expect((await mine(a)).some((r) => r.place_id === PLACE_B)).toBe(true);
    });

    it("비로그인은 지우지 못한다", async () => {
      const del = await rest(e, othersFilter(a.id, "0"), { method: "DELETE" });
      expect(del.error).not.toBeNull();
      expect((await mine(a)).some((r) => r.place_id === PLACE_B)).toBe(true);
    });

    it("취소: 본인은 그 곳 답 없는 후보를 지운다", async () => {
      const del = await rest<VisitRow[]>(
        e,
        `visits?user_id=eq.${a.id}&visited_on=eq.${kstToday()}&meal=eq.lunch&status=eq.candidate&place_id=eq.${PLACE_B}`,
        { method: "DELETE", token: a.token },
      );
      expect(del.data).toHaveLength(1);
      expect((await mine(a)).map((r) => r.place_id)).toEqual([PLACE_C]);
    });
  },
);
