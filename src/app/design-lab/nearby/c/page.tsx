// /design-lab/nearby/c: 근처 식당 목록 시안 C (T11.1, D-48)
import type { Metadata } from "next";
import { decideLabCopy } from "@/copy/design-lab-decide";
import { NearbyLabRoute } from "@/features/design-lab/decide/nearby-route";

export const metadata: Metadata = { title: decideLabCopy.nearbyMetaTitle };

export default function Page(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <NearbyLabRoute variant="c" searchParams={props.searchParams} />;
}
