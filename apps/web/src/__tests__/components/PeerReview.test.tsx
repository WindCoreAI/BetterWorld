/**
 * Reviewing someone else's evidence.
 *
 * The reviewer has to be able to see what was submitted, and a review needs a
 * verdict and a reason before it can be sent.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewCard } from "../../components/reviews/ReviewCard";
import { ReviewQueue } from "../../components/reviews/ReviewQueue";

const review = {
  evidenceId: "ev-1",
  missionTitle: "Clear the storm drain at Maple Street & 3rd",
  missionDescription: "Clear leaves and litter from the storm drain grate.",
  evidenceType: "photo",
  contentUrl: "https://api.example.org/api/v1/storage/evidence/full.png?exp=1&sig=abc",
  thumbnailUrl: "https://api.example.org/api/v1/storage/evidence/thumb.webp?exp=1&sig=def",
  gpsDistanceMeters: 42,
};

const REASON = "The photo shows the drain grate clear of leaves at the named corner.";

describe("ReviewCard", () => {
  const onVote = vi.fn();

  beforeEach(() => {
    onVote.mockReset();
    onVote.mockResolvedValue(undefined);
  });

  it("shows what was asked and what was submitted, with a way to open the full photo", () => {
    render(<ReviewCard {...review} onVote={onVote} />);

    expect(screen.getByText(review.missionTitle)).toBeTruthy();
    const photo = screen.getByAltText(`Evidence submitted for ${review.missionTitle}`);
    expect(photo.getAttribute("src")).toBe(review.thumbnailUrl); // small rendition in the card
    expect(photo.closest("a")?.getAttribute("href")).toBe(review.contentUrl); // full file on click
    expect(screen.getByText(/about 42 m from the mission location/)).toBeTruthy();
  });

  it("falls back to the full photo when there is no thumbnail", () => {
    render(<ReviewCard {...review} thumbnailUrl={null} onVote={onVote} />);

    expect(screen.getByAltText(`Evidence submitted for ${review.missionTitle}`).getAttribute("src")).toBe(review.contentUrl);
  });

  it("says so when the file cannot be shown, rather than inviting a blind review", () => {
    render(<ReviewCard {...review} thumbnailUrl={null} contentUrl={null} onVote={onVote} />);

    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
  });

  it("cannot be submitted without a verdict and a reason", () => {
    render(<ReviewCard {...review} onVote={onVote} />);
    const submit = screen.getByRole("button", { name: "Submit review" }) as HTMLButtonElement;

    expect(submit.disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "It shows the mission was done" }));
    expect(submit.disabled).toBe(true); // verdict alone is not enough

    fireEvent.change(screen.getByLabelText(/Why\?/), { target: { value: "looks fine" } });
    expect(submit.disabled).toBe(true); // too short to be a reason

    fireEvent.change(screen.getByLabelText(/Why\?/), { target: { value: REASON } });
    expect(submit.disabled).toBe(false);
    expect(onVote).not.toHaveBeenCalled();
  });

  it("sends the verdict, confidence and reason", async () => {
    render(<ReviewCard {...review} onVote={onVote} />);

    fireEvent.click(screen.getByRole("button", { name: "It does not" }));
    fireEvent.change(screen.getByLabelText(/How sure are you/), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText(/Why\?/), { target: { value: `  ${REASON}  ` } });
    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    await waitFor(() => expect(onVote).toHaveBeenCalledWith("ev-1", "reject", 0.6, REASON));
  });

  it("shows why a review was refused", async () => {
    onVote.mockRejectedValue(new Error("Cannot review your own evidence"));
    render(<ReviewCard {...review} onVote={onVote} />);

    fireEvent.click(screen.getByRole("button", { name: "It shows the mission was done" }));
    fireEvent.change(screen.getByLabelText(/Why\?/), { target: { value: REASON } });
    fireEvent.click(screen.getByRole("button", { name: "Submit review" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Cannot review your own evidence");
  });
});

describe("ReviewQueue", () => {
  it("says plainly when nothing is waiting", () => {
    render(<ReviewQueue reviews={[]} onVote={vi.fn()} />);

    expect(screen.getByText("Nothing is waiting for your review")).toBeTruthy();
  });

  it("lists each submission waiting for review", () => {
    render(
      <ReviewQueue
        reviews={[review, { ...review, evidenceId: "ev-2", missionTitle: "Photograph the broken streetlight" }]}
        onVote={vi.fn()}
      />,
    );

    expect(screen.getByText("2 submissions are waiting for your review.")).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });
});
