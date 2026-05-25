import type { TrialCandidate } from "../types";
import { findRuleForUrl } from "./merchant-rules";

const TRIGGER = /(free trial|free for \d+\s*days?|\d+[\s-]*day free trial|\d+[\s-]*day trial)/i;
const LENGTH = /(\d+)[\s-]*day(?:s)?\s*free\s*trial|(\d+)[\s-]*day(?:s)?\s*trial|free for (\d+)\s*days?/i;
const PRICE = /(?:then|after)[^$₹€£]{0,30}([$₹€£])\s?(\d+(?:\.\d{1,2})?)/i;

const CURRENCY: Record<string, string> = { "$": "USD", "₹": "INR", "€": "EUR", "£": "GBP" };

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function detectTrial(doc: Document, url: string): TrialCandidate | null {
  const rule = findRuleForUrl(url);
  if (rule) {
    return {
      merchant: rule.merchant,
      domain: rule.domain,
      trialLengthDays: rule.trialLengthDays,
      priceAfter: rule.priceAfter,
      currency: rule.currency,
      cancelUrl: rule.cancelUrl,
      source: "rule",
    };
  }

  const text = doc.body?.textContent ?? "";
  if (!TRIGGER.test(text)) return null;

  const lenMatch = text.match(LENGTH);
  const trialLengthDays = lenMatch
    ? Number(lenMatch[1] ?? lenMatch[2] ?? lenMatch[3])
    : null;

  const priceMatch = text.match(PRICE);
  const priceAfter = priceMatch ? Number(priceMatch[2]) : null;
  const currency = priceMatch ? CURRENCY[priceMatch[1]] ?? "USD" : "USD";

  const domain = domainOf(url);
  const label = (domain.split(".")[0] || "Unknown").replace(/-/g, " ");
  const merchant = label.charAt(0).toUpperCase() + label.slice(1);

  return { merchant, domain, trialLengthDays, priceAfter, currency, cancelUrl: null, source: "heuristic" };
}
