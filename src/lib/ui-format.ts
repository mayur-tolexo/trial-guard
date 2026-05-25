export function formatCountdown(days: number): string {
  if (days < 0) return "expired";
  if (days === 0) return "charges today";
  if (days === 1) return "charges tomorrow";
  return `charges in ${days} days`;
}
