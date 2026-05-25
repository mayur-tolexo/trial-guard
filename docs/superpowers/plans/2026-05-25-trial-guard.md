# Trial Guard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Manifest V3 Chrome extension that detects free-trial signups, logs them on user confirmation, and notifies the user before the trial converts to a charge — fully local, no backend.

**Architecture:** Pure logic modules (`dates`, `merchant-rules`, `detector`, `store`, `scheduler`, `record`, `ui-format`) are framework-free and unit-tested with Vitest. A content script wires the detector to a lightweight injected toast. A service worker turns stored trials into `chrome.alarms` and fires `chrome.notifications`. React powers the popup and options pages. Nothing leaves the device.

**Tech Stack:** Manifest V3 · TypeScript · Vite + @crxjs/vite-plugin (extension build) · React (popup/options) · Vitest + jsdom (tests). Test config (`vitest.config.ts`) is kept separate from the extension build config (`vite.config.ts`) so tests never depend on the CRXJS build.

**Spec:** `docs/superpowers/specs/2026-05-25-trial-guard-design.md`

**Note on a deliberate spec simplification:** the spec's confirm toast lists "Yes / Edit / Dismiss". To keep the injected content-script UI minimal, the toast offers **Track it / Dismiss** only; all field editing happens in the popup after the trial is saved. This is an intentional YAGNI call.

---

## File Structure

```
trial-guard/
  package.json
  tsconfig.json
  vitest.config.ts            # test config (jsdom + chrome mock)
  vite.config.ts              # extension build (CRXJS) — Task 14
  manifest.config.ts          # MV3 manifest — Task 14
  tests/
    setup.ts                  # in-memory chrome.* mock
    smoke.test.ts
  src/
    types.ts                  # shared types
    lib/
      dates.ts                # convert-date + reminder math
      merchant-rules.ts       # curated merchant table + lookup
      detector.ts             # rule + heuristic candidate extraction
      store.ts                # chrome.storage.local CRUD
      scheduler.ts            # records -> alarm specs (pure)
      record.ts               # candidate -> TrialRecord (pure)
      ui-format.ts            # countdown formatting
    background/
      service-worker.ts       # alarms + notifications wiring
    content/
      content-script.ts       # detector + toast + save wiring
      toast.ts                # injected confirm UI
    popup/
      index.html
      main.tsx
      App.tsx
      TrialList.tsx           # presentational, tested
    options/
      index.html
      main.tsx
      App.tsx
  icons/ (icon16.png, icon48.png, icon128.png)
```

---

## Task 1: Project scaffold + test harness

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `tests/setup.ts`, `tests/smoke.test.ts`, `src/types.ts`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "trial-guard",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@crxjs/vite-plugin": "^2.0.0-beta.23",
    "@testing-library/dom": "^10.4.0",
    "@testing-library/react": "^16.0.1",
    "@types/chrome": "^0.0.270",
    "@types/react": "^18.3.5",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.1",
    "jsdom": "^25.0.0",
    "typescript": "^5.5.4",
    "vite": "^5.4.2",
    "vitest": "^2.0.5"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "types": ["chrome", "vitest/globals"]
  },
  "include": ["src", "tests", "manifest.config.ts", "vite.config.ts", "vitest.config.ts"]
}
```

- [ ] **Step 3: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
  },
});
```

- [ ] **Step 4: Create `tests/setup.ts` (in-memory chrome mock)**

```ts
import { vi, beforeEach } from "vitest";

const store: Record<string, unknown> = {};

(globalThis as unknown as { chrome: unknown }).chrome = {
  storage: {
    local: {
      get: vi.fn(async (key?: string | string[]) => {
        if (key == null) return { ...store };
        const keys = Array.isArray(key) ? key : [key];
        const out: Record<string, unknown> = {};
        for (const k of keys) if (k in store) out[k] = store[k];
        return out;
      }),
      set: vi.fn(async (obj: Record<string, unknown>) => {
        Object.assign(store, obj);
      }),
      clear: vi.fn(async () => {
        for (const k of Object.keys(store)) delete store[k];
      }),
    },
    onChanged: { addListener: vi.fn() },
  },
  alarms: {
    create: vi.fn(),
    clearAll: vi.fn(async () => true),
    onAlarm: { addListener: vi.fn() },
  },
  notifications: {
    create: vi.fn(),
    clear: vi.fn(),
    onClicked: { addListener: vi.fn() },
  },
  runtime: {
    onInstalled: { addListener: vi.fn() },
    onStartup: { addListener: vi.fn() },
  },
  action: { openPopup: vi.fn(async () => undefined) },
};

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
});
```

- [ ] **Step 5: Create `src/types.ts`**

```ts
export type TrialStatus = "active" | "kept" | "canceled" | "expired";

export interface TrialRecord {
  id: string;
  merchant: string;
  domain: string;
  startDate: string; // ISO calendar date "YYYY-MM-DD"
  trialLengthDays: number;
  convertDate: string; // ISO calendar date "YYYY-MM-DD"
  priceAfter: number | null;
  currency: string;
  status: TrialStatus;
  cancelUrl: string | null;
  reminderLeadDays: number;
  notes: string;
}

export interface TrialCandidate {
  merchant: string;
  domain: string;
  trialLengthDays: number | null;
  priceAfter: number | null;
  currency: string;
  cancelUrl: string | null;
  source: "rule" | "heuristic";
}

export interface MerchantRule {
  domain: string; // bare domain e.g. "netflix.com"
  merchant: string;
  trialLengthDays: number;
  priceAfter: number | null;
  currency: string;
  cancelUrl: string;
}

export interface Settings {
  reminderLeadDays: number; // default 2
  dayOfNudge: boolean; // default true
}
```

- [ ] **Step 6: Create `tests/smoke.test.ts`**

```ts
import { describe, it, expect } from "vitest";

describe("chrome mock", () => {
  it("round-trips storage.local", async () => {
    await chrome.storage.local.set({ hello: "world" });
    const got = await chrome.storage.local.get("hello");
    expect(got.hello).toBe("world");
  });
});
```

- [ ] **Step 7: Install and run smoke test**

Run: `npm install && npx vitest run tests/smoke.test.ts`
Expected: 1 passing test.

- [ ] **Step 8: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts tests/ src/types.ts
git commit -m "chore: scaffold project, test harness, and shared types"
```

---

## Task 2: Date math (`lib/dates.ts`)

**Files:**
- Create: `src/lib/dates.ts`, `src/lib/dates.test.ts`

- [ ] **Step 1: Write failing test `src/lib/dates.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { computeConvertDate, daysUntil, reminderTimestamp } from "./dates";

describe("computeConvertDate", () => {
  it("adds trial days", () => {
    expect(computeConvertDate("2026-05-25", 7)).toBe("2026-06-01");
  });
  it("crosses month boundaries", () => {
    expect(computeConvertDate("2026-01-30", 3)).toBe("2026-02-02");
  });
});

describe("daysUntil", () => {
  it("counts whole days from a fixed now", () => {
    expect(daysUntil("2026-05-28", new Date(2026, 4, 25, 14, 0))).toBe(3);
    expect(daysUntil("2026-05-25", new Date(2026, 4, 25, 23, 0))).toBe(0);
    expect(daysUntil("2026-05-24", new Date(2026, 4, 25, 1, 0))).toBe(-1);
  });
});

describe("reminderTimestamp", () => {
  it("is 9am local, leadDays before convert date", () => {
    const ts = reminderTimestamp("2026-06-01", 2);
    const d = new Date(ts);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(4); // May
    expect(d.getDate()).toBe(30);
    expect(d.getHours()).toBe(9);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/dates.test.ts`
Expected: FAIL — module `./dates` not found.

- [ ] **Step 3: Implement `src/lib/dates.ts`**

```ts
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
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/dates.test.ts`
Expected: PASS (all 3 describes green).

- [ ] **Step 5: Commit**

```bash
git add src/lib/dates.ts src/lib/dates.test.ts
git commit -m "feat: add date math for convert dates and reminders"
```

---

## Task 3: Merchant rules (`lib/merchant-rules.ts`)

**Files:**
- Create: `src/lib/merchant-rules.ts`, `src/lib/merchant-rules.test.ts`

- [ ] **Step 1: Write failing test `src/lib/merchant-rules.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { findRuleForUrl, MERCHANT_RULES } from "./merchant-rules";

describe("findRuleForUrl", () => {
  it("matches a known merchant by hostname", () => {
    const rule = findRuleForUrl("https://www.netflix.com/signup");
    expect(rule?.merchant).toBe("Netflix");
  });
  it("matches subdomains", () => {
    expect(findRuleForUrl("https://accounts.spotify.com/x")?.merchant).toBe("Spotify");
  });
  it("returns null for unknown sites", () => {
    expect(findRuleForUrl("https://example.com/trial")).toBeNull();
  });
  it("returns null for malformed urls", () => {
    expect(findRuleForUrl("not a url")).toBeNull();
  });
  it("every rule has a cancel url", () => {
    for (const r of MERCHANT_RULES) expect(r.cancelUrl).toMatch(/^https:\/\//);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/merchant-rules.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/merchant-rules.ts`**

```ts
import type { MerchantRule } from "../types";

// Seed set for v1. Expand toward ~50 top trial offenders over time.
export const MERCHANT_RULES: MerchantRule[] = [
  { domain: "netflix.com", merchant: "Netflix", trialLengthDays: 30, priceAfter: 15.49, currency: "USD", cancelUrl: "https://www.netflix.com/cancelplan" },
  { domain: "spotify.com", merchant: "Spotify", trialLengthDays: 30, priceAfter: 11.99, currency: "USD", cancelUrl: "https://www.spotify.com/account/subscription/" },
  { domain: "notion.so", merchant: "Notion", trialLengthDays: 7, priceAfter: 10, currency: "USD", cancelUrl: "https://www.notion.so/my-account" },
  { domain: "youtube.com", merchant: "YouTube Premium", trialLengthDays: 30, priceAfter: 13.99, currency: "USD", cancelUrl: "https://www.youtube.com/paid_memberships" },
  { domain: "audible.com", merchant: "Audible", trialLengthDays: 30, priceAfter: 14.95, currency: "USD", cancelUrl: "https://www.audible.com/account/membership" },
  { domain: "adobe.com", merchant: "Adobe Creative Cloud", trialLengthDays: 7, priceAfter: 59.99, currency: "USD", cancelUrl: "https://account.adobe.com/plans" },
];

export function findRuleForUrl(url: string): MerchantRule | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return MERCHANT_RULES.find((r) => host === r.domain || host.endsWith("." + r.domain)) ?? null;
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/merchant-rules.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/merchant-rules.ts src/lib/merchant-rules.test.ts
git commit -m "feat: add curated merchant rules and url lookup"
```

---

## Task 4: Trial detector (`lib/detector.ts`)

**Files:**
- Create: `src/lib/detector.ts`, `src/lib/detector.test.ts`

> Note: jsdom does not implement `innerText`; the detector reads `textContent`. Tests put trigger phrases in a single element so spacing is preserved.

- [ ] **Step 1: Write failing test `src/lib/detector.test.ts`**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { detectTrial } from "./detector";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("detectTrial", () => {
  it("returns a rule candidate for a known merchant", () => {
    const c = detectTrial(document, "https://www.netflix.com/signup");
    expect(c?.source).toBe("rule");
    expect(c?.merchant).toBe("Netflix");
    expect(c?.cancelUrl).toMatch(/netflix/);
  });

  it("returns a heuristic candidate for an unknown trial page", () => {
    document.body.innerHTML =
      "<p>Start your 7-day free trial, then $9.99/mo. Cancel anytime.</p>";
    const c = detectTrial(document, "https://acme-app.com/pricing");
    expect(c?.source).toBe("heuristic");
    expect(c?.trialLengthDays).toBe(7);
    expect(c?.priceAfter).toBe(9.99);
    expect(c?.currency).toBe("USD");
    expect(c?.domain).toBe("acme-app.com");
  });

  it("parses rupee pricing", () => {
    document.body.innerHTML =
      "<p>14-day free trial, then ₹499/month. Cancel anytime.</p>";
    const c = detectTrial(document, "https://desi-app.in/join");
    expect(c?.currency).toBe("INR");
    expect(c?.priceAfter).toBe(499);
  });

  it("returns null when no trial signal is present", () => {
    document.body.innerHTML = "<p>Welcome to our homepage.</p>";
    expect(detectTrial(document, "https://acme-app.com")).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/detector.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/detector.ts`**

```ts
import type { TrialCandidate } from "../types";
import { findRuleForUrl } from "./merchant-rules";

const TRIGGER = /(free trial|cancel anytime|free for \d+\s*days?|\d+[\s-]*day free trial)/i;
const LENGTH = /(\d+)[\s-]*day(?:s)?\s*free\s*trial|(\d+)[\s-]*day(?:s)?\s*trial|free for (\d+)\s*days?/i;
const PRICE = /(?:then|after)[^$₹€£]{0,15}([$₹€£])\s?(\d+(?:\.\d{1,2})?)/i;

const CURRENCY: Record<string, string> = { "$": "USD", "₹": "INR", "€": "EUR", "£": "GBP" };

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function detectTrial(doc: Document, url: string): TrialCandidate | null {
  const rule = findRuleForUrl(url);
  if (rule) {
    return {
      merchant: rule.merchant,
      domain: rule.domain,
      trialLengthDays: rule.trialLengthDays,
      priceAfter: rule.priceAfter,
      currency: rule.currency,
      cancelUrl: rule.cancelUrl,
      source: "rule",
    };
  }

  const text = doc.body?.textContent ?? "";
  if (!TRIGGER.test(text)) return null;

  const lenMatch = text.match(LENGTH);
  const trialLengthDays = lenMatch
    ? Number(lenMatch[1] ?? lenMatch[2] ?? lenMatch[3])
    : null;

  const priceMatch = text.match(PRICE);
  const priceAfter = priceMatch ? Number(priceMatch[2]) : null;
  const currency = priceMatch ? CURRENCY[priceMatch[1]] ?? "USD" : "USD";

  const domain = domainOf(url);
  const label = domain.split(".")[0] || "Unknown";
  const merchant = label.charAt(0).toUpperCase() + label.slice(1);

  return { merchant, domain, trialLengthDays, priceAfter, currency, cancelUrl: null, source: "heuristic" };
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/detector.test.ts`
Expected: PASS (all 4 cases).

- [ ] **Step 5: Commit**

```bash
git add src/lib/detector.ts src/lib/detector.test.ts
git commit -m "feat: add rule + heuristic trial detector"
```

---

## Task 5: Storage layer (`lib/store.ts`)

**Files:**
- Create: `src/lib/store.ts`, `src/lib/store.test.ts`

- [ ] **Step 1: Write failing test `src/lib/store.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { getTrials, saveTrial, updateTrial, deleteTrial, getSettings, saveSettings } from "./store";
import type { TrialRecord } from "../types";

function rec(id: string): TrialRecord {
  return {
    id, merchant: "Acme", domain: "acme.com", startDate: "2026-05-25",
    trialLengthDays: 7, convertDate: "2026-06-01", priceAfter: 9.99, currency: "USD",
    status: "active", cancelUrl: null, reminderLeadDays: 2, notes: "",
  };
}

describe("store trials", () => {
  it("starts empty", async () => {
    expect(await getTrials()).toEqual([]);
  });
  it("saves and upserts by id", async () => {
    await saveTrial(rec("a"));
    await saveTrial({ ...rec("a"), merchant: "Acme Pro" });
    const all = await getTrials();
    expect(all).toHaveLength(1);
    expect(all[0].merchant).toBe("Acme Pro");
  });
  it("updates a patch", async () => {
    await saveTrial(rec("a"));
    await updateTrial("a", { status: "kept" });
    expect((await getTrials())[0].status).toBe("kept");
  });
  it("deletes by id", async () => {
    await saveTrial(rec("a"));
    await deleteTrial("a");
    expect(await getTrials()).toEqual([]);
  });
});

describe("store settings", () => {
  it("returns defaults when unset", async () => {
    expect(await getSettings()).toEqual({ reminderLeadDays: 2, dayOfNudge: true });
  });
  it("persists overrides merged with defaults", async () => {
    await saveSettings({ reminderLeadDays: 3, dayOfNudge: false });
    expect(await getSettings()).toEqual({ reminderLeadDays: 3, dayOfNudge: false });
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/store.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/store.ts`**

```ts
import type { Settings, TrialRecord } from "../types";

const TRIALS_KEY = "trials";
const SETTINGS_KEY = "settings";
const DEFAULT_SETTINGS: Settings = { reminderLeadDays: 2, dayOfNudge: true };

export async function getTrials(): Promise<TrialRecord[]> {
  const r = await chrome.storage.local.get(TRIALS_KEY);
  return (r[TRIALS_KEY] as TrialRecord[] | undefined) ?? [];
}

export async function saveTrial(rec: TrialRecord): Promise<void> {
  const trials = await getTrials();
  const idx = trials.findIndex((t) => t.id === rec.id);
  if (idx >= 0) trials[idx] = rec;
  else trials.push(rec);
  await chrome.storage.local.set({ [TRIALS_KEY]: trials });
}

export async function updateTrial(id: string, patch: Partial<TrialRecord>): Promise<void> {
  const trials = await getTrials();
  const idx = trials.findIndex((t) => t.id === id);
  if (idx < 0) return;
  trials[idx] = { ...trials[idx], ...patch };
  await chrome.storage.local.set({ [TRIALS_KEY]: trials });
}

export async function deleteTrial(id: string): Promise<void> {
  const trials = (await getTrials()).filter((t) => t.id !== id);
  await chrome.storage.local.set({ [TRIALS_KEY]: trials });
}

export async function getSettings(): Promise<Settings> {
  const r = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...((r[SETTINGS_KEY] as Partial<Settings> | undefined) ?? {}) };
}

export async function saveSettings(s: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: s });
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/store.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/store.ts src/lib/store.test.ts
git commit -m "feat: add local storage layer for trials and settings"
```

---

## Task 6: Alarm scheduler (`lib/scheduler.ts`)

**Files:**
- Create: `src/lib/scheduler.ts`, `src/lib/scheduler.test.ts`

- [ ] **Step 1: Write failing test `src/lib/scheduler.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { planAlarms, alarmName, parseAlarmName } from "./scheduler";
import type { Settings, TrialRecord } from "../types";

const settings: Settings = { reminderLeadDays: 2, dayOfNudge: true };

function rec(over: Partial<TrialRecord> = {}): TrialRecord {
  return {
    id: "abc", merchant: "Acme", domain: "acme.com", startDate: "2026-05-25",
    trialLengthDays: 7, convertDate: "2026-06-01", priceAfter: 9.99, currency: "USD",
    status: "active", cancelUrl: null, reminderLeadDays: 2, notes: "", ...over,
  };
}

const now = new Date(2026, 4, 25, 10, 0); // May 25

describe("planAlarms", () => {
  it("creates lead + day-of alarms for an active trial", () => {
    const specs = planAlarms([rec()], settings, now);
    expect(specs.map((s) => s.name).sort()).toEqual(["trial:abc:dayof", "trial:abc:lead"]);
  });
  it("skips non-active trials", () => {
    expect(planAlarms([rec({ status: "kept" })], settings, now)).toEqual([]);
  });
  it("omits day-of when nudge disabled", () => {
    const specs = planAlarms([rec()], { ...settings, dayOfNudge: false }, now);
    expect(specs.map((s) => s.name)).toEqual(["trial:abc:lead"]);
  });
  it("omits alarms already in the past", () => {
    const past = new Date(2026, 5, 2, 10, 0); // Jun 2, after convert date
    expect(planAlarms([rec()], settings, past)).toEqual([]);
  });
});

describe("alarm name round-trip", () => {
  it("encodes and parses", () => {
    expect(parseAlarmName(alarmName("xyz", "lead"))).toEqual({ id: "xyz", kind: "lead" });
    expect(parseAlarmName("garbage")).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/scheduler.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/scheduler.ts`**

```ts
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
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/scheduler.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scheduler.ts src/lib/scheduler.test.ts
git commit -m "feat: add pure alarm planning logic"
```

---

## Task 7: Candidate-to-record builder (`lib/record.ts`)

**Files:**
- Create: `src/lib/record.ts`, `src/lib/record.test.ts`

- [ ] **Step 1: Write failing test `src/lib/record.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { candidateToRecord } from "./record";
import type { TrialCandidate } from "../types";

const candidate: TrialCandidate = {
  merchant: "Acme", domain: "acme.com", trialLengthDays: 7, priceAfter: 9.99,
  currency: "USD", cancelUrl: null, source: "heuristic",
};

describe("candidateToRecord", () => {
  it("builds an active record with computed convert date", () => {
    const r = candidateToRecord(candidate, "2026-05-25", "id-1", 2);
    expect(r).toMatchObject({
      id: "id-1", merchant: "Acme", domain: "acme.com",
      startDate: "2026-05-25", trialLengthDays: 7, convertDate: "2026-06-01",
      priceAfter: 9.99, currency: "USD", status: "active", reminderLeadDays: 2,
    });
  });
  it("defaults trial length to 7 when unknown", () => {
    const r = candidateToRecord({ ...candidate, trialLengthDays: null }, "2026-05-25", "id-2", 2);
    expect(r.trialLengthDays).toBe(7);
    expect(r.convertDate).toBe("2026-06-01");
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/record.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/record.ts`**

```ts
import type { TrialCandidate, TrialRecord } from "../types";
import { computeConvertDate } from "./dates";

const DEFAULT_TRIAL_DAYS = 7;

export function candidateToRecord(
  c: TrialCandidate,
  startISO: string,
  id: string,
  reminderLeadDays: number,
): TrialRecord {
  const trialLengthDays = c.trialLengthDays ?? DEFAULT_TRIAL_DAYS;
  return {
    id,
    merchant: c.merchant,
    domain: c.domain,
    startDate: startISO,
    trialLengthDays,
    convertDate: computeConvertDate(startISO, trialLengthDays),
    priceAfter: c.priceAfter,
    currency: c.currency,
    status: "active",
    cancelUrl: c.cancelUrl,
    reminderLeadDays,
    notes: "",
  };
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/record.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/record.ts src/lib/record.test.ts
git commit -m "feat: add candidate-to-record builder"
```

---

## Task 8: Countdown formatting (`lib/ui-format.ts`)

**Files:**
- Create: `src/lib/ui-format.ts`, `src/lib/ui-format.test.ts`

- [ ] **Step 1: Write failing test `src/lib/ui-format.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { formatCountdown } from "./ui-format";

describe("formatCountdown", () => {
  it("formats by remaining days", () => {
    expect(formatCountdown(-1)).toBe("expired");
    expect(formatCountdown(0)).toBe("charges today");
    expect(formatCountdown(1)).toBe("charges tomorrow");
    expect(formatCountdown(5)).toBe("charges in 5 days");
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/ui-format.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/lib/ui-format.ts`**

```ts
export function formatCountdown(days: number): string {
  if (days < 0) return "expired";
  if (days === 0) return "charges today";
  if (days === 1) return "charges tomorrow";
  return `charges in ${days} days`;
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/ui-format.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ui-format.ts src/lib/ui-format.test.ts
git commit -m "feat: add countdown formatting helper"
```

---

## Task 9: Confirm toast (`content/toast.ts`)

**Files:**
- Create: `src/content/toast.ts`, `src/content/toast.test.ts`

- [ ] **Step 1: Write failing test `src/content/toast.test.ts`**

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { showTrialToast } from "./toast";
import type { TrialCandidate } from "../types";

const candidate: TrialCandidate = {
  merchant: "Acme", domain: "acme.com", trialLengthDays: 7, priceAfter: 9.99,
  currency: "USD", cancelUrl: null, source: "heuristic",
};

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("showTrialToast", () => {
  it("renders a toast with merchant text", () => {
    showTrialToast(candidate, { onConfirm: vi.fn(), onDismiss: vi.fn() });
    const el = document.querySelector('[data-testid="trial-guard-toast"]');
    expect(el?.textContent).toContain("Acme");
    expect(el?.textContent).toContain("7-day");
  });

  it("calls onConfirm with the candidate and removes itself", () => {
    const onConfirm = vi.fn();
    showTrialToast(candidate, { onConfirm, onDismiss: vi.fn() });
    (document.querySelector('[data-testid="tg-confirm"]') as HTMLButtonElement).click();
    expect(onConfirm).toHaveBeenCalledWith(candidate);
    expect(document.querySelector('[data-testid="trial-guard-toast"]')).toBeNull();
  });

  it("calls onDismiss and removes itself", () => {
    const onDismiss = vi.fn();
    showTrialToast(candidate, { onConfirm: vi.fn(), onDismiss });
    (document.querySelector('[data-testid="tg-dismiss"]') as HTMLButtonElement).click();
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-testid="trial-guard-toast"]')).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/content/toast.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/content/toast.ts`**

```ts
import type { TrialCandidate } from "../types";

export interface ToastCallbacks {
  onConfirm: (c: TrialCandidate) => void;
  onDismiss: () => void;
}

export function showTrialToast(
  c: TrialCandidate,
  cb: ToastCallbacks,
  root: Document = document,
): HTMLElement {
  const host = root.createElement("div");
  host.setAttribute("data-testid", "trial-guard-toast");
  host.style.cssText =
    "position:fixed;bottom:20px;right:20px;z-index:2147483647;background:#111;color:#fff;" +
    "padding:16px;border-radius:12px;font-family:system-ui,sans-serif;font-size:14px;" +
    "max-width:320px;box-shadow:0 8px 24px rgba(0,0,0,.35)";

  const len = c.trialLengthDays != null ? ` · ${c.trialLengthDays}-day trial` : "";
  const price = c.priceAfter != null ? ` · ${c.currency} ${c.priceAfter}/mo after` : "";

  const title = root.createElement("div");
  title.textContent = `Track this trial? ${c.merchant}${len}${price}`;
  title.style.marginBottom = "12px";

  const confirm = root.createElement("button");
  confirm.setAttribute("data-testid", "tg-confirm");
  confirm.textContent = "Track it";
  confirm.style.cssText = "background:#22c55e;color:#06210f;border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:600";

  const dismiss = root.createElement("button");
  dismiss.setAttribute("data-testid", "tg-dismiss");
  dismiss.textContent = "Dismiss";
  dismiss.style.cssText = "background:transparent;color:#aaa;border:0;margin-left:8px;cursor:pointer";

  confirm.onclick = () => {
    cb.onConfirm(c);
    host.remove();
  };
  dismiss.onclick = () => {
    cb.onDismiss();
    host.remove();
  };

  host.append(title, confirm, dismiss);
  root.body.appendChild(host);
  return host;
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/content/toast.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/content/toast.ts src/content/toast.test.ts
git commit -m "feat: add injected confirm toast"
```

---

## Task 10: Service worker (`background/service-worker.ts`)

**Files:**
- Create: `src/background/service-worker.ts`

> Glue around tested logic (`planAlarms`, `parseAlarmName`, `store`). Verified manually in Task 15; no unit test (it only wires chrome event listeners).

- [ ] **Step 1: Implement `src/background/service-worker.ts`**

```ts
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
```

- [ ] **Step 2: Type-check it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/background/service-worker.ts
git commit -m "feat: add service worker for alarms and notifications"
```

---

## Task 11: Content script wiring (`content/content-script.ts`)

**Files:**
- Create: `src/content/content-script.ts`

> Glue around the tested `detector`, `toast`, `record`, and `store`. Verified manually in Task 15.

- [ ] **Step 1: Implement `src/content/content-script.ts`**

```ts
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
    onConfirm: (c) => void track(c),
    onDismiss: () => undefined,
  });
}

// Give dynamic pages a moment to render trial copy before scanning.
if (document.readyState === "complete") setTimeout(() => void run(), 1500);
else window.addEventListener("load", () => setTimeout(() => void run(), 1500));
```

- [ ] **Step 2: Type-check it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/content/content-script.ts
git commit -m "feat: wire detector and toast into content script"
```

---

## Task 12: Popup UI (`popup/`)

**Files:**
- Create: `src/popup/TrialList.tsx`, `src/popup/TrialList.test.tsx`, `src/popup/App.tsx`, `src/popup/main.tsx`, `src/popup/index.html`

- [ ] **Step 1: Write failing test `src/popup/TrialList.test.tsx`**

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TrialList } from "./TrialList";
import type { TrialRecord } from "../types";

const trials: TrialRecord[] = [
  {
    id: "a", merchant: "Netflix", domain: "netflix.com", startDate: "2026-05-25",
    trialLengthDays: 7, convertDate: "2026-05-30", priceAfter: 15.49, currency: "USD",
    status: "active", cancelUrl: "https://netflix.com/cancelplan", reminderLeadDays: 2, notes: "",
  },
];

describe("TrialList", () => {
  it("renders merchant and countdown", () => {
    render(<TrialList trials={trials} now={new Date(2026, 4, 28)} onKeep={vi.fn()} onCancel={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Netflix")).toBeTruthy();
    expect(screen.getByText(/charges in 2 days/)).toBeTruthy();
  });

  it("fires onCancel with the trial id", () => {
    const onCancel = vi.fn();
    render(<TrialList trials={trials} now={new Date(2026, 4, 28)} onKeep={vi.fn()} onCancel={onCancel} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByText("Cancel"));
    expect(onCancel).toHaveBeenCalledWith("a");
  });

  it("shows an empty state", () => {
    render(<TrialList trials={[]} now={new Date()} onKeep={vi.fn()} onCancel={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText(/No trials tracked/)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/popup/TrialList.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/popup/TrialList.tsx`**

```tsx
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
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/popup/TrialList.test.tsx`
Expected: PASS.

- [ ] **Step 5: Implement `src/popup/App.tsx` (container — manual verify)**

```tsx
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
    if (t?.cancelUrl) chrome.tabs.create({ url: t.cancelUrl });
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
```

- [ ] **Step 6: Implement `src/popup/main.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- [ ] **Step 7: Implement `src/popup/index.html`**

```html
<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Trial Guard</title></head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 8: Commit**

```bash
git add src/popup/
git commit -m "feat: add popup UI with trial list and actions"
```

---

## Task 13: Options page (`options/`)

**Files:**
- Create: `src/options/App.tsx`, `src/options/main.tsx`, `src/options/index.html`

> Thin settings form persisting via the tested `store`. Verified manually in Task 15.

- [ ] **Step 1: Implement `src/options/App.tsx`**

```tsx
import { useEffect, useState } from "react";
import type { Settings } from "../types";
import { getSettings, saveSettings } from "../lib/store";

export function App() {
  const [settings, setSettings] = useState<Settings>({ reminderLeadDays: 2, dayOfNudge: true });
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
          onChange={(e) => void persist({ ...settings, reminderLeadDays: Number(e.target.value) })}
        />
      </label>
      <label style={{ display: "block", margin: "16px 0" }}>
        <input
          type="checkbox"
          checked={settings.dayOfNudge}
          onChange={(e) => void persist({ ...settings, dayOfNudge: e.target.checked })}
        />{" "}
        Also nudge me on the day of the charge
      </label>
      {saved && <p style={{ color: "#16a34a" }}>Saved.</p>}
    </div>
  );
}
```

- [ ] **Step 2: Implement `src/options/main.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- [ ] **Step 3: Implement `src/options/index.html`**

```html
<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Trial Guard settings</title></head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/options/
git commit -m "feat: add options page for reminder settings"
```

---

## Task 14: Manifest, build config, and icons

**Files:**
- Create: `manifest.config.ts`, `vite.config.ts`, `icons/icon16.png`, `icons/icon48.png`, `icons/icon128.png`

- [ ] **Step 1: Create `manifest.config.ts`**

```ts
import { defineManifest } from "@crxjs/vite-plugin";

export default defineManifest({
  manifest_version: 3,
  name: "Trial Guard",
  version: "0.1.0",
  description: "Catches free-trial signups and warns you before they auto-charge. Fully local.",
  permissions: ["storage", "alarms", "notifications", "tabs"],
  host_permissions: ["<all_urls>"],
  background: { service_worker: "src/background/service-worker.ts", type: "module" },
  action: { default_popup: "src/popup/index.html" },
  options_page: "src/options/index.html",
  content_scripts: [
    {
      matches: ["<all_urls>"],
      js: ["src/content/content-script.ts"],
      run_at: "document_idle",
    },
  ],
  icons: { "16": "icons/icon16.png", "48": "icons/icon48.png", "128": "icons/icon128.png" },
});
```

- [ ] **Step 2: Create `vite.config.ts`**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.config";

export default defineConfig({
  plugins: [react(), crx({ manifest })],
});
```

- [ ] **Step 3: Generate placeholder icons**

Run (creates three solid-green PNG placeholders; replace with real art later):

```bash
mkdir -p icons
node -e "const fs=require('fs');const sizes=[16,48,128];const png=(s)=>{const z=require('zlib');const W=s,H=s;const raw=Buffer.alloc(H*(1+W*3));for(let y=0;y<H;y++){raw[y*(1+W*3)]=0;for(let x=0;x<W;x++){const o=y*(1+W*3)+1+x*3;raw[o]=34;raw[o+1]=197;raw[o+2]=94;}}const c=(t,d)=>{const len=Buffer.alloc(4);len.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const crc=Buffer.alloc(4);crc.writeUInt32BE(require('zlib').crc32?require('zlib').crc32(td):0);return Buffer.concat([len,td,crc]);};const sig=Buffer.from([137,80,78,71,13,10,26,10]);const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(W,0);ihdr.writeUInt32BE(H,4);ihdr[8]=8;ihdr[9]=2;const idat=z.deflateSync(raw);const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const {crc32}=require('zlib');const crcVal=crc32?crc32(td):0;const crc=Buffer.alloc(4);crc.writeUInt32BE(crcVal>>>0);return Buffer.concat([l,td,crc]);};return Buffer.concat([sig,chunk('IHDR',ihdr),chunk('IDAT',idat),chunk('IEND',Buffer.alloc(0))]);};sizes.forEach(s=>fs.writeFileSync('icons/icon'+s+'.png',png(s)));console.log('icons written');"
```

If `zlib.crc32` is unavailable in your Node version and Chrome rejects the PNGs, replace `icons/*.png` with any valid PNGs of the right sizes (16/48/128) — e.g. export from Figma or download a placeholder. Real icons are a polish task, not a blocker.

- [ ] **Step 4: Build the extension**

Run: `npm run build`
Expected: `dist/` produced with `manifest.json`, hashed JS, popup/options HTML, and `icons/`. No build errors.

- [ ] **Step 5: Commit**

```bash
git add manifest.config.ts vite.config.ts icons/
git commit -m "feat: add manifest, CRXJS build config, and icons"
```

---

## Task 15: Full test run + manual end-to-end verification

**Files:**
- Create: `README.md`, `.gitignore`

- [ ] **Step 1: Create `.gitignore`**

```
node_modules/
dist/
```

(Per [[lesson-gitignore-unanchored-patterns]], these directory patterns are anchored with a trailing slash and won't over-match.)

- [ ] **Step 2: Run the full test suite**

Run: `npm test`
Expected: all suites pass (dates, merchant-rules, detector, store, scheduler, record, ui-format, toast, TrialList, smoke).

- [ ] **Step 3: Type-check the whole project**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Load unpacked and verify manually**

1. `npm run build`
2. Chrome → `chrome://extensions` → enable Developer mode → "Load unpacked" → select `dist/`.
3. Visit a page containing trial copy (e.g. a test HTML file with "Start your 7-day free trial, then $9.99/mo. Cancel anytime."). After ~1.5s a toast appears.
4. Click **Track it** → open the popup → the trial is listed with a countdown.
5. Open the trial's record and set its `convertDate` to ~2 days out (or temporarily lower `reminderLeadDays` in Options), reload the extension, and confirm an alarm is scheduled (`chrome://extensions` → service worker → inspect → `chrome.alarms.getAll(console.log)`).
6. In Options, change reminder lead days and confirm it persists after reopening.
7. Click **Cancel** on a known merchant (e.g. Netflix) → its cancellation page opens in a new tab.

Record the result of each step. Fix any failures before declaring done.

- [ ] **Step 5: Create `README.md`**

```markdown
# Trial Guard

A Chrome extension that detects free-trial signups, logs them with your confirmation, and reminds you before the trial converts to a charge. Fully local — no accounts, no servers, no bank/email linking.

## Develop

- `npm install`
- `npm test` — run unit tests
- `npm run build` — build to `dist/`
- Load `dist/` via chrome://extensions → Load unpacked

See `docs/superpowers/specs/2026-05-25-trial-guard-design.md` for the design and `docs/superpowers/plans/2026-05-25-trial-guard.md` for the build plan.
```

- [ ] **Step 6: Commit**

```bash
git add README.md .gitignore
git commit -m "chore: add README, gitignore, and finalize v1"
```

---

## Self-Review (completed by plan author)

**Spec coverage:**
- Detect (rule + heuristic) → Task 4. Confirm toast → Task 9. Remind (lead + day-of) → Tasks 6, 10. Act (cancel/keep) → Task 12. Manual "+ Add trial" → *gap: deferred* (see below). Local-only storage → Task 5. Toolbar popup + countdown → Tasks 8, 12. Options page → Task 13. Reminder limitation (browser must run) → documented in spec; no code needed. Tech stack + testing → Tasks 1–15.
- **Known deferral:** the spec's "+ Add trial" manual entry is not built in v1 of this plan (detection + confirm covers the core loop). It is a small follow-up form reusing `candidateToRecord`/`saveTrial`. Flag to the user before execution; add a Task 12.5 if they want it in v1.

**Placeholder scan:** No TBD/TODO in steps; every code step contains real code; the icon step is the only "replace later" item and is explicitly non-blocking with a fallback.

**Type consistency:** `TrialRecord`/`TrialCandidate`/`MerchantRule`/`Settings` defined once in Task 1 and used unchanged throughout. Function names consistent across tasks: `detectTrial`, `findRuleForUrl`, `computeConvertDate`/`reminderTimestamp`/`daysUntil`, `getTrials`/`saveTrial`/`updateTrial`/`deleteTrial`/`getSettings`/`saveSettings`, `planAlarms`/`alarmName`/`parseAlarmName`, `candidateToRecord`, `formatCountdown`, `showTrialToast`. Alarm name scheme `trial:<id>:<lead|dayof>` is produced and parsed by the same module.
