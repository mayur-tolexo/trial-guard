import { useEffect, useRef, useState } from "react";
import type { Settings } from "../types";
import { getSettings, saveSettings } from "../lib/store";

export function App() {
  const [settings, setSettings] = useState<Settings>({ reminderLeadDays: 2, dayOfNudge: true });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);

  async function persist(next: Settings) {
    setSettings(next);
    await saveSettings(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <div style={{ maxWidth: 480, padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 18 }}>Trial Guard settings</h1>
      <label style={{ display: "block", margin: "16px 0" }}>
        Remind me this many days before a charge:{" "}
        <input
          type="number"
          min={0}
          max={14}
          value={settings.reminderLeadDays}
          onChange={(e) => void persist({ ...settingsRef.current, reminderLeadDays: Number(e.target.value) })}
        />
      </label>
      <label style={{ display: "block", margin: "16px 0" }}>
        <input
          type="checkbox"
          checked={settings.dayOfNudge}
          onChange={(e) => void persist({ ...settingsRef.current, dayOfNudge: e.target.checked })}
        />{" "}
        Also nudge me on the day of the charge
      </label>
      {saved && <p style={{ color: "#16a34a" }}>Saved.</p>}
    </div>
  );
}
