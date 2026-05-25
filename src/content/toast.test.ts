import { describe, it, expect, vi, beforeEach } from "vitest";
import { showTrialToast } from "./toast";
import type { TrialCandidate } from "../types";

const candidate: TrialCandidate = {
  merchant: "Acme", domain: "acme.com", trialLengthDays: 7, priceAfter: 9.99,
  currency: "USD", cancelUrl: null, source: "heuristic",
};

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("showTrialToast", () => {
  it("renders a toast with merchant text", () => {
    showTrialToast(candidate, { onConfirm: vi.fn(), onDismiss: vi.fn() });
    const el = document.querySelector('[data-testid="trial-guard-toast"]');
    expect(el?.textContent).toContain("Acme");
    expect(el?.textContent).toContain("7-day");
  });

  it("calls onConfirm with the candidate and removes itself", () => {
    const onConfirm = vi.fn();
    showTrialToast(candidate, { onConfirm, onDismiss: vi.fn() });
    (document.querySelector('[data-testid="tg-confirm"]') as HTMLButtonElement).click();
    expect(onConfirm).toHaveBeenCalledWith(candidate);
    expect(document.querySelector('[data-testid="trial-guard-toast"]')).toBeNull();
  });

  it("calls onDismiss and removes itself", () => {
    const onDismiss = vi.fn();
    showTrialToast(candidate, { onConfirm: vi.fn(), onDismiss });
    (document.querySelector('[data-testid="tg-dismiss"]') as HTMLButtonElement).click();
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-testid="trial-guard-toast"]')).toBeNull();
  });
});
