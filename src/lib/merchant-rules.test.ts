import { describe, it, expect } from "vitest";
import { findRuleForUrl, MERCHANT_RULES } from "./merchant-rules";

describe("findRuleForUrl", () => {
  it("matches a known merchant by hostname", () => {
    const rule = findRuleForUrl("https://www.netflix.com/signup");
    expect(rule?.merchant).toBe("Netflix");
  });
  it("matches subdomains", () => {
    expect(findRuleForUrl("https://accounts.spotify.com/x")?.merchant).toBe("Spotify");
  });
  it("returns null for unknown sites", () => {
    expect(findRuleForUrl("https://example.com/trial")).toBeNull();
  });
  it("returns null for malformed urls", () => {
    expect(findRuleForUrl("not a url")).toBeNull();
  });
  it("every rule has a cancel url", () => {
    for (const r of MERCHANT_RULES) expect(r.cancelUrl).toMatch(/^https:\/\//);
  });
  it("each cancel url is hosted on the rule's own domain", () => {
    for (const r of MERCHANT_RULES) {
      expect(new URL(r.cancelUrl).hostname.endsWith(r.domain)).toBe(true);
    }
  });
});
