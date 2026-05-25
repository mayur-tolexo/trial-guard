import { describe, it, expect } from "vitest";

describe("chrome mock", () => {
  it("round-trips storage.local", async () => {
    await chrome.storage.local.set({ hello: "world" });
    const got = await chrome.storage.local.get("hello");
    expect(got.hello).toBe("world");
  });
});
