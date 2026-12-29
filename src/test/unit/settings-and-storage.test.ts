import { expect } from "chai";
import { Dropbox } from "../../models/backup";
import { Encryption } from "../../models/encryption";
import { OTPAlgorithm, OTPType, OTPEntry } from "../../models/otp";
import { StorageLocation, UserSettings } from "../../models/settings";
import {
  BrowserStorage,
  EntryStorage,
  EntryWriteRefusedError,
} from "../../models/storage";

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

  it("preserves string and numeric OTP type and algorithm values in EntryStorage.import and assigns contiguous indices", async () => {
    const { chromeMock } = createStorageMock({
      UserSettings: { storageLocation: StorageLocation.Local },
    });
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    const incoming: { [h: string]: RawOTPStorage } = {
      a: {
        hash: "33333333-3333-4333-8333-333333333333",
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "StringAlg",
        type: "totp",
        algorithm: "SHA256",
        encrypted: false,
        index: 10,
      },
      b: {
        hash: "44444444-4444-4444-8444-444444444444",
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "HotpLower",
        type: "hotp",
        algorithm: "sha512",
        counter: 5,
        digits: 8,
        encrypted: false,
        index: 2,
      },
      c: {
        hash: "55555555-5555-4555-8555-555555555555",
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "NumericEnum",
        type: String(OTPType.hotp),
        algorithm: String(OTPAlgorithm.SHA256),
        encrypted: false,
        index: 5,
      },
      d: {
        hash: "66666666-6666-4666-8666-666666666666",
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "InvalidFallback",
        type: "bogus",
        algorithm: "BOGUS",
        encrypted: false,
        index: 20,
      },
    };

    await EntryStorage.import(new Encryption("", ""), incoming);

    const stored = await EntryStorage.get();
    expect(stored).to.have.lengthOf(4);
    expect(stored.map((e) => e.index)).to.deep.equal([0, 1, 2, 3]);

    const byIssuer = new Map(stored.map((e) => [e.issuer, e]));
    expect(byIssuer.get("StringAlg")?.type).to.equal(OTPType.totp);
    expect(byIssuer.get("StringAlg")?.algorithm).to.equal(OTPAlgorithm.SHA256);

    expect(byIssuer.get("HotpLower")?.type).to.equal(OTPType.hotp);
    expect(byIssuer.get("HotpLower")?.algorithm).to.equal(OTPAlgorithm.SHA512);
    expect(byIssuer.get("HotpLower")?.counter).to.equal(5);
    expect(byIssuer.get("HotpLower")?.digits).to.equal(8);

    expect(byIssuer.get("NumericEnum")?.type).to.equal(OTPType.hotp);
    expect(byIssuer.get("NumericEnum")?.algorithm).to.equal(
      OTPAlgorithm.SHA256
    );

    expect(byIssuer.get("InvalidFallback")?.type).to.equal(OTPType.totp);
    expect(byIssuer.get("InvalidFallback")?.algorithm).to.equal(
      OTPAlgorithm.SHA1
    );
  });

  it("restores data from session clearLogsBackup after an interrupted clearLogs", async () => {
    const saved = {
      UserSettings: { storageLocation: StorageLocation.Local },
      entry1: {
        hash: "77777777-7777-4777-8777-777777777777",
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "Recovered",
        type: "totp",
        encrypted: false,
        index: 0,
      },
    };
    const { localData, sessionData, chromeMock } = createStorageMock();
    sessionData.clearLogsBackup = {
      storageLocation: StorageLocation.Local,
      data: saved,
    };
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    await BrowserStorage.restoreInterruptedClearLogs();

    expect(localData).to.deep.equal(saved);
    expect(sessionData).to.not.have.property("clearLogsBackup");
  });

  it("refuses EntryStorage.import when vault has a key but is locked", async () => {
    const { chromeMock } = createStorageMock({
      UserSettings: { storageLocation: StorageLocation.Local },
      "key-1": {
        dataType: "Key",
        id: "key-1",
        salt: "salt-1",
        hash: "hash-1",
        version: 3,
      },
    });
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    let caught: unknown;
    try {
      await EntryStorage.import(new Encryption("", ""), {
        a: {
          hash: "88888888-8888-4888-8888-888888888888",
          secret: "JBSWY3DPEHPK3PXP",
          issuer: "Blocked",
          type: "totp",
          encrypted: false,
          index: 0,
        },
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).to.be.instanceOf(EntryWriteRefusedError);
    expect((caught as EntryWriteRefusedError).messageKey).to.equal(
      "import_error_password"
    );
  });

  it("throws an actionable error message when sync storage write fails", async () => {
    const { chromeMock } = createStorageMock({
      UserSettings: { storageLocation: StorageLocation.Sync },
    });
    chromeMock.storage.sync.set = async () => {
      throw new Error("QUOTA_BYTES quota exceeded");
    };
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    let caught: unknown;
    try {
      await BrowserStorage.set({ test: "value" });
    } catch (err) {
      caught = err;
    }

    expect(caught).to.be.instanceOf(Error);
    expect((caught as Error).message).to.include("sync storage is full");
  });

  it("omits keyId from plaintext exports and preserves it in encrypted exports", async () => {
    const encryption = new Encryption("test-pass-hash", "test-key-id-1234");
    const entry = new OTPEntry(
      {
        type: OTPType.totp,
        index: 0,
        issuer: "PlainExport",
        account: "user@example.com",
        encrypted: false,
        secret: "JBSWY3DPEHPK3PXP",
      },
      encryption
    );

    const plain = (await EntryStorage.getExport([entry], false)) as Record<
      string,
      RawOTPStorage
    >;
    expect(plain[entry.hash].secret).to.equal("JBSWY3DPEHPK3PXP");
    expect(plain[entry.hash].keyId).to.equal(undefined);

    const enc = (await EntryStorage.getExport([entry], true)) as Record<
      string,
      EncOTPStorage
    >;
    expect(enc[entry.hash].dataType).to.equal("EncOTPStorage");
    expect(enc[entry.hash].keyId).to.equal("test-key-id-1234");
  });

  it("regenerates hash when an imported entry collides with a Key record id", async () => {
    const keyId = "99999999-9999-4999-8999-999999999999";
    const { localData, chromeMock } = createStorageMock({
      UserSettings: { storageLocation: StorageLocation.Local },
      [keyId]: {
        dataType: "Key",
        id: keyId,
        salt: "salt-1",
        hash: "hash-1",
        version: 3,
      },
    });
    (globalThis as { chrome?: unknown }).chrome = chromeMock;

    const encryption = new Encryption("pass-hash", keyId);
    await EntryStorage.import(encryption, {
      [keyId]: {
        hash: keyId,
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "CollisionAttempt",
        type: "totp",
        encrypted: false,
        index: 0,
      },
    });

    expect((localData[keyId] as { dataType?: string }).dataType).to.equal(
      "Key"
    );
    expect((localData[keyId] as { id?: string }).id).to.equal(keyId);
  });
});
