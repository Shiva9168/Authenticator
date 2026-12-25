import { expect } from "chai";
import { Dropbox } from "../../models/backup";
import { Encryption } from "../../models/encryption";
import { OTPType, OTPEntry } from "../../models/otp";
import { StorageLocation, UserSettings } from "../../models/settings";
import { EntryStorage } from "../../models/storage";

function createStorageMock(
  initialLocal: Record<string, unknown> = {},
  initialSync: Record<string, unknown> = {}
) {
  const localData: Record<string, unknown> = { ...initialLocal };
  const syncData: Record<string, unknown> = { ...initialSync };
  const sessionData: Record<string, unknown> = {};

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
    syncData,
    sessionData,
    chromeMock: {
      storage: {
        local: makeArea(localData),
        sync: makeArea(syncData),
        session: makeArea(sessionData),
      },
    },
  };
}

describe("Settings Sync Preservation & Storage Backup Export", () => {
  const originalChrome = (globalThis as { chrome?: unknown }).chrome;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    (globalThis as { chrome?: unknown }).chrome = originalChrome;
    globalThis.fetch = originalFetch;
  });

  it("preserves chrome.storage.sync settings when removing a local-only setting", async () => {
    const { syncData, localData, chromeMock } = createStorageMock(
      {
        UserSettings: {
          storageLocation: StorageLocation.Sync,
          oneDriveToken: "secret-token",
          oneDriveRevoked: true,
        },
      },
      {
        UserSettings: {
          theme: "graphite",
          smartFilter: true,
          autolock: 15,
        },
      }
    );
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    await UserSettings.removeItem("oneDriveRevoked");

    expect(syncData.UserSettings).to.deep.equal({
      theme: "graphite",
      smartFilter: true,
      autolock: 15,
    });
    expect(
      (localData.UserSettings as Record<string, unknown>).oneDriveRevoked
    ).to.equal(undefined);
    expect(
      (localData.UserSettings as Record<string, unknown>).oneDriveToken
    ).to.equal("secret-token");
  });

  it("never sends encrypted token envelopes to Dropbox when vault is locked", async () => {
    const { chromeMock, sessionData } = createStorageMock({
      UserSettings: {
        storageLocation: StorageLocation.Local,
        dropboxToken: '{"v":4,"iv":"abc","ct":"def"}',
      },
    });
    (globalThis as { chrome?: unknown }).chrome = chromeMock;
    expect(Object.keys(sessionData)).to.have.lengthOf(0);

    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const dropbox = new Dropbox();
    const userRes = await dropbox.getUser();
    expect(userRes).to.equal("Error: No token");
    expect(fetchCalled).to.equal(false);
  });

  it("exports decrypted plaintext entries for unencrypted backup even when vault is encrypted", async () => {
    const keyRecord: Key = {
      dataType: "Key",
      id: "key-1",
      salt: "salt-1",
      hash: "hash-1",
      version: 3,
    };
    const { chromeMock } = createStorageMock({
      UserSettings: { storageLocation: StorageLocation.Local },
      "key-1": keyRecord,
    });
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    const enc = new Encryption("passphrase-hash", "key-1");
    const entry = new OTPEntry(
      {
        type: OTPType.totp,
        index: 0,
        issuer: "GitHub",
        account: "alice@example.com",
        encrypted: false,
        secret: "JBSWY3DPEHPK3PXP",
        hash: "11111111-1111-4111-8111-111111111111",
      },
      enc
    );
    await EntryStorage.add(entry);

    const plaintextExport = await EntryStorage.backupGetExport(enc, false);
    expect(plaintextExport).to.not.have.property("key-1");
    const exportedEntry = plaintextExport[entry.hash] as RawOTPStorage;
    expect(exportedEntry.dataType).to.equal("OTPStorage");
    expect(exportedEntry.encrypted).to.equal(false);
    expect(exportedEntry.secret).to.equal("JBSWY3DPEHPK3PXP");

    const encryptedExport = await EntryStorage.backupGetExport(enc, true);
    expect(encryptedExport).to.have.property("key-1");
    expect((encryptedExport[entry.hash] as EncOTPStorage).dataType).to.equal(
      "EncOTPStorage"
    );
  });

  it("preserves valid entry hash and does not mutate caller object during EntryStorage.import", async () => {
    const { chromeMock } = createStorageMock({
      UserSettings: { storageLocation: StorageLocation.Local },
    });
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    const validHash = "22222222-2222-4222-8222-222222222222";
    const incoming: { [h: string]: RawOTPStorage } = {
      legacyKey: {
        hash: validHash,
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "Example",
        account: "bob@example.com",
        type: "totp",
        encrypted: false,
        index: 0,
      },
    };

    await EntryStorage.import(new Encryption("", ""), incoming);
    expect(incoming).to.have.property("legacyKey");

    const stored = await EntryStorage.get();
    expect(stored).to.have.lengthOf(1);
    expect(stored[0].hash).to.equal(validHash);
  });
});
