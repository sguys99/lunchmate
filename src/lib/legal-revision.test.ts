// 처리방침 개정 일정 (T12.11, PRD 11.5): 날짜 미정이면 꺼짐, 공지 기간에만 오늘 탭 공지, 시행일부터 새 판.
import { describe, expect, it } from "vitest";
import { privacyDocument } from "@/copy/legal";
import { koreanDate } from "@/lib/format/korean-date";
import {
  PRIVACY_EFFECTIVE,
  PRIVACY_NOTICE_FROM,
  privacyPhase,
} from "./legal-revision";

const FROM = "2026-12-15";
const EFF = "2026-12-22";

describe("privacyPhase (오늘 탭 공지는 notice일 때만)", () => {
  it("날짜가 비어 있으면 늘 지금 판이고 공지가 없다", () => {
    for (const today of ["2026-12-14", "2027-06-01"]) {
      expect(privacyPhase(today, null, null)).toBe("current");
      expect(privacyPhase(today, FROM, null)).toBe("current");
      expect(privacyPhase(today, null, EFF)).toBe("current");
    }
  });

  it("공지 시작 전은 지금 판, 시작일부터 시행 전날까지 공지, 시행일부터 새 판", () => {
    expect(privacyPhase("2026-12-14", FROM, EFF)).toBe("current");
    expect(privacyPhase("2026-12-15", FROM, EFF)).toBe("notice");
    expect(privacyPhase("2026-12-21", FROM, EFF)).toBe("notice");
    expect(privacyPhase("2026-12-22", FROM, EFF)).toBe("revised");
    expect(privacyPhase("2027-01-05", FROM, EFF)).toBe("revised");
  });

  it("커밋된 값은 둘 다 채우거나 둘 다 비운다(채우면 시행일 = 공지 시작 + 7일)", () => {
    expect(PRIVACY_NOTICE_FROM === null).toBe(PRIVACY_EFFECTIVE === null);
    if (PRIVACY_NOTICE_FROM && PRIVACY_EFFECTIVE) {
      const days =
        (Date.parse(PRIVACY_EFFECTIVE) - Date.parse(PRIVACY_NOTICE_FROM)) /
        86_400_000;
      expect(days).toBe(7);
    }
  });

  it("날짜 표기", () => {
    expect(koreanDate("2026-12-22")).toBe("12월 22일");
    expect(koreanDate("2027-01-05", true)).toBe("2027년 1월 5일");
  });
});

describe("privacyDocument", () => {
  const text = (today: string) =>
    JSON.stringify(privacyDocument(today, FROM, EFF).doc);

  it("공지 전에는 지금 판 그대로", () => {
    const { doc, effective } = privacyDocument("2026-12-14", FROM, EFF);
    expect(effective).toBe("2026년 11월 16일");
    expect(doc.sections.some((s) => s.id === "changes")).toBe(false);
    expect(text("2026-12-14")).not.toContain("모두의 지도");
  });

  it("공지 기간에는 맨 앞에 변경 예정 절(#changes)과 시행일", () => {
    const { doc, effective } = privacyDocument("2026-12-18", FROM, EFF);
    expect(effective).toBe("2026년 11월 16일");
    expect(doc.sections[0]?.id).toBe("changes");
    expect(doc.sections[0]?.body?.[0]).toContain("2026년 12월 22일부터");
  });

  it("시행일부터 새 판: 목적, 항목, 13장 집계, 반영 시점, 제외 방법, 시행일", () => {
    const { doc, effective } = privacyDocument("2026-12-22", FROM, EFF);
    expect(effective).toBe("2026년 12월 22일");
    expect(doc.updated).toBe("2026년 12월 22일 시행");
    const all = text("2026-12-22");
    for (const part of [
      "3명 이상일 때만",
      "저장, 단골, 이번 주",
      "가입한 지 하루가 지나지 않은 계정",
      "집계 제외를 켠 계정",
      "이용이 정지된 계정",
      "다음 날 숫자부터 반영됩니다",
      "나 탭 설정",
      "모두의 지도 집계 제외 설정,",
      "이 방침은 2026년 12월 22일부터 시행합니다.",
    ])
      expect(all).toContain(part);
    expect(doc.sections.some((s) => s.id === "changes")).toBe(false);
    expect(doc.sections.map((s) => s.heading)).toContain(
      "13. 후기, 메뉴, 모두의 지도 집계",
    );
  });
});
