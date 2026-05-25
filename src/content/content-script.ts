import { detectTrial } from "../lib/detector";
import { showTrialToast } from "./toast";
import { candidateToRecord } from "../lib/record";
import { getSettings, getTrials, saveTrial } from "../lib/store";
import type { TrialCandidate } from "../types";

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function track(c: TrialCandidate): Promise<void> {
  const existing = await getTrials();
  if (existing.some((t) => t.domain === c.domain && t.status === "active")) return;
  const settings = await getSettings();
  const id = crypto.randomUUID();
  await saveTrial(candidateToRecord(c, todayISO(), id, settings.reminderLeadDays));
}

async function run(): Promise<void> {
  const candidate = detectTrial(document, location.href);
  if (!candidate) return;

  // Don't re-prompt if this domain already has an active tracked trial.
  const trials = await getTrials();
  if (trials.some((t) => t.domain === candidate.domain && t.status === "active")) return;

  showTrialToast(candidate, {
    onConfirm: (c) => {
      track(c).catch((err) => console.error("[Trial Guard] failed to save trial", err));
    },
    onDismiss: () => undefined,
  });
}

// Give dynamic pages a moment to render trial copy before scanning.
if (document.readyState === "complete") {
  setTimeout(() => {
    run().catch((err) => console.error("[Trial Guard]", err));
  }, 1500);
} else {
  window.addEventListener("load", () => {
    setTimeout(() => {
      run().catch((err) => console.error("[Trial Guard]", err));
    }, 1500);
  });
}
