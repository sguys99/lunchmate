// @vitest-environment jsdom
// 오늘 탭 처리방침 변경 한 줄 공지 (T12.11): 시행일과 보기 링크, 닫으면 이 기기에서 다시 안 보임.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { legalNoticeCopy } from "@/copy/legal-notice";
import PrivacyNotice, { PRIVACY_NOTICE_CLOSED_KEY } from "./privacy-notice";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("PrivacyNotice", () => {
  it("시행일 한 줄과 처리방침 변경 예정 절 링크", () => {
    render(<PrivacyNotice effective="2026-12-22" />);
    expect(
      screen.getByText(/개인정보 처리방침이 12월 22일부터 바뀝니다\./),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: legalNoticeCopy.view })
        .getAttribute("href"),
    ).toBe("/privacy#changes");
  });

  it("닫으면 사라지고 다시 그려도 안 보인다", () => {
    render(<PrivacyNotice effective="2026-12-22" />);
    fireEvent.click(
      screen.getByRole("button", { name: legalNoticeCopy.close }),
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(window.localStorage.getItem(PRIVACY_NOTICE_CLOSED_KEY)).toBe(
      "2026-12-22",
    );
    cleanup();
    render(<PrivacyNotice effective="2026-12-22" />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("다른 시행일(다음 개정)은 다시 보인다", () => {
    window.localStorage.setItem(PRIVACY_NOTICE_CLOSED_KEY, "2026-12-22");
    render(<PrivacyNotice effective="2027-03-01" />);
    expect(
      screen.getByRole("link", { name: legalNoticeCopy.view }),
    ).toBeTruthy();
  });
});
