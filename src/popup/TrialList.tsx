import type { TrialRecord } from "../types";
import { daysUntil } from "../lib/dates";
import { formatCountdown } from "../lib/ui-format";

interface Props {
  trials: TrialRecord[];
  now: Date;
  onKeep: (id: string) => void;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
}

export function TrialList({ trials, now, onKeep, onCancel, onDelete }: Props) {
  if (trials.length === 0) {
    return <p style={{ color: "#666" }}>No trials tracked yet. Start a free trial and confirm the prompt, or add one manually.</p>;
  }
  const sorted = [...trials].sort((a, b) => a.convertDate.localeCompare(b.convertDate));
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {sorted.map((t) => (
        <li key={t.id} style={{ borderBottom: "1px solid #eee", padding: "10px 0" }}>
          <div style={{ fontWeight: 600 }}>{t.merchant}</div>
          <div style={{ fontSize: 13, color: "#b91c1c" }}>{formatCountdown(daysUntil(t.convertDate, now))}</div>
          {t.priceAfter != null && (
            <div style={{ fontSize: 12, color: "#666" }}>{t.currency} {t.priceAfter}/mo after</div>
          )}
          <div style={{ marginTop: 6, display: "flex", gap: 8 }}>
            <button onClick={() => onCancel(t.id)}>Cancel</button>
            <button onClick={() => onKeep(t.id)}>Keep</button>
            <button onClick={() => onDelete(t.id)}>Delete</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
