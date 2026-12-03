// 근처 식당 목록 시안 라우트 (T11.1, D-48). 쿼리 규약은 nearby-shared.tsx parseNearbyParams.
import { Suspense } from "react";
import { DesignScope } from "@/features/design-lab/system/design-scope";
import { NearbyA } from "./nearby/nearby-a";
import { NearbyB } from "./nearby/nearby-b";
import { NearbyC } from "./nearby/nearby-c";
import { parseNearbyParams } from "./nearby-shared";

type SearchParams = Record<string, string | string[] | undefined>;
const VARIANTS = { a: NearbyA, b: NearbyB, c: NearbyC } as const;

async function Screen({
  variant,
  searchParams,
}: {
  variant: keyof typeof VARIANTS;
  searchParams: Promise<SearchParams>;
}) {
  const p = parseNearbyParams(await searchParams);
  const Variant = VARIANTS[variant];
  return (
    <DesignScope className="min-h-dvh flex-1">
      <Variant key={JSON.stringify(p)} state={p.state} record={p.record} />
    </DesignScope>
  );
}

export function NearbyLabRoute(props: {
  variant: keyof typeof VARIANTS;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense>
      <Screen {...props} />
    </Suspense>
  );
}
