import type { Settings, TrialRecord } from "../types";
import { reminderTimestamp } from "./dates";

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
    const lead = reminderTimestamp(r.convertDate, r.reminderLeadDays);
    if (lead > nowMs) out.push({ name: alarmName(r.id, "lead"), when: lead });
    if (settings.dayOfNudge) {
      const dayOf = reminderTimestamp(r.convertDate, 0);
      if (dayOf > nowMs) out.push({ name: alarmName(r.id, "dayof"), when: dayOf });
    }
  }
  return out;
}
