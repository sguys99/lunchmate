// /privacy 개인정보 처리방침 (T4.11, PRD AUTH-02, T10.3 최종본). 검색 색인 허용, 사이트맵에 포함(features/landing/seo.ts).
// 로그인 묶음과 함께 flags.auth가 꺼진 환경에서는 404.
// T12.11: 개정 일정(src/lib/legal-revision.ts)에 따라 날짜로 판을 고른다. 정적 판을 1시간마다 다시 만들어 시행일에 바뀐다.
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { siteCopy } from "@/copy/common";
import { landingOgCopy } from "@/copy/landing-og";
import { privacyDocument } from "@/copy/legal";
import { legalMetaCopy } from "@/copy/legal-meta";
import { LegalDocumentView } from "@/features/auth/legal-document";
import { OG_SIZE } from "@/features/landing/og-art";
import { legalPageMetadata } from "@/features/landing/seo";
import { isEnabled } from "@/lib/flags";
import { kstDateKey } from "@/lib/time";

async function todayPrivacy() {
  "use cache";
  cacheLife("hours");
  return privacyDocument(kstDateKey(new Date()));
}

// 색인 대상(사이트맵, T10.3). canonical, 설명, Open Graph는 공통 함수로(T10.11)
export async function generateMetadata(): Promise<Metadata> {
  const { doc, effective } = await todayPrivacy();
  return legalPageMetadata({
    path: "/privacy",
    title: doc.metaTitle,
    description: legalMetaCopy.legal.privacy(effective),
    siteName: siteCopy.name,
    image: { ...OG_SIZE, alt: landingOgCopy.imageAlt },
  });
}

export default async function Page() {
  if (!isEnabled("auth")) notFound();
  const { doc } = await todayPrivacy();
  return <LegalDocumentView doc={doc} />;
}
