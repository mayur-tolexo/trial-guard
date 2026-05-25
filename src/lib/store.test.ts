import { describe, it, expect } from "vitest";
import { getTrials, saveTrial, updateTrial, deleteTrial, getSettings, saveSettings } from "./store";
import type { TrialRecord } from "../types";

function rec(id: string): TrialRecord {
  return {
    id, merchant: "Acme", domain: "acme.com", startDate: "2026-05-25",
    trialLengthDays: 7, convertDate: "2026-06-01", priceAfter: 9.99, currency: "USD",
    status: "active", cancelUrl: null, reminderLeadDays: 2, notes: "",
  };
}

describe("store trials", () => {
  it("starts empty", async () => {
    expect(await getTrials()).toEqual([]);
  });
  it("saves and upserts by id", async () => {
    await saveTrial(rec("a"));
    await saveTrial({ ...rec("a"), merchant: "Acme Pro" });
    const all = await getTrials();
    expect(all).toHaveLength(1);
    expect(all[0].merchant).toBe("Acme Pro");
  });
  it("updates a patch", async () => {
    await saveTrial(rec("a"));
    await updateTrial("a", { status: "kept" });
    expect((await getTrials())[0].status).toBe("kept");
  });
  it("deletes by id", async () => {
    await saveTrial(rec("a"));
    await deleteTrial("a");
    expect(await getTrials()).toEqual([]);
  });
  it("updateTrial does nothing for an unknown id", async () => {
    await updateTrial("ghost", { status: "kept" });
    expect(await getTrials()).toEqual([]);
  });
});

describe("store settings", () => {
  it("returns defaults when unset", async () => {
    expect(await getSettings()).toEqual({ reminderLeadDays: 2, dayOfNudge: true });
  });
  it("persists overrides merged with defaults", async () => {
    await saveSettings({ reminderLeadDays: 3, dayOfNudge: false });
    expect(await getSettings()).toEqual({ reminderLeadDays: 3, dayOfNudge: false });
  });
});
