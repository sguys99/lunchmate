"use client";
// 오늘 탭 처리방침 변경 한 줄 공지 (T12.11, T12.1 답 2026-12-14, PRD 11.5). 카드 아래, 공지 기간에만 today-screen이 lazy로 받는다.
// 닫으면 이 기기에 그 시행일을 남겨 다시 보이지 않는다(다음 개정은 시행일이 달라 다시 뜬다). 시행일이 지나면 부르는 쪽이 그리지 않는다.
import { X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { focusRing } from "@/components/ui/interaction";
import { legalNoticeCopy as copy } from "@/copy/legal-notice";
import { koreanDate } from "@/lib/format/korean-date";
import { cn } from "@/lib/utils";

export const PRIVACY_NOTICE_CLOSED_KEY = "lm-privacy-notice-closed";

function readClosed(): string | null {
  try {
    return window.localStorage.getItem(PRIVACY_NOTICE_CLOSED_KEY);
  } catch {
    return null;
  }
}

export default function PrivacyNotice({
  effective,
  className,
}: {
  /** 새 처리방침 시행일 "YYYY-MM-DD" */
  effective: string;
  className?: string;
}) {
  const [closed, setClosed] = useState(() => readClosed() === effective);
  if (closed) return null;
  const close = () => {
    setClosed(true);
    try {
      window.localStorage.setItem(PRIVACY_NOTICE_CLOSED_KEY, effective);
    } catch {}
  };
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <p className="min-w-0 flex-1 type-caption break-keep text-muted-foreground">
        {copy.privacyChange(koreanDate(effective))}{" "}
        <Link
          href="/privacy#changes"
          className={cn(
            "rounded-sm text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground",
            focusRing,
          )}
        >
          {copy.view}
        </Link>
      </p>
      <button
        type="button"
        aria-label={copy.close}
        onClick={close}
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground",
          focusRing,
        )}
      >
        <X aria-hidden className="size-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
