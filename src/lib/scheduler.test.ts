import { describe, it, expect } from "vitest";
import { planAlarms, alarmName, parseAlarmName, CATCHUP_DELAY_MS } from "./scheduler";
import { reminderTimestamp } from "./dates";
import type { Settings, TrialRecord } from "../types";

const settings: Settings = { reminderLeadDays: 2, dayOfNudge: true };

function rec(over: Partial<TrialRecord> = {}): TrialRecord {
  return {
    id: "abc", merchant: "Acme", domain: "acme.com", startDate: "2026-05-25",
    trialLengthDays: 7, convertDate: "2026-06-01", priceAfter: 9.99, currency: "USD",
    status: "active", cancelUrl: null, reminderLeadDays: 2, notes: "", ...over,
  };
}

const now = new Date(2026, 4, 25, 10, 0); // May 25

describe("planAlarms", () => {
  it("creates lead + day-of alarms for an active trial", () => {
    const specs = planAlarms([rec()], settings, now);
    expect(specs.map((s) => s.name).sort()).toEqual(["trial:abc:dayof", "trial:abc:lead"]);
  });
  it("skips non-active trials", () => {
    expect(planAlarms([rec({ status: "kept" })], settings, now)).toEqual([]);
  });
  it("omits day-of when nudge disabled", () => {
    const specs = planAlarms([rec()], { ...settings, dayOfNudge: false }, now);
    expect(specs.map((s) => s.name)).toEqual(["trial:abc:lead"]);
  });
  it("omits alarms for trials past their convert date", () => {
    const past = new Date(2026, 5, 2, 10, 0); // Jun 2, after convert date
    expect(planAlarms([rec()], settings, past)).toEqual([]);
  });
  it("schedules a catch-up lead alarm when the reminder time passed but the trial hasn't converted", () => {
    const afterLead = new Date(2026, 4, 31, 10, 0); // May 31: lead (May 30) passed, convert (Jun 1) still ahead
    const specs = planAlarms([rec()], settings, afterLead);
    const lead = specs.find((s) => s.name === "trial:abc:lead")!;
    expect(lead.when).toBe(afterLead.getTime() + CATCHUP_DELAY_MS);
    const dayof = specs.find((s) => s.name === "trial:abc:dayof")!;
    expect(dayof.when).toBe(reminderTimestamp("2026-06-01", 0));
  });
  it("schedules the lead alarm at the reminder timestamp", () => {
    const specs = planAlarms([rec()], settings, now);
    const lead = specs.find((s) => s.name === "trial:abc:lead")!;
    expect(lead.when).toBe(reminderTimestamp("2026-06-01", 2));
  });
});

describe("alarm name round-trip", () => {
  it("encodes and parses", () => {
    expect(parseAlarmName(alarmName("xyz", "lead"))).toEqual({ id: "xyz", kind: "lead" });
    expect(parseAlarmName("garbage")).toBeNull();
  });
});
