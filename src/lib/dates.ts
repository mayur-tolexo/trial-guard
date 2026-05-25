function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toISODate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeConvertDate(startISO: string, trialLengthDays: number): string {
  const dt = parseLocalDate(startISO);
  dt.setDate(dt.getDate() + trialLengthDays);
  return toISODate(dt);
}

export function reminderTimestamp(convertISO: string, leadDays: number): number {
  const dt = parseLocalDate(convertISO);
  dt.setDate(dt.getDate() - leadDays);
  dt.setHours(9, 0, 0, 0);
  return dt.getTime();
}

export function daysUntil(convertISO: string, now: Date = new Date()): number {
  const target = parseLocalDate(convertISO).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}
