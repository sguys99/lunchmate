// /design-lab/crowd-map/a: 모두의 지도 시안 A (T12.4). 쿼리는 features/design-lab/crowd-map/screen.tsx 머리 주석.
import type { Metadata } from "next";
import { crowdLabCopy } from "@/copy/design-lab-crowd";
import { CrowdA } from "@/features/design-lab/crowd-map/a";
import { MapLabRoute } from "@/features/design-lab/map/route";

export const metadata: Metadata = {
  title: `${crowdLabCopy.metaTitle} ${crowdLabCopy.names.a}`,
};

export default function CrowdMapAPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MapLabRoute searchParams={props.searchParams} Candidate={CrowdA} />;
}
