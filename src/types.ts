export type TrialStatus = "active" | "kept" | "canceled" | "expired";

export interface TrialRecord {
  id: string;
  merchant: string;
  domain: string;
  startDate: string; // ISO calendar date "YYYY-MM-DD"
  trialLengthDays: number;
  convertDate: string; // ISO calendar date "YYYY-MM-DD"
  priceAfter: number | null;
  currency: string;
  status: TrialStatus;
  cancelUrl: string | null;
  reminderLeadDays: number;
  notes: string;
}

export interface TrialCandidate {
  merchant: string;
  domain: string;
  trialLengthDays: number | null;
  priceAfter: number | null;
  currency: string;
  cancelUrl: string | null;
  source: "rule" | "heuristic";
}

export interface MerchantRule {
  domain: string; // bare domain e.g. "netflix.com"
  merchant: string;
  trialLengthDays: number;
  priceAfter: number | null;
  currency: string;
  cancelUrl: string;
}

export interface Settings {
  reminderLeadDays: number; // default 2
  dayOfNudge: boolean; // default true
}
