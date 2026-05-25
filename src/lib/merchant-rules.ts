import type { MerchantRule } from "../types";

// Seed set for v1. Expand toward ~50 top trial offenders over time.
export const MERCHANT_RULES: MerchantRule[] = [
  { domain: "netflix.com", merchant: "Netflix", trialLengthDays: 30, priceAfter: 15.49, currency: "USD", cancelUrl: "https://www.netflix.com/cancelplan" },
  { domain: "spotify.com", merchant: "Spotify", trialLengthDays: 30, priceAfter: 11.99, currency: "USD", cancelUrl: "https://www.spotify.com/account/subscription/" },
  { domain: "notion.so", merchant: "Notion", trialLengthDays: 7, priceAfter: 10, currency: "USD", cancelUrl: "https://www.notion.so/my-account" },
  { domain: "youtube.com", merchant: "YouTube Premium", trialLengthDays: 30, priceAfter: 13.99, currency: "USD", cancelUrl: "https://www.youtube.com/paid_memberships" },
  { domain: "audible.com", merchant: "Audible", trialLengthDays: 30, priceAfter: 14.95, currency: "USD", cancelUrl: "https://www.audible.com/account/membership" },
  { domain: "adobe.com", merchant: "Adobe Creative Cloud", trialLengthDays: 7, priceAfter: 59.99, currency: "USD", cancelUrl: "https://account.adobe.com/plans" },
];

export function findRuleForUrl(url: string): MerchantRule | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return MERCHANT_RULES.find((r) => host === r.domain || host.endsWith("." + r.domain)) ?? null;
}
