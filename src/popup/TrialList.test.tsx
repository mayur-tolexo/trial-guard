import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TrialList } from "./TrialList";
import type { TrialRecord } from "../types";

const trials: TrialRecord[] = [
  {
    id: "a", merchant: "Netflix", domain: "netflix.com", startDate: "2026-05-25",
    trialLengthDays: 7, convertDate: "2026-05-30", priceAfter: 15.49, currency: "USD",
    status: "active", cancelUrl: "https://netflix.com/cancelplan", reminderLeadDays: 2, notes: "",
  },
];

describe("TrialList", () => {
  it("renders merchant and countdown", () => {
    render(<TrialList trials={trials} now={new Date(2026, 4, 28)} onKeep={vi.fn()} onCancel={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Netflix")).toBeTruthy();
    expect(screen.getByText(/charges in 2 days/)).toBeTruthy();
  });

  it("fires onCancel with the trial id", () => {
    const onCancel = vi.fn();
    render(<TrialList trials={trials} now={new Date(2026, 4, 28)} onKeep={vi.fn()} onCancel={onCancel} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByText("Cancel"));
    expect(onCancel).toHaveBeenCalledWith("a");
  });

  it("fires onKeep with the trial id", () => {
    const onKeep = vi.fn();
    render(<TrialList trials={trials} now={new Date(2026, 4, 28)} onKeep={onKeep} onCancel={vi.fn()} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByText("Keep"));
    expect(onKeep).toHaveBeenCalledWith("a");
  });

  it("fires onDelete with the trial id", () => {
    const onDelete = vi.fn();
    render(<TrialList trials={trials} now={new Date(2026, 4, 28)} onKeep={vi.fn()} onCancel={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByText("Delete"));
    expect(onDelete).toHaveBeenCalledWith("a");
  });

  it("shows an empty state", () => {
    render(<TrialList trials={[]} now={new Date()} onKeep={vi.fn()} onCancel={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText(/No trials tracked/)).toBeTruthy();
  });
});
