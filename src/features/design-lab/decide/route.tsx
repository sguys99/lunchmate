// 결정 버튼 시안 라우트 (T11.1, D-48). 쿼리 규약은 shared.tsx parseDecideParams 머리 주석.
// 쿼리는 요청 시점 값이라 Suspense 안에서 읽는다(cacheComponents). 쿼리가 바뀌면 처음부터 다시 그린다.
import { Suspense } from "react";
import { DesignScope } from "@/features/design-lab/system/design-scope";
import { DecideA } from "./a/decide-a";
import { DecideB } from "./b/decide-b";
import { DecideC } from "./c/decide-c";
import { parseDecideParams } from "./params";

type SearchParams = Record<string, string | string[] | undefined>;
export type DecideVariant = "a" | "b" | "c";

const VARIANTS = { a: DecideA, b: DecideB, c: DecideC } as const;

async function Screen({
  variant,
  searchParams,
}: {
  variant: DecideVariant;
  searchParams: Promise<SearchParams>;
}) {
  const p = parseDecideParams(await searchParams);
  const Variant = VARIANTS[variant];
  return (
    <DesignScope className="min-h-dvh flex-1">
      <Variant key={JSON.stringify(p)} view={p.view} state={p.state} />
    </DesignScope>
  );
}

export function DecideLabRoute(props: {
  variant: DecideVariant;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense>
      <Screen {...props} />
    </Suspense>
  );
}
