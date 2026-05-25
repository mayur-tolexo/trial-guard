import type { Settings, TrialRecord } from "../types";

const TRIALS_KEY = "trials";
const SETTINGS_KEY = "settings";
const DEFAULT_SETTINGS: Settings = { reminderLeadDays: 2, dayOfNudge: true };

export async function getTrials(): Promise<TrialRecord[]> {
  const r = await chrome.storage.local.get(TRIALS_KEY);
  return (r[TRIALS_KEY] as TrialRecord[] | undefined) ?? [];
}

export async function saveTrial(rec: TrialRecord): Promise<void> {
  const trials = await getTrials();
  const idx = trials.findIndex((t) => t.id === rec.id);
  if (idx >= 0) trials[idx] = rec;
  else trials.push(rec);
  await chrome.storage.local.set({ [TRIALS_KEY]: trials });
}

export async function updateTrial(id: string, patch: Partial<TrialRecord>): Promise<void> {
  const trials = await getTrials();
  const idx = trials.findIndex((t) => t.id === id);
  if (idx < 0) return;
  trials[idx] = { ...trials[idx], ...patch };
  await chrome.storage.local.set({ [TRIALS_KEY]: trials });
}

export async function deleteTrial(id: string): Promise<void> {
  const trials = (await getTrials()).filter((t) => t.id !== id);
  await chrome.storage.local.set({ [TRIALS_KEY]: trials });
}

export async function getSettings(): Promise<Settings> {
  const r = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...((r[SETTINGS_KEY] as Partial<Settings> | undefined) ?? {}) };
}

export async function saveSettings(s: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: s });
}
