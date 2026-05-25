import { describe, it, expect } from "vitest";
import { formatCountdown } from "./ui-format";

describe("formatCountdown", () => {
  it("formats by remaining days", () => {
    expect(formatCountdown(-1)).toBe("expired");
    expect(formatCountdown(0)).toBe("charges today");
    expect(formatCountdown(1)).toBe("charges tomorrow");
    expect(formatCountdown(5)).toBe("charges in 5 days");
  });
});
