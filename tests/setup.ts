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
