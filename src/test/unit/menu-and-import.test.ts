import { expect } from "chai";
import { createPinia, setActivePinia } from "pinia";
import { normalizeImportKeys } from "../../models/import-keys";
import { StorageLocation, UserSettings } from "../../models/settings";
import { useMenuStore } from "../../store/Menu";

describe("Import Key Normalization & Menu Store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    UserSettings.items = { storageLocation: StorageLocation.Local };
    if (typeof document === "undefined") {
      ((globalThis as unknown) as { document: unknown }).document = {
        documentElement: { style: { setProperty: () => {} } },
        body: { style: {} },
      };
    }
    if (typeof chrome === "undefined" || !chrome.storage?.local) {
      const localStore: Record<string, unknown> = {};
      ((globalThis as unknown) as { chrome: unknown }).chrome = {
        runtime: { getManifest: () => ({ version: "8.0.2" }) },
        storage: {
          local: {
            get: async () => ({ ...localStore }),
            set: async (v: Record<string, unknown>) =>
              Object.assign(localStore, v),
          },
          sync: { get: async () => ({}), set: async () => {} },
        },
      };
    }
  });

  it("merges BackupPage nested key maps into top-level importData", () => {
    const data: Record<string, unknown> = {
      entry1: { dataType: "EncOTPStorage", keyId: "k1", data: {} },
      key: {
        k1: { id: "k1", dataType: "Key", salt: "s", hash: "h", enc: "e" },
      },
    };

    normalizeImportKeys(data);
    expect(data).to.not.have.property("key");
    expect(data.k1).to.deep.include({ id: "k1", dataType: "Key" });
  });

  it("merges single Key object into top-level importData", () => {
    const data: Record<string, unknown> = {
      entry1: { dataType: "EncOTPStorage", keyId: "k2", data: {} },
      key: { id: "k2", dataType: "Key", salt: "s", hash: "h", enc: "e" },
    };

    normalizeImportKeys(data);
    expect(data).to.not.have.property("key");
    expect(data.k2).to.deep.include({ id: "k2", dataType: "Key" });
  });

  it("maps legacy darknp theme to graphite and persists avatarStyle", async () => {
    await chrome.storage.local.set({
      UserSettings: { storageLocation: StorageLocation.Local, theme: "darknp" },
    });
    const menu = useMenuStore();
    await menu.init();
    expect(menu.theme).to.equal("graphite");

    menu.setAvatarStyle("colored");
    expect(menu.avatarStyle).to.equal("colored");
    expect(UserSettings.items.avatarStyle).to.equal("colored");

    menu.setAvatarStyle("unknown");
    expect(menu.avatarStyle).to.equal("monochrome");
  });
});
