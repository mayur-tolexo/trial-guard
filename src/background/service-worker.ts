import { getSettings, getTrials } from "../lib/store";
import { planAlarms, parseAlarmName } from "../lib/scheduler";

let rescheduling = false;
let rescheduleQueued = false;

async function rescheduleAll(): Promise<void> {
  if (rescheduling) {
    rescheduleQueued = true;
    return;
  }
  rescheduling = true;
  try {
    await chrome.alarms.clearAll();
    const [trials, settings] = await Promise.all([getTrials(), getSettings()]);
    for (const spec of planAlarms(trials, settings)) {
      chrome.alarms.create(spec.name, { when: spec.when });
    }
  } finally {
    rescheduling = false;
    if (rescheduleQueued) {
      rescheduleQueued = false;
      safeReschedule();
    }
  }
}

function safeReschedule(): void {
  rescheduleAll().catch((e) => console.error("[Trial Guard] reschedule failed", e));
}

chrome.runtime.onInstalled.addListener(safeReschedule);
chrome.runtime.onStartup.addListener(safeReschedule);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.trials || changes.settings)) safeReschedule();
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
