import { defineStore } from "pinia";
import { EntryStorage, BrowserStorage, isOldKey } from "../models/storage";
import { Encryption } from "../models/encryption";
import { OTPType, OTPAlgorithm, DataType } from "../models/otp";
import { argonHash, argonVerify } from "../models/password";
import { getSiteName, getMatchedEntriesHash } from "../utils";
import { isChromium } from "../browser";
import { StorageLocation, UserSettings } from "../models/settings";
import { useCurrentViewStore } from "./CurrentView";
import { useStyleStore } from "./Style";

async function genHash(value: string): Promise<string> {
  const randomValues = window.crypto.getRandomValues(new Uint16Array(8));
  let salt = "";
  for (const byte of randomValues) {
    salt += byte.toString(16);
  }

  const hash = await argonHash(value, salt);
  if (!hash) {
    throw new Error("argon2 did not return a hash!");
  }
  return hash;
}

export const useAccountsStore = defineStore("accounts", {
  state: () => ({
    entries: [] as OTPEntryInterface[],
    encryption: new Map<string, EncryptionInterface>(),
    defaultEncryption: "" as string,
    OTPType,
    OTPAlgorithm,
    shouldShowPassphrase: false,
    sectorStart: false, // Should display timer circles?
    sectorOffset: 0, // Offset in seconds for animations
    second: 0, // Offset in seconds for math
    filter: true,
    siteName: [null, null] as (string | null)[],
    showSearch: false,
    exportData: {} as { [k: string]: OTPStorage } | unknown,
    exportEncData: {} as { [k: string]: OTPStorage | Key },
    keys: [] as OldKey | Key[],
    wrongPassword: false,
    initComplete: false,
  }),
  getters: {
    matchedEntries(state): string[] | false {
      return getMatchedEntriesHash(state.siteName, state.entries);
    },
    shouldFilter(): boolean {
      return (
        UserSettings.items.smartFilter === true &&
        Boolean(this.matchedEntries && this.matchedEntries.length)
      );
    },
    isLocked(state): boolean {
      return Boolean(state.shouldShowPassphrase && !state.defaultEncryption);
    },
    currentlyEncrypted(state): boolean {
      for (const entry of state.entries) {
        if (entry.secret === null) {
          return true;
        }
      }
      return false;
    },
    sortedEntries(state): OTPEntryInterface[] {
      const pinnedEntries = state.entries.filter((entry) => entry.pinned);
      const unpinnedEntries = state.entries.filter((entry) => !entry.pinned);
      return [...pinnedEntries, ...unpinnedEntries];
    },
  },
  actions: {
    async init() {
      const {
        cachedPassphrase,
        cachedKeyId,
      } = await chrome.storage.session.get();
      const encryption = new Map<string, EncryptionInterface>();
      if (cachedKeyId) {
        encryption.set(
          cachedKeyId,
          new Encryption(cachedPassphrase, cachedKeyId)
        );
      }

      const shouldShowPassphrase = await EntryStorage.hasEncryptionKey();
      const entries = shouldShowPassphrase ? [] : await EntryStorage.get();

      await UserSettings.updateItems();

      this.entries = entries;
      this.encryption = encryption;
      this.defaultEncryption = cachedKeyId || "";
      this.shouldShowPassphrase = shouldShowPassphrase;
      this.siteName = await getSiteName();
      this.exportData = await EntryStorage.getExport(entries);
      this.updateEncExport({
        entries: (await EntryStorage.getExport(entries, true)) as {
          [k: string]: OTPStorage;
        },
        keys: await BrowserStorage.getKeys(),
      });
      this.keys = await BrowserStorage.getKeys();
    },
    stopFilter() {
      this.filter = false;
    },
    showSearchBox() {
      this.showSearch = true;
    },
    updateCodes() {
      const offset = Number(UserSettings.items.offset) || 0;
      const second = Math.floor(Date.now() / 1000) + offset;
      this.second = second;

      let encrypted = false;
      for (const entry of this.entries) {
        if (entry.secret === null) {
          encrypted = true;
        }
      }

      if (!this.sectorStart && this.entries.length > 0 && !encrypted) {
        this.sectorStart = true;
        this.sectorOffset = -second;
      }

      for (let i = 0; i < this.entries.length; i++) {
        if (
          this.entries[i].type !== OTPType.hotp &&
          this.entries[i].type !== OTPType.hhex
        ) {
          this.entries[i].generate();
        }
      }
    },
    loadCodes(newCodes: OTPEntryInterface[]) {
      this.entries = newCodes;
    },
    moveCode(opts: { from: number; to: number }) {
      this.entries.splice(opts.to, 0, this.entries.splice(opts.from, 1)[0]);
      for (let i = 0; i < this.entries.length; i++) {
        if (this.entries[i].index !== i) {
          this.entries[i].index = i;
        }
      }
    },
    moveSortedEntry(opts: { from: number; to: number }) {
      const ordered = [...this.sortedEntries];
      if (
        opts.from < 0 ||
        opts.to < 0 ||
        opts.from >= ordered.length ||
        opts.to >= ordered.length ||
        opts.from === opts.to
      ) {
        return;
      }
      if (
        Boolean(ordered[opts.from].pinned) !== Boolean(ordered[opts.to].pinned)
      ) {
        return;
      }
      const [moved] = ordered.splice(opts.from, 1);
      ordered.splice(opts.to, 0, moved);
      for (let i = 0; i < ordered.length; i++) {
        ordered[i].index = i;
      }
      this.entries = ordered;
    },
    pinEntry(entry: OTPEntryInterface) {
      const target = this.entries.find((item) => item.hash === entry.hash);
      if (target) {
        target.pinned = !target.pinned;
      }
    },
    updateExport(exportData: { [k: string]: OTPStorage } | unknown) {
      this.exportData = exportData;
    },
    updateEncExport(data: {
      entries: { [k: string]: OTPStorage };
      keys: Key[] | OldKey;
    }) {
      if (isOldKey(data.keys)) {
        return;
      }

      const keys = data.keys.reduce((prev: { [id: string]: Key }, key) => {
        prev[key.id] = key;
        return prev;
      }, {});
      this.exportEncData = { ...data.entries, ...keys };
    },
    setWrongPassword() {
      this.wrongPassword = true;
    },
    markInitComplete() {
      this.initComplete = true;
    },
    lockVault() {
      this.entries = [];
      this.encryption.clear();
      this.defaultEncryption = "";
      this.exportData = {};
      this.exportEncData = {};
      this.shouldShowPassphrase = true;
      this.wrongPassword = false;
      this.sectorStart = false;
      void UserSettings.updateItems(null);
    },
    async refreshExports() {
      this.updateExport(await EntryStorage.getExport(this.entries));
      this.updateEncExport({
        entries: (await EntryStorage.getExport(this.entries, true)) as {
          [k: string]: OTPStorage;
        },
        keys: await BrowserStorage.getKeys(),
      });
    },
    async deleteCode(hash: string) {
      const index = this.entries.findIndex((entry) => entry.hash === hash);
      if (index > -1) {
        this.entries.splice(index, 1);
      }
      this.updateExport(await EntryStorage.getExport(this.entries));
      this.updateEncExport({
        entries: (await EntryStorage.getExport(this.entries, true)) as {
          [k: string]: OTPStorage;
        },
        keys: await BrowserStorage.getKeys(),
      });
    },
    async addCode(entry: OTPEntryInterface) {
      this.entries.unshift(entry);
      for (let i = 0; i < this.entries.length; i++) {
        this.entries[i].index = i;
      }
      this.updateExport(await EntryStorage.getExport(this.entries));
      this.updateEncExport({
        entries: (await EntryStorage.getExport(this.entries, true)) as {
          [k: string]: OTPStorage;
        },
        keys: await BrowserStorage.getKeys(),
      });
    },
    async applyPassphrase(password: string) {
      if (!password) {
        return;
      }

      const currentViewStore = useCurrentViewStore();
      const styleStore = useStyleStore();

      currentViewStore.changeView("LoadingPage");

      let saltedHash = "";
      const encKeys = await BrowserStorage.getKeys();

      if (isOldKey(encKeys) || encKeys.length === 0) {
        this.setWrongPassword();
        currentViewStore.changeView("EnterPasswordPage");
        return;
      }

      for (const key of encKeys) {
        const rawHash = await argonHash(password, key.salt);
        const possibleHash = rawHash?.split("$")[5];
        if (!possibleHash) {
          throw new Error("argon2 did not return a hash!");
        }

        const isCorrectPassword = await argonVerify(possibleHash, key.hash);
        if (isCorrectPassword) {
          this.encryption.set(key.id, new Encryption(possibleHash, key.id));
          this.defaultEncryption = key.id;
          saltedHash = possibleHash;
        }
      }

      await this.updateEntries();

      if (!saltedHash) {
        this.setWrongPassword();
        currentViewStore.changeView("EnterPasswordPage");
        return;
      }

      if (!saltedHash) {
        throw new Error("Empty saltedHash! This should never happen.");
      }

      let needUpdateStorage = false;
      const defaultEncryption = this.encryption.get(this.defaultEncryption);
      if (!defaultEncryption) {
        throw new Error(
          "defaultEncryption is empty, this should never happen!"
        );
      }
      for (const entry of this.entries) {
        if (entry.encryption?.getEncryptionKeyId() !== this.defaultEncryption) {
          await entry.changeEncryption(defaultEncryption);
          needUpdateStorage = true;
        }
      }

      if (needUpdateStorage) {
        await EntryStorage.set(this.entries as never[]);
        await this.updateEntries();
      }

      const activeKeyId = defaultEncryption.getEncryptionKeyId();
      this.wrongPassword = false;
      await UserSettings.migratePlaintextTokens(saltedHash, activeKeyId);
      if (chrome.storage?.session?.set) {
        await chrome.storage.session.set({
          cachedPassphrase: saltedHash,
          cachedKeyId: activeKeyId,
        });
      }
      chrome.runtime.sendMessage({
        action: "cachePassphrase",
        value: saltedHash,
        keyId: activeKeyId,
      });

      if (!this.currentlyEncrypted) {
        this.shouldShowPassphrase = false;
      }

      styleStore.hideInfo(true);
    },
    async changePassphrase(password: string) {
      if (password) {
        const rawSaltedHash = await genHash(password);
        const salt = window.atob(rawSaltedHash.split("$")[4]);
        const saltedHash = rawSaltedHash.split("$")[5];
        const hashOfHash = await genHash(saltedHash);

        if (!saltedHash || !hashOfHash) {
          throw new Error("argon2 did not return a hash!");
        }

        const removeKeys: string[] = [];
        const keys = await BrowserStorage.getKeys();
        if (isOldKey(keys)) {
          throw new Error("OldKey still being used. This should never happen!");
        }
        const key: Key = {
          dataType: DataType.Key,
          id: crypto.randomUUID(),
          salt,
          hash: hashOfHash,
          version: 3,
        };

        const linkedKeys = new Map<string, undefined>();
        for (const entry of this.entries) {
          await entry.changeEncryption(new Encryption(saltedHash, key.id));
          if (
            /[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}/i.test(
              entry.hash
            )
          ) {
            removeKeys.push(entry.hash);
            entry.genUUID();
          }

          if (entry.encryption?.getEncryptionKeyId()) {
            linkedKeys.set(entry.encryption.getEncryptionKeyId(), undefined);
          }
        }

        await BrowserStorage.set({ [key.id]: key });
        await EntryStorage.set(this.entries as never[]);
        await UserSettings.reencryptTokens(saltedHash, key.id);

        if (this.entries.length !== 0) {
          for (const storedKey of keys) {
            if (!linkedKeys.has(storedKey.id)) {
              removeKeys.push(storedKey.id);
            }
          }
        }
        if (removeKeys.length) {
          await BrowserStorage.remove(removeKeys);
        }

        this.encryption.set(key.id, new Encryption(saltedHash, key.id));
        this.defaultEncryption = key.id;

        await this.updateEntries();

        if (isChromium) {
          await new Promise<void>((resolve) => {
            try {
              chrome.runtime.sendMessage({ action: "clearLogs" }, () => {
                resolve();
              });
            } catch {
              resolve();
            }
          });
        }

        if (chrome.storage?.session?.set) {
          await chrome.storage.session.set({
            cachedPassphrase: saltedHash,
            cachedKeyId: key.id,
          });
        }
        chrome.runtime.sendMessage({
          action: "cachePassphrase",
          value: saltedHash,
          keyId: key.id,
        });
      } else {
        for (const entry of this.entries) {
          await entry.changeEncryption(new Encryption("", ""));
        }
        await EntryStorage.set(this.entries as never[]);
        await UserSettings.reencryptTokens("", "");

        await BrowserStorage.remove("key");
        const keyId = this.encryption
          .get(this.defaultEncryption)
          ?.getEncryptionKeyId();
        if (keyId) {
          await BrowserStorage.remove(keyId);
        }
        this.defaultEncryption = "";

        await this.updateEntries();

        if (chrome.storage?.session?.set) {
          await chrome.storage.session.set({
            cachedPassphrase: null,
            cachedKeyId: null,
          });
        }
        chrome.runtime.sendMessage({ action: "lock" });
      }

      UserSettings.items.encodedPhrase = undefined;
      await UserSettings.removeItem("encodedPhrase");
    },
    async updateEntries() {
      const entries = await EntryStorage.get();

      for (const entry of entries) {
        if (entry.keyId) {
          const entryEncryption = this.encryption.get(entry.keyId);
          if (entryEncryption) {
            await entry.applyEncryption(entryEncryption);
          }
        }
      }

      this.loadCodes(entries);
      this.updateCodes();
      this.updateExport(await EntryStorage.getExport(this.entries));
      this.updateEncExport({
        entries: (await EntryStorage.getExport(this.entries, true)) as {
          [k: string]: OTPStorage;
        },
        keys: await BrowserStorage.getKeys(),
      });
      this.markInitComplete();
    },
    clearFilter() {
      this.stopFilter();
      if (this.entries.length >= 10) {
        this.showSearchBox();
      }
    },
    async migrateStorage(newStorageLocation: string) {
      if (
        UserSettings.items.storageLocation === StorageLocation.Sync &&
        newStorageLocation === StorageLocation.Local
      ) {
        const syncData = await chrome.storage.sync.get();
        await chrome.storage.local.set(syncData);
        const localData = await chrome.storage.local.get();

        if (
          Object.keys(syncData).every(
            (value) => Object.keys(localData).indexOf(value) >= 0
          )
        ) {
          UserSettings.items.storageLocation = StorageLocation.Local;
          await chrome.storage.sync.clear();
          await chrome.storage.local.set({
            UserSettings: UserSettings.items,
          });
          return "updateSuccess";
        }
        throw " All data not transferred successfully.";
      } else if (
        UserSettings.items.storageLocation === StorageLocation.Local &&
        newStorageLocation === StorageLocation.Sync
      ) {
        const localData = await chrome.storage.local.get();
        if (localData?.UserSettings) {
          delete localData.UserSettings;
          await chrome.storage.sync.set(localData);
        }
        const syncData = await chrome.storage.sync.get();

        if (
          Object.keys(localData).every(
            (value) => Object.keys(syncData).indexOf(value) >= 0
          )
        ) {
          UserSettings.items.storageLocation = StorageLocation.Sync;
          await chrome.storage.local.clear();
          await UserSettings.commitItems();
          return "updateSuccess";
        }
        throw " All data not transferred successfully.";
      }

      return "updateSuccess";
    },
  },
});
