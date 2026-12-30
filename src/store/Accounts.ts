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
    sortMode: "manual" as "manual" | "az" | "za",
    groupFilter: "" as string,
    collapsedGroups: [] as string[],
    groupOrder: [] as string[],
    pendingDelete: null as {
      entry: OTPEntryInterface;
      timerId: ReturnType<typeof setTimeout>;
    } | null,
    pendingUngroup: null as {
      groupName: string;
      entryHashes: string[];
      prevGroupOrder: string[];
      wasCollapsed: boolean;
      timerId: ReturnType<typeof setTimeout>;
    } | null,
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
      const pendingHash = state.pendingDelete?.entry.hash;
      const visible = pendingHash
        ? state.entries.filter((e) => e.hash !== pendingHash)
        : state.entries;
      const compareAlpha = (a: OTPEntryInterface, b: OTPEntryInterface) => {
        const issuerCmp = (a.issuer || "").localeCompare(
          b.issuer || "",
          undefined,
          { sensitivity: "base" }
        );
        if (issuerCmp !== 0) {
          return issuerCmp;
        }
        return (a.account || "").localeCompare(b.account || "", undefined, {
          sensitivity: "base",
        });
      };
      const sortGroup = (group: OTPEntryInterface[]) => {
        const copy = [...group];
        if (state.sortMode === "az") {
          return copy.sort(compareAlpha);
        }
        if (state.sortMode === "za") {
          return copy.sort((a, b) => -compareAlpha(a, b));
        }
        return copy;
      };
      const pinnedEntries = sortGroup(visible.filter((entry) => entry.pinned));
      const unpinnedEntries = sortGroup(
        visible.filter((entry) => !entry.pinned)
      );
      return [...pinnedEntries, ...unpinnedEntries];
    },
    availableGroups(state): string[] {
      const pendingHash = state.pendingDelete?.entry.hash;
      const groups = new Set<string>();
      for (const entry of state.entries) {
        if (pendingHash && entry.hash === pendingHash) {
          continue;
        }
        const g = entry.group?.trim();
        if (g) {
          groups.add(g);
        }
      }
      const ordered: string[] = [];
      for (const name of state.groupOrder) {
        if (groups.has(name)) {
          ordered.push(name);
          groups.delete(name);
        }
      }
      const remaining = Array.from(groups).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" })
      );
      return [...ordered, ...remaining];
    },
    hasUngroupedEntries(state): boolean {
      const pendingHash = state.pendingDelete?.entry.hash;
      return state.entries.some(
        (entry) =>
          (!pendingHash || entry.hash !== pendingHash) && !entry.group?.trim()
      );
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
      const savedSort = UserSettings.items.sortMode;
      this.sortMode =
        savedSort === "az" || savedSort === "za" ? savedSort : "manual";
      this.collapsedGroups = Array.isArray(UserSettings.items.collapsedGroups)
        ? [...UserSettings.items.collapsedGroups]
        : [];
      this.groupOrder = Array.isArray(UserSettings.items.groupOrder)
        ? [...UserSettings.items.groupOrder]
        : [];
    },
    async setSortMode(mode: "manual" | "az" | "za") {
      this.sortMode = mode;
      await UserSettings.updateItems();
      UserSettings.items.sortMode = mode;
      await UserSettings.commitItems();
    },
    setGroupFilter(group: string) {
      this.groupFilter = group;
    },
    async toggleGroupCollapsed(groupKey: string) {
      const idx = this.collapsedGroups.indexOf(groupKey);
      if (idx > -1) {
        this.collapsedGroups.splice(idx, 1);
      } else {
        this.collapsedGroups.push(groupKey);
      }
      await UserSettings.updateItems();
      UserSettings.items.collapsedGroups = [...this.collapsedGroups];
      await UserSettings.commitItems();
    },
    async setAllGroupsCollapsed(collapsed: boolean) {
      if (collapsed) {
        this.collapsedGroups = [
          ...this.availableGroups,
          ...(this.hasUngroupedEntries ? ["__ungrouped__"] : []),
        ];
      } else {
        this.collapsedGroups = [];
      }
      await UserSettings.updateItems();
      UserSettings.items.collapsedGroups = [...this.collapsedGroups];
      await UserSettings.commitItems();
    },
    async setEntryGroup(entry: OTPEntryInterface, group: string) {
      const cleaned = group.trim();
      const target = this.entries.find((item) => item.hash === entry.hash);
      if (!target) {
        return;
      }
      target.group = cleaned || undefined;
      if (
        this.groupFilter &&
        this.groupFilter !== "__ungrouped__" &&
        !this.availableGroups.includes(this.groupFilter)
      ) {
        this.groupFilter = "";
      }
      if (typeof target.update === "function") {
        await target.update();
      }
      await this.refreshExports();
    },
    async queueDelete(entry: OTPEntryInterface) {
      if (this.pendingUngroup) {
        await this.flushPendingUngroup();
      }
      if (this.pendingDelete) {
        await this.flushPendingDelete();
      }
      const timerId = setTimeout(() => {
        void this.flushPendingDelete();
      }, 6000);
      this.pendingDelete = { entry, timerId };
    },
    moveGroupOrder(groupName: string, direction: "up" | "down"): boolean {
      const ordered = [...this.availableGroups];
      const idx = ordered.indexOf(groupName);
      if (idx === -1) {
        return false;
      }
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= ordered.length) {
        return false;
      }
      [ordered[idx], ordered[targetIdx]] = [ordered[targetIdx], ordered[idx]];
      this.groupOrder = ordered;
      return true;
    },
    async queueUngroup(groupName: string) {
      if (!groupName || groupName === "__ungrouped__") {
        return;
      }
      if (this.pendingDelete) {
        await this.flushPendingDelete();
      }
      if (this.pendingUngroup) {
        await this.flushPendingUngroup();
      }
      const prevGroupOrder = [...this.availableGroups];
      const entryHashes: string[] = [];
      for (const entry of this.entries) {
        if (entry.group?.trim() === groupName) {
          entryHashes.push(entry.hash);
          entry.group = undefined;
        }
      }
      if (entryHashes.length === 0) {
        return;
      }
      const wasCollapsed = this.collapsedGroups.includes(groupName);
      const colIdx = this.collapsedGroups.indexOf(groupName);
      if (colIdx > -1) {
        this.collapsedGroups.splice(colIdx, 1);
      }
      this.groupOrder = this.groupOrder.filter((g) => g !== groupName);
      if (this.groupFilter === groupName) {
        this.groupFilter = "";
      }
      const timerId = setTimeout(() => {
        void this.flushPendingUngroup();
      }, 6000);
      this.pendingUngroup = {
        groupName,
        entryHashes,
        prevGroupOrder,
        wasCollapsed,
        timerId,
      };
    },
    undoUngroup() {
      const current = this.pendingUngroup;
      if (!current) {
        return;
      }
      clearTimeout(current.timerId);
      const hashSet = new Set(current.entryHashes);
      for (const entry of this.entries) {
        if (hashSet.has(entry.hash)) {
          entry.group = current.groupName;
        }
      }
      this.groupOrder = [...current.prevGroupOrder];
      if (
        current.wasCollapsed &&
        !this.collapsedGroups.includes(current.groupName)
      ) {
        this.collapsedGroups.push(current.groupName);
      }
      this.pendingUngroup = null;
    },
    async flushPendingUngroup() {
      const current = this.pendingUngroup;
      if (!current) {
        return;
      }
      clearTimeout(current.timerId);
      this.pendingUngroup = null;
      await UserSettings.updateItems();
      UserSettings.items.collapsedGroups = [...this.collapsedGroups];
      UserSettings.items.groupOrder = [...this.groupOrder];
      await UserSettings.commitItems();
      await EntryStorage.set(this.entries as never[]);
      await this.refreshExports();
    },
    undoDelete() {
      if (!this.pendingDelete) {
        return;
      }
      clearTimeout(this.pendingDelete.timerId);
      this.pendingDelete = null;
    },
    async flushPendingDelete() {
      const current = this.pendingDelete;
      if (!current) {
        return;
      }
      clearTimeout(current.timerId);
      const index = this.entries.findIndex(
        (entry) => entry.hash === current.entry.hash
      );
      if (index > -1) {
        this.entries.splice(index, 1);
      }
      this.pendingDelete = null;
      await current.entry.delete();
      await this.refreshExports();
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
    moveEntryInGroup(opts: { groupKey: string; from: number; to: number }) {
      const { groupKey, from, to } = opts;
      if (from === to || from < 0 || to < 0) {
        return;
      }
      const ordered = [...this.sortedEntries];
      const matchesGroup = (e: OTPEntryInterface) =>
        groupKey === "__ungrouped__"
          ? !e.group?.trim()
          : e.group?.trim() === groupKey;
      const groupItems = ordered.filter(matchesGroup);
      if (from >= groupItems.length || to >= groupItems.length) {
        return;
      }
      if (Boolean(groupItems[from].pinned) !== Boolean(groupItems[to].pinned)) {
        return;
      }
      const [moved] = groupItems.splice(from, 1);
      groupItems.splice(to, 0, moved);
      let groupCursor = 0;
      const rebuilt = ordered.map((entry) =>
        matchesGroup(entry) ? groupItems[groupCursor++] : entry
      );
      for (let i = 0; i < rebuilt.length; i++) {
        rebuilt[i].index = i;
      }
      this.entries = rebuilt;
    },
    moveEntryBetweenGroups(opts: {
      entryHash: string;
      targetGroupKey: string;
      toIndex: number;
    }) {
      const { entryHash, targetGroupKey, toIndex } = opts;
      const target = this.entries.find((e) => e.hash === entryHash);
      if (!target) {
        return;
      }
      const newGroup =
        targetGroupKey === "__ungrouped__" ? undefined : targetGroupKey;
      target.group = newGroup;

      const withoutMoved = this.sortedEntries.filter(
        (e) => e.hash !== entryHash
      );
      const matchesTarget = (e: OTPEntryInterface) =>
        targetGroupKey === "__ungrouped__"
          ? !e.group?.trim()
          : e.group?.trim() === targetGroupKey;
      const targetGroupItems = withoutMoved.filter(matchesTarget);
      const insertAt = Math.max(0, Math.min(toIndex, targetGroupItems.length));
      targetGroupItems.splice(insertAt, 0, target);

      let cursor = 0;
      const rebuilt = withoutMoved.map((e) =>
        matchesTarget(e) ? targetGroupItems[cursor++] : e
      );
      if (cursor < targetGroupItems.length) {
        rebuilt.push(...targetGroupItems.slice(cursor));
      }
      for (let i = 0; i < rebuilt.length; i++) {
        rebuilt[i].index = i;
      }
      this.entries = rebuilt;
      if (
        this.groupFilter &&
        this.groupFilter !== "__ungrouped__" &&
        !this.availableGroups.includes(this.groupFilter)
      ) {
        this.groupFilter = "";
      }
    },
    renameGroup(oldName: string, rawNewName: string): boolean {
      const trimmed = rawNewName.trim();
      if (!oldName || !trimmed || oldName === trimmed) {
        return false;
      }
      let changed = false;
      for (const entry of this.entries) {
        if (entry.group?.trim() === oldName) {
          entry.group = trimmed;
          changed = true;
        }
      }
      if (!changed) {
        return false;
      }
      const orderIdx = this.groupOrder.indexOf(oldName);
      if (orderIdx > -1) {
        this.groupOrder.splice(orderIdx, 1, trimmed);
        this.groupOrder = Array.from(new Set(this.groupOrder));
      }
      const idx = this.collapsedGroups.indexOf(oldName);
      if (idx > -1) {
        this.collapsedGroups.splice(idx, 1);
        if (!this.collapsedGroups.includes(trimmed)) {
          this.collapsedGroups.push(trimmed);
        }
      }
      if (this.groupFilter === oldName) {
        this.groupFilter = trimmed;
      }
      return true;
    },
    deleteGroup(groupName: string): boolean {
      if (!groupName || groupName === "__ungrouped__") {
        return false;
      }
      let changed = false;
      for (const entry of this.entries) {
        if (entry.group?.trim() === groupName) {
          entry.group = undefined;
          changed = true;
        }
      }
      if (!changed) {
        return false;
      }
      const idx = this.collapsedGroups.indexOf(groupName);
      if (idx > -1) {
        this.collapsedGroups.splice(idx, 1);
      }
      if (this.groupFilter === groupName) {
        this.groupFilter = "";
      }
      return true;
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
