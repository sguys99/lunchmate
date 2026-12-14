// @vitest-environment jsdom
// 👍 뒤 저장 한 탭 (T12.8, FB-09). 보일 때 feedback_save_offered, 저장되면 favorite_added source feedback, 실패는 토스트.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { feedbackCopy } from "@/copy/feedback";
import { placeCopy } from "@/copy/place";

const setFavoriteAction = vi.fn();
const track = vi.fn();
const toast = vi.fn();
vi.mock("@/features/place/actions", () => ({ setFavoriteAction }));
vi.mock("@/lib/analytics/track", () => ({ track }));
vi.mock("@/components/ui/lazy-toaster", () => ({ toast }));

const { SaveOffer } = await import("./save-offer");
const copy = feedbackCopy.band;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

let seq = 0;
function show() {
  seq += 1;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SaveOffer
        visitId={`v${seq}`}
        placeId="123"
        placeUrl="https://place.map.kakao.com/123"
      />
    </QueryClientProvider>,
  );
}

describe("SaveOffer", () => {
  it("보이면 feedback_save_offered {place_id}를 한 번 보낸다", () => {
    show();
    expect(screen.getByText(copy.saveOffer)).toBeTruthy();
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({
      name: "feedback_save_offered",
      properties: { place_id: "123" },
    });
  });

  it("누르면 기존 즐겨찾기 액션으로 저장하고 favorite_added source feedback", async () => {
    setFavoriteAction.mockResolvedValue({ ok: true, on: true });
    show();
    fireEvent.click(screen.getByRole("button", { name: copy.saveOfferLabel }));
    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      copy.saveOfferDone,
    );
    expect(setFavoriteAction).toHaveBeenCalledWith({
      placeId: "123",
      placeUrl: "https://place.map.kakao.com/123",
      on: true,
    });
    expect(track).toHaveBeenLastCalledWith({
      name: "favorite_added",
      properties: { place_id: "123", source: "feedback" },
    });
  });

  it("상한이면 토스트로 알리고 제안을 거둔다", async () => {
    setFavoriteAction.mockResolvedValue({ ok: false, error: "limit" });
    show();
    fireEvent.click(screen.getByRole("button", { name: copy.saveOfferLabel }));
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith(placeCopy.toasts.favoriteLimit),
    );
    expect(screen.queryByText(copy.saveOffer)).toBeNull();
    expect(track).not.toHaveBeenCalledWith(
      expect.objectContaining({ name: "favorite_added" }),
    );
  });

  it("저장 실패면 토스트, 버튼은 다시 누를 수 있게 남는다", async () => {
    setFavoriteAction.mockRejectedValue(new Error("network"));
    show();
    fireEvent.click(screen.getByRole("button", { name: copy.saveOfferLabel }));
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith(placeCopy.toasts.favoriteFailed),
    );
    expect(
      screen.getByRole("button", { name: copy.saveOfferLabel }),
    ).toHaveProperty("ariaDisabled", null);
  });
});
