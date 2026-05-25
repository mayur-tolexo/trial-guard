import { getSettings, getTrials } from "../lib/store";
import { planAlarms, parseAlarmName } from "../lib/scheduler";

async function rescheduleAll(): Promise<void> {
  await chrome.alarms.clearAll();
  const [trials, settings] = await Promise.all([getTrials(), getSettings()]);
  for (const spec of planAlarms(trials, settings)) {
    chrome.alarms.create(spec.name, { when: spec.when });
  }
}

chrome.runtime.onInstalled.addListener(() => void rescheduleAll());
chrome.runtime.onStartup.addListener(() => void rescheduleAll());

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.trials || changes.settings)) void rescheduleAll();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  const parsed = parseAlarmName(alarm.name);
  if (!parsed) return;
  const trial = (await getTrials()).find((t) => t.id === parsed.id);
  if (!trial || trial.status !== "active") return;

  const when = parsed.kind === "dayof" ? "today" : "soon";
  const message =
    trial.priceAfter != null
      ? `You'll be charged ${trial.currency} ${trial.priceAfter}. Cancel or keep it.`
      : `Cancel or keep it before you're charged.`;

  chrome.notifications.create(alarm.name, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: `${trial.merchant} trial ends ${when}`,
    message,
    priority: 2,
  });
});

chrome.notifications.onClicked.addListener((notifId) => {
  void chrome.action.openPopup?.().catch(() => undefined);
  chrome.notifications.clear(notifId);
});
