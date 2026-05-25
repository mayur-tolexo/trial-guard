import { useEffect, useState } from "react";
import type { TrialRecord } from "../types";
import { deleteTrial, getTrials, updateTrial } from "../lib/store";
import { TrialList } from "./TrialList";

export function App() {
  const [trials, setTrials] = useState<TrialRecord[]>([]);

  async function refresh() {
    setTrials(await getTrials());
  }
  useEffect(() => {
    void refresh();
  }, []);

  async function onCancel(id: string) {
    const t = trials.find((x) => x.id === id);
    if (t?.cancelUrl) void chrome.tabs.create({ url: t.cancelUrl });
    await updateTrial(id, { status: "canceled" });
    await refresh();
  }
  async function onKeep(id: string) {
    await updateTrial(id, { status: "kept" });
    await refresh();
  }
  async function onDelete(id: string) {
    await deleteTrial(id);
    await refresh();
  }

  const active = trials.filter((t) => t.status === "active");

  return (
    <div style={{ width: 320, padding: 16, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 16, margin: "0 0 12px" }}>Trial Guard</h1>
      <TrialList trials={active} now={new Date()} onKeep={onKeep} onCancel={onCancel} onDelete={onDelete} />
    </div>
  );
}
