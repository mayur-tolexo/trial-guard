import { describe, it, expect, beforeEach } from "vitest";
import { detectTrial } from "./detector";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("detectTrial", () => {
  it("returns a rule candidate for a known merchant", () => {
    const c = detectTrial(document, "https://www.netflix.com/signup");
    expect(c?.source).toBe("rule");
    expect(c?.merchant).toBe("Netflix");
    expect(c?.cancelUrl).toMatch(/netflix/);
  });

  it("returns a heuristic candidate for an unknown trial page", () => {
    document.body.innerHTML =
      "<p>Start your 7-day free trial, then $9.99/mo. Cancel anytime.</p>";
    const c = detectTrial(document, "https://acme-app.com/pricing");
    expect(c?.source).toBe("heuristic");
    expect(c?.trialLengthDays).toBe(7);
    expect(c?.priceAfter).toBe(9.99);
    expect(c?.currency).toBe("USD");
    expect(c?.domain).toBe("acme-app.com");
  });

  it("parses rupee pricing", () => {
    document.body.innerHTML =
      "<p>14-day free trial, then ₹499/month. Cancel anytime.</p>";
    const c = detectTrial(document, "https://desi-app.in/join");
    expect(c?.currency).toBe("INR");
    expect(c?.priceAfter).toBe(499);
  });

  it("returns null when no trial signal is present", () => {
    document.body.innerHTML = "<p>Welcome to our homepage.</p>";
    expect(detectTrial(document, "https://acme-app.com")).toBeNull();
  });

  it('does not trigger on "cancel anytime" alone', () => {
    document.body.innerHTML = "<p>You can cancel anytime from your settings.</p>";
    expect(detectTrial(document, "https://acme-app.com")).toBeNull();
  });

  it("parses price after a longer gap of words", () => {
    document.body.innerHTML =
      "<p>Start your 7-day free trial, then you'll be charged $9.99.</p>";
    const c = detectTrial(document, "https://acme-app.com/pricing");
    expect(c?.priceAfter).toBe(9.99);
  });

  it("titlecases a hyphenated domain as the merchant", () => {
    document.body.innerHTML = "<p>7-day free trial, then $5/mo.</p>";
    expect(detectTrial(document, "https://acme-app.com")?.merchant).toBe("Acme app");
  });
});
