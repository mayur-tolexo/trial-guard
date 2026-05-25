import type { TrialCandidate, TrialRecord } from "../types";
import { computeConvertDate } from "./dates";

const DEFAULT_TRIAL_DAYS = 7;

export function candidateToRecord(
  c: TrialCandidate,
  startISO: string,
  id: string,
  reminderLeadDays: number,
): TrialRecord {
  const trialLengthDays = c.trialLengthDays ?? DEFAULT_TRIAL_DAYS;
  return {
    id,
    merchant: c.merchant,
    domain: c.domain,
    startDate: startISO,
    trialLengthDays,
    convertDate: computeConvertDate(startISO, trialLengthDays),
    priceAfter: c.priceAfter,
    currency: c.currency,
    status: "active",
    cancelUrl: c.cancelUrl,
    reminderLeadDays,
    notes: "",
  };
}
