import { describe, it, expect } from "vitest";
import { candidateToRecord } from "./record";
import type { TrialCandidate } from "../types";

const candidate: TrialCandidate = {
  merchant: "Acme", domain: "acme.com", trialLengthDays: 7, priceAfter: 9.99,
  currency: "USD", cancelUrl: null, source: "heuristic",
};

describe("candidateToRecord", () => {
  it("builds an active record with computed convert date", () => {
    const r = candidateToRecord(candidate, "2026-05-25", "id-1", 2);
    expect(r).toMatchObject({
      id: "id-1", merchant: "Acme", domain: "acme.com",
      startDate: "2026-05-25", trialLengthDays: 7, convertDate: "2026-06-01",
      priceAfter: 9.99, currency: "USD", status: "active", reminderLeadDays: 2,
    });
  });
  it("defaults trial length to 7 when unknown", () => {
    const r = candidateToRecord({ ...candidate, trialLengthDays: null }, "2026-05-25", "id-2", 2);
    expect(r.trialLengthDays).toBe(7);
    expect(r.convertDate).toBe("2026-06-01");
  });
});
