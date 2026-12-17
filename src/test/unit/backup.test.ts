import { expect } from "chai";
import { Dropbox, OneDrive } from "../../models/backup";
import { Encryption } from "../../models/encryption";
import { UserSettings } from "../../models/settings";
import { syncTimeWithGoogle } from "../../syncTime";

function createMockChromeStorage() {
  const localData: Record<string, unknown> = {
    UserSettings: { storageLocation: "local" },
  };
  const syncData: Record<string, unknown> = {};

  const makeArea = (store: Record<string, unknown>) => ({
    get: async (keys?: string | string[] | null) => {
      if (!keys) return { ...store };
      if (typeof keys === "string") {
        return keys in store ? { [keys]: store[keys] } : {};
      }
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in store) out[k] = store[k];
      }
      return out;
    },
    set: async (items: Record<string, unknown>) => {
      Object.assign(store, items);
    },
    remove: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete store[k];
    },
    clear: async () => {
      for (const k of Object.keys(store)) delete store[k];
    },
  });

  return {
    localData,
    chromeMock: {
      storage: {
        local: makeArea(localData),
        sync: makeArea(syncData),
      },
    },
  };
}

describe("Backup Providers & Time Sync (Mocked fetch)", () => {
  const originalFetch = globalThis.fetch;
  const originalChrome = (globalThis as { chrome?: unknown }).chrome;

  beforeEach(async () => {
    const { chromeMock } = createMockChromeStorage();
    (globalThis as { chrome?: unknown }).chrome = chromeMock;
    await UserSettings.updateItems();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    (globalThis as { chrome?: unknown }).chrome = originalChrome;
  });

  it("handles Dropbox 401 token revocation cleanly in getUser and upload", async () => {
    UserSettings.items.dropboxToken = "expired-token";
    await UserSettings.commitItems();

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "invalid_access_token" }), {
        status: 401,
      })) as typeof fetch;

    const dropbox = new Dropbox();
    const userMsg = await dropbox.getUser();
    expect(userMsg).to.include("401");
    expect(UserSettings.items.dropboxToken).to.equal(undefined);
    expect(UserSettings.items.dropboxRevoked).to.equal(true);
  });

  it("uploads encrypted backup to OneDrive with mocked fetch", async () => {
    UserSettings.items.oneDriveToken = "valid-onedrive-token";
    await UserSettings.commitItems();

    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("/special/approot:/")) {
        return new Response(JSON.stringify({ id: "file-1" }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: "approot-1" }), { status: 200 });
    }) as typeof fetch;

    const onedrive = new OneDrive();
    const ok = await onedrive.upload(new Encryption("", ""));
    expect(ok).to.equal(true);
    expect(calls.some((u) => u.includes("/special/approot:/"))).to.equal(true);
  });

  it("syncs time offset from Google HEAD response", async () => {
    const nowUtc = new Date().toUTCString();
    globalThis.fetch = (async () =>
      new Response(null, {
        status: 204,
        headers: { date: nowUtc },
      })) as typeof fetch;

    const result = await syncTimeWithGoogle();
    expect(result).to.equal("updateSuccess");
    expect(Math.abs(Number(UserSettings.items.offset))).to.be.lessThan(2);
  });
});
