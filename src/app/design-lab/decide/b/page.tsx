// /design-lab/decide/b: 결정 버튼 시안 B (T11.1, D-48)
import type { Metadata } from "next";
import { decideLabCopy } from "@/copy/design-lab-decide";
import { DecideLabRoute } from "@/features/design-lab/decide/route";

export const metadata: Metadata = { title: decideLabCopy.metaTitle };

export default function Page(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <DecideLabRoute variant="b" searchParams={props.searchParams} />;
}
