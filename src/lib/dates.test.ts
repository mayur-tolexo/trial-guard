import { describe, it, expect } from "vitest";
import { computeConvertDate, daysUntil, reminderTimestamp } from "./dates";

describe("computeConvertDate", () => {
  it("adds trial days", () => {
    expect(computeConvertDate("2026-05-25", 7)).toBe("2026-06-01");
  });
  it("crosses month boundaries", () => {
    expect(computeConvertDate("2026-01-30", 3)).toBe("2026-02-02");
  });
});

describe("daysUntil", () => {
  it("counts whole days from a fixed now", () => {
    expect(daysUntil("2026-05-28", new Date(2026, 4, 25, 14, 0))).toBe(3);
    expect(daysUntil("2026-05-25", new Date(2026, 4, 25, 23, 0))).toBe(0);
    expect(daysUntil("2026-05-24", new Date(2026, 4, 25, 1, 0))).toBe(-1);
  });
});

describe("reminderTimestamp", () => {
  it("is 9am local, leadDays before convert date", () => {
    const ts = reminderTimestamp("2026-06-01", 2);
    const d = new Date(ts);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(4); // May
    expect(d.getDate()).toBe(30);
    expect(d.getHours()).toBe(9);
  });
});
