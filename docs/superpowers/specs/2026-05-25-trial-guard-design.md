# Trial Guard — Design Spec

**Date:** 2026-05-25
**Status:** Approved for planning
**Working name:** Trial Guard

## One-line summary

A Chrome extension that detects when you start a free trial anywhere on the web, logs it with your confirmation, and warns you before the trial converts to a charge — so you never get surprise-billed. Fully local; no bank or email linking.

## Why this, and why it survives

- **The pain is proven.** Forgotten free trials are a universal, recurring problem. Rocket Money (formerly Truebill) built a ~$1.3B-acquisition business on this pain — people genuinely pay to stop surprise charges.
- **Google-proof.** Google has no incentive to ship a subscription/trial tracker, so the platform owner won't commoditize it (unlike on-page AI, password management, tab management).
- **Sharp wedge, not the broad fight.** We deliberately do *not* try to "track all your subscriptions." That broad promise requires bank/email integration — heavy, privacy-scary, not extension-shaped, and already owned by funded incumbents. Instead we own the one moment where a browser extension is genuinely the *best possible tool*: the instant you're on a "Start your free trial" page. Narrow, daily-painful, privacy-friendly, and every "saved you from a $15 charge" moment is word-of-mouth fuel.

## Goals

- Catch free-trial signups at the moment they happen, with the user's confirmation.
- Reliably remind the user before a trial converts to a paid charge.
- Make cancellation one click away for known merchants.
- Keep everything local and private — no accounts, no servers, no data leaving the device.
- Ship a genuinely useful v1 that a solo builder can maintain.

## Non-goals (v1)

- No "track everything I'm already subscribed to" — we only know about trials started while the extension is active (plus manual entries).
- No bank linking, no email/receipt scanning.
- No auto-cancellation (deep-linking to the cancel page is the ceiling for v1).
- No cloud sync, no mobile, no sharing, no monetization. **Free forever for now** — there is no planned paywall. A Pro tier is recorded only as a possible-someday option, not a roadmap commitment (see "Future").

## Target user

Anyone who signs up for free trials on a desktop browser and has been (or fears being) auto-charged. Broad consumer appeal; no niche required.

## Core flow

1. **Detect** — a content script recognizes a free-trial signup context (e.g. "7-day free trial, then $9.99/mo — cancel anytime").
2. **Confirm** — rather than tracking silently, an in-page toast appears: *"Track this trial? Notion · ends Jun 1 · $9.99/mo after"* with **Yes / Edit / Dismiss**. Confirmation-based detection is a deliberate decision: it avoids false-positive spam and sidesteps the impossible task of perfect silent auto-detection, and it keeps the tool trustworthy.
3. **Remind** — on confirmation, schedule a notification 2 days before the convert date (configurable) plus a day-of nudge.
4. **Act** — from the reminder or the popup, the user can **Cancel** (opens the merchant's cancellation page) or **Keep it** (marks the trial as kept and stops reminders).

## Detection design (the fragile core, handled honestly)

Two layers, both routed through user confirmation:

- **Curated merchant rules** — a maintained table for the top ~50 trial offenders (e.g. Netflix, Spotify, ChatGPT Plus, Adobe, Notion, YouTube Premium, Audible). Each entry: domain match, typical trial length, price-after, and cancel-page URL. High accuracy where it applies.
- **Generic heuristic fallback** — for unknown sites, scan visible page text for trial-trigger phrases ("free trial", "free for N days", "then $X/mo", "billed after", "cancel anytime") plus a price-after-trial pattern. Lower accuracy, so it is *always* surfaced via the confirm toast for the user to accept/correct.
- **Manual "+ Add trial"** — a button in the popup so the user can record trials the extension missed (including ones started on a phone). Always available as the reliable fallback.

We do not claim silent 100% capture. The user confirms; that is the trust model.

**Convert-date computation:** `convertDate = signupDate + trialLengthDays`. Trial length comes from the merchant rule or the parsed page text; if unknown, the toast asks the user (with a sensible default they can edit).

## UI surfaces

- **Toolbar popup** — list of active trials, each with a prominent "charges in N days" countdown and quick **Cancel** / **Keep** actions. Empty state explains how detection works and offers "+ Add trial."
- **In-page toast** — the confirmation prompt; a lightweight injected element styled to be unobtrusive and dismissible.
- **Toolbar badge** — shows days until the *next* upcoming charge.
- **Options page** — reminder lead time (default 2 days), enable/disable day-of nudge, notification preferences, and a way to view/clear stored data.

## Data model & storage

Local-only via `chrome.storage.local`. No backend, no servers, nothing leaves the machine.

A tracked trial record:

| field | type | notes |
|---|---|---|
| `id` | string | uuid |
| `merchant` | string | display name |
| `domain` | string | source site |
| `startDate` | ISO date | when the trial began |
| `trialLengthDays` | number | from rule, page, or user |
| `convertDate` | ISO date | computed; user-editable |
| `priceAfter` | number \| null | post-trial price |
| `currency` | string | e.g. "USD", "INR" |
| `status` | enum | `active` \| `kept` \| `canceled` \| `expired` |
| `cancelUrl` | string \| null | merchant cancel page if known |
| `reminderLeadDays` | number | default 2 |
| `notes` | string | optional |

## Reminders

Built on `chrome.alarms` + `chrome.notifications`. An alarm is set for `convertDate − reminderLeadDays` and (optionally) for the convert day itself. Clicking a notification opens the popup focused on that trial.

**Known limitation (acceptable for v1):** notifications require the browser to be running. An alarm due while Chrome is closed fires on next launch rather than at the exact moment. Documented, not hidden.

## Tech stack

- Manifest V3
- TypeScript
- Vite + CRXJS plugin (build/bundle)
- React for the popup and options page
- Vanilla injected element for the in-page toast (keep the content-script footprint light)

## Architecture (units & boundaries)

- **`detector` (content script)** — observes the page, runs merchant rules + heuristic, emits a candidate trial. Knows nothing about storage or scheduling.
- **`toast` (content script UI)** — renders the confirm prompt from a candidate; returns the user's confirmed/edited record or a dismissal.
- **`store` (shared module)** — CRUD over `chrome.storage.local`; the single source of truth for trial records.
- **`scheduler` (service worker)** — translates trial records into `chrome.alarms`; fires notifications; reconciles on startup.
- **`merchant-rules` (data module)** — the curated table; pure data + lookup helpers, independently testable.
- **`popup` / `options` (React apps)** — read/write via `store`; no business logic of their own beyond presentation.

Each unit has one job and a narrow interface, so detection logic can change without touching scheduling, and the UI can change without touching either.

## Testing

The detection/extraction logic is the fragile part, so it gets real coverage:

- **Detection & extraction** — save real signup-page HTML as fixtures; assert correct merchant / price / trial-length / convert-date extraction for both rule-matched and heuristic cases.
- **Date math** — `convertDate` and reminder-time computation across edge cases (timezones, month boundaries).
- **Store** — CRUD round-trips against a mocked `chrome.storage`.
- **Scheduler** — given records, asserts the right alarms are created; reconciliation on startup.
- **Manual E2E** — sanity-check against a handful of live merchants before release.

## Success criteria

- Detects and correctly pre-fills a trial on the top ~50 merchants with the user only needing to confirm.
- Fires the pre-charge reminder reliably (subject to the browser-running limitation).
- One-click cancel works for all curated merchants.
- Zero data leaves the device.
- A new user can install, start a trial, and see it tracked without reading any docs.

## Future (explicitly out of scope for v1)

- Monetization (not planned — free forever for now): *if* it ever happens, the natural shape would be free up to N active trials, Pro for unlimited + cancel-link directory + spend/calendar export, billed via ExtensionPay (no backend needed). Recorded for completeness only.
- Cloud sync across devices (requires a backend).
- Email reminders; auto-cancel; bank/email import; mobile; sharing.
