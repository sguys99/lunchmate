// /design-lab/crowd-map/b: 모두의 지도 시안 B (T12.4). 쿼리는 features/design-lab/crowd-map/screen.tsx 머리 주석.
import type { Metadata } from "next";
import { crowdLabCopy } from "@/copy/design-lab-crowd";
import { CrowdB } from "@/features/design-lab/crowd-map/b";
import { MapLabRoute } from "@/features/design-lab/map/route";

export const metadata: Metadata = {
  title: `${crowdLabCopy.metaTitle} ${crowdLabCopy.names.b}`,
};

export default function CrowdMapBPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MapLabRoute searchParams={props.searchParams} Candidate={CrowdB} />;
}
