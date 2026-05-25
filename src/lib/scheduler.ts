import type { Settings, TrialRecord } from "../types";
import { daysUntil, reminderTimestamp } from "./dates";

export const CATCHUP_DELAY_MS = 60_000;

export interface AlarmSpec {
  name: string;
  when: number; // epoch ms
}

export function alarmName(id: string, kind: "lead" | "dayof"): string {
  return `trial:${id}:${kind}`;
}

export function parseAlarmName(name: string): { id: string; kind: "lead" | "dayof" } | null {
  const m = name.match(/^trial:(.+):(lead|dayof)$/);
  if (!m) return null;
  return { id: m[1], kind: m[2] as "lead" | "dayof" };
}

export function planAlarms(records: TrialRecord[], settings: Settings, now: Date = new Date()): AlarmSpec[] {
  const out: AlarmSpec[] = [];
  const nowMs = now.getTime();
  for (const r of records) {
    if (r.status !== "active") continue;
    // Skip trials already past their convert date — the charge has happened.
    if (daysUntil(r.convertDate, now) < 0) continue;

    // Always ensure a lead reminder exists; if its time already passed (e.g. Chrome
    // was closed when it came due), fire a catch-up shortly after startup.
    const lead = reminderTimestamp(r.convertDate, r.reminderLeadDays);
    out.push({ name: alarmName(r.id, "lead"), when: lead > nowMs ? lead : nowMs + CATCHUP_DELAY_MS });

    // The day-of nudge is only scheduled if it's still in the future.
    if (settings.dayOfNudge) {
      const dayOf = reminderTimestamp(r.convertDate, 0);
      if (dayOf > nowMs) out.push({ name: alarmName(r.id, "dayof"), when: dayOf });
    }
  }
  return out;
}
