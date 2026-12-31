import { Encryption } from "./encryption";
import { OTPEntry, OTPType, OTPAlgorithm, CodeState } from "./otp";
import { StorageLocation, UserSettings } from "./settings";
import { DataType } from "./otp";
import { getNextDefaultIssuer } from "../utils";
export class BrowserStorage {
  private static async getStorageLocation(): Promise<StorageLocation> {
    await UserSettings.updateItems();
    const managedLocation = await ManagedStorage.get<StorageLocation>(
      "storageArea"
    );
    if (
      managedLocation === StorageLocation.Sync ||
      managedLocation === StorageLocation.Local
    ) {
      if (UserSettings.items.storageLocation !== managedLocation) {
        UserSettings.items.storageLocation = managedLocation;
        UserSettings.commitItems();
      }
      return managedLocation;
    }

    return UserSettings.items.storageLocation || StorageLocation.Local;
  }

  static async get() {
    const storageLocation = await this.getStorageLocation();
    const removeOtherData = function (items: Record<string, unknown>): void {
      delete items.key;
      delete items.LocalStorage;

      for (const itemId in items) {
        const item = items[itemId];

        if (
          item !== null &&
          typeof item === "object" &&
          "dataType" in item &&
          item.dataType === "Key"
        ) {
          delete items[itemId];
        }
      }
    };

    let items = {} as { [key: string]: OTPStorage };

    if (storageLocation === "local") {
      items = await chrome.storage.local.get();
    } else if (storageLocation === "sync") {
      items = await chrome.storage.sync.get();
    }

    removeOtherData(items);

    return items;
  }

  static async getKeys(): Promise<OldKey | Key[]> {
    const storageLocation = await this.getStorageLocation();

    const data = (await chrome.storage[storageLocation].get()) as Record<
      string,
      unknown
    >;

    // Return old key first, so we know to run a migration
    if (data && typeof data === "object" && "key" in data) {
      if (isOldKey(data.key)) {
        return data.key;
      } else {
        console.error("'key' is malformed!");
      }
    }

    const keys: Key[] = [];
    if (data && typeof data === "object") {
      for (const record in data) {
        const key = data[record];
        if (isKey(key)) {
          keys.push(key);
        }
      }
    }

    return keys;
  }

  static async getReservedStorageKeys(): Promise<Set<string>> {
    const storageLocation = await this.getStorageLocation();
    const rawStorage = (await chrome.storage[storageLocation].get()) as Record<
      string,
      unknown
    >;
    const reserved = new Set<string>(["key", "UserSettings", "LocalStorage"]);
    if (rawStorage && typeof rawStorage === "object") {
      for (const recordKey of Object.keys(rawStorage)) {
        const record = rawStorage[recordKey];
        if (isKey(record)) {
          reserved.add(recordKey);
          reserved.add(record.id);
        }
      }
    }
    return reserved;
  }

  static async set(data: object) {
    const storageLocation = await this.getStorageLocation();
    try {
      if (storageLocation === StorageLocation.Local) {
        await chrome.storage.local.set(data);
      } else if (storageLocation === StorageLocation.Sync) {
        await chrome.storage.sync.set(data);
      }
    } catch (error) {
      console.error("Storage write failed", storageLocation, error);
      throw new Error(
        storageLocation === StorageLocation.Sync
          ? "Browser sync storage is full. Switch to local storage in Preferences."
          : "Storage write failed: " + String(error)
      );
    }
    return;
  }

  static async remove(data: string | string[]) {
    const storageLocation = await this.getStorageLocation();
    if (storageLocation === "local") {
      await chrome.storage.local.remove(data);
    } else if (storageLocation === "sync") {
      await chrome.storage.sync.remove(data);
    }
    return;
  }

  // Use for Chrome only.
  // https://github.com/Authenticator-Extension/Authenticator/issues/412
  // Rewrite the active area so Chromium's LevelDB drops old values from its
  // logs. Keep a copy in memory-only session storage until set() finishes so
  // restoreInterruptedClearLogs() can recover if the worker stops mid-rewrite.
  static async clearLogs() {
    const storageLocation = await this.getStorageLocation();
    const area = chrome.storage[storageLocation];
    const data = await area.get();
    if (chrome.storage.session?.set) {
      await chrome.storage.session.set({
        clearLogsBackup: { storageLocation, data },
      });
    }
    await area.clear();
    await area.set(data);
    if (chrome.storage.session?.remove) {
      await chrome.storage.session.remove("clearLogsBackup");
    }
  }

  static async restoreInterruptedClearLogs() {
    if (!chrome.storage.session?.get) {
      return;
    }
    const { clearLogsBackup } = (await chrome.storage.session.get(
      "clearLogsBackup"
    )) as {
      clearLogsBackup?: {
        storageLocation?: unknown;
        data?: Record<string, unknown>;
      };
    };
    if (
      !clearLogsBackup ||
      (clearLogsBackup.storageLocation !== StorageLocation.Local &&
        clearLogsBackup.storageLocation !== StorageLocation.Sync)
    ) {
      return;
    }
    await chrome.storage[clearLogsBackup.storageLocation].set(
      clearLogsBackup.data || {}
    );
    await chrome.storage.session.remove("clearLogsBackup");
  }
}

export function isOldKey(key: unknown): key is OldKey {
  return Boolean(
    key &&
      typeof key === "object" &&
      "enc" in key &&
      "hash" in key &&
      key.enc &&
      key.hash &&
      typeof key.enc === "string" &&
      typeof key.hash === "string"
  );
}

function isKey(key: unknown): key is Key {
  return Boolean(
    key &&
      typeof key === "object" &&
      "dataType" in key &&
      "id" in key &&
      "salt" in key &&
      key.dataType === "Key" &&
      key.id &&
      key.salt &&
      typeof key.id === "string" &&
      typeof key.salt === "string"
  );
}

function parseOTPType(raw: string | undefined): OTPType {
  if (!raw) {
    return OTPType.totp;
  }
  const trimmed = String(raw).trim();
  const numeric = Number(trimmed);
  if (Number.isInteger(numeric) && OTPType[numeric]) {
    return numeric as OTPType;
  }
  const lower = trimmed.toLowerCase();
  if (
    Object.prototype.hasOwnProperty.call(OTPType, lower) &&
    typeof OTPType[lower as keyof typeof OTPType] === "number"
  ) {
    return (OTPType[lower as keyof typeof OTPType] as unknown) as OTPType;
  }
  return OTPType.totp;
}

function parseOTPAlgorithm(raw: string | undefined): OTPAlgorithm {
  if (!raw) {
    return OTPAlgorithm.SHA1;
  }
  const trimmed = String(raw).trim();
  const numeric = Number(trimmed);
  if (Number.isInteger(numeric) && OTPAlgorithm[numeric]) {
    return numeric as OTPAlgorithm;
  }
  const upper = trimmed.toUpperCase();
  if (
    Object.prototype.hasOwnProperty.call(OTPAlgorithm, upper) &&
    typeof OTPAlgorithm[upper as keyof typeof OTPAlgorithm] === "number"
  ) {
    return (OTPAlgorithm[
      upper as keyof typeof OTPAlgorithm
    ] as unknown) as OTPAlgorithm;
  }
  return OTPAlgorithm.SHA1;
}

export class EntryWriteRefusedError extends Error {
  constructor(
    message: string,
    readonly messageKey: "import_requires_password" | "import_error_password"
  ) {
    super(message);
    this.name = "EntryWriteRefusedError";
  }
}

export class EntryStorage {
  private static async getOTPStorageFromEntry(
    entry: OTPEntry,
    unencrypted?: boolean
  ): Promise<OTPStorage> {
    let secret: string;
    if (!entry.secret && entry.encData && entry.keyId) {
      return {
        dataType: DataType.EncOTPStorage,
        keyId: entry.keyId,
        data: entry.encData,
        index: entry.index,
      };
    } else if (entry.secret) {
      secret = entry.secret;
    } else {
      secret = "";
      console.warn("Invalid entry", entry?.hash);
    }

    let encrypted = entry.encryption?.getEncryptionStatus() || false;

    if (unencrypted && entry.secret) {
      secret = entry.secret;
      encrypted = false;
    }

    const storageItem: RawOTPStorage = {
      encrypted,
      hash: entry.hash,
      index: entry.index,
      type: OTPType[entry.type],
      secret,
    };

    if (entry.pinned) {
      storageItem.pinned = true;
    }

    if (entry.group && entry.group.trim()) {
      storageItem.group = entry.group.trim();
    }

    if (entry.note && entry.note.trim()) {
      storageItem.note = entry.note.trim();
    }

    if (entry.icon && entry.icon.trim()) {
      storageItem.icon = entry.icon.trim();
    }

    if (entry.type === OTPType.hotp || entry.type === OTPType.hhex) {
      storageItem.counter = entry.counter;
    }

    if (entry.period && entry.period !== 30) {
      storageItem.period = entry.period;
    }

    if (entry.issuer) {
      storageItem.issuer = entry.issuer;
    }

    if (entry.account) {
      storageItem.account = entry.account;
    }

    if (entry.digits && entry.digits !== 6) {
      storageItem.digits = entry.digits;
    }

    if (entry.algorithm && entry.algorithm !== OTPAlgorithm.SHA1) {
      storageItem.algorithm = OTPAlgorithm[entry.algorithm];
    }

    // A plaintext export must not carry keyId: importers treat keyId as
    // "encrypted, ask for the password".
    if (!unencrypted && entry.encryption?.getEncryptionKeyId()) {
      storageItem.keyId = entry.encryption.getEncryptionKeyId();
    }

    storageItem.dataType = DataType.OTPStorage;

    if (
      !unencrypted &&
      encrypted &&
      entry.encryption?.getEncryptionStatus() &&
      entry.encryption.getEncryptionKeyId()
    ) {
      const encData = await entry.encryption.getEncryptedString(
        JSON.stringify(storageItem)
      );
      return {
        dataType: DataType.EncOTPStorage,
        data: encData,
        keyId: entry.encryption.getEncryptionKeyId(),
        index: entry.index,
      };
    } else if (encrypted) {
      console.error("Could not encrypt malformed entry:", entry?.hash);
    }

    return storageItem;
  }

  private static ensureUniqueIndex(data: { [hash: string]: OTPStorage }) {
    const tempEntryArray: [hash: string, storage: OTPStorage][] = [];

    for (const hash of Object.keys(data)) {
      if (
        hash === "UserSettings" ||
        (data[hash] as { dataType: string }).dataType === "Key" ||
        !this.isValidEntry(data, hash)
      ) {
        continue;
      }
      tempEntryArray.push([hash, data[hash]]);
    }

    tempEntryArray.sort((a, b) => {
      return a[1].index - b[1].index;
    });

    const newData: { [hash: string]: OTPStorage } = {};
    for (let i = 0; i < tempEntryArray.length; i++) {
      const [hash, entry] = tempEntryArray[i];
      newData[hash] = { ...entry, index: i };
    }

    return newData;
  }

  private static isOTPStorage(entry: unknown) {
    if (typeof entry !== "object") {
      return false;
    }

    if (!entry || !("secret" in entry || "data" in entry)) {
      return false;
    }

    return true;
  }

  private static isValidEntry(
    _data: { [hash: string]: OTPStorage },
    hash: string
  ) {
    if (typeof _data[hash] !== "object") {
      console.log('Key "' + hash + '" is not an object');
      return false;
    } else {
      if (!this.isOTPStorage(_data[hash])) {
        console.log('Key "' + hash + '" is not OTPStorage');
        return false;
      }
      return true;
    }
  }

  static async hasEncryptionKey(): Promise<boolean> {
    const keys = await BrowserStorage.getKeys();
    if (isOldKey(keys)) {
      return true;
    } else {
      return keys.length !== 0;
    }
  }

  static async getExport(data: OTPEntryInterface[], encrypted?: boolean) {
    try {
      const exportData: { [hash: string]: OTPStorage } = {};
      for (const entry of data) {
        // Skip unable-decrypted data
        if (entry.code === CodeState.Encrypted || !entry.secret) {
          continue;
        }

        exportData[entry.hash] = await this.getOTPStorageFromEntry(
          entry,
          !encrypted
        );
      }
      return exportData;
    } catch (error) {
      return error;
    }
  }

  static async backupGetExport(encryption: Encryption, encrypted?: boolean) {
    const entries = await EntryStorage.get();
    if (encryption.getEncryptionStatus()) {
      await Promise.all(
        entries.map((entry) => entry.applyEncryption(encryption))
      );
    }

    const exportEntries: OTPEntry[] = [];
    for (const entry of entries) {
      if (!entry.secret) {
        continue;
      }
      if (encrypted && encryption.getEncryptionStatus()) {
        entry.changeEncryption(encryption);
      }
      exportEntries.push(entry);
    }

    const exportResult = await EntryStorage.getExport(exportEntries, encrypted);
    const _data: { [hash: string]: OTPStorage | Key } =
      exportResult &&
      typeof exportResult === "object" &&
      !(exportResult instanceof Error)
        ? (exportResult as { [hash: string]: OTPStorage })
        : {};

    if (encrypted && encryption.getEncryptionStatus()) {
      const keys = await BrowserStorage.getKeys();
      if (isOldKey(keys)) {
        Object.assign(_data, { key: keys });
      } else {
        for (const key of keys) {
          Object.assign(_data, { [key.id]: key });
        }
      }
    }
    return _data;
  }

  private static async assertCanWriteEntries(
    encryption?: EncryptionInterface
  ): Promise<void> {
    const hasKey = await this.hasEncryptionKey();
    if (!hasKey) {
      const enforcePassword = await ManagedStorage.get(
        "enforcePassword",
        false
      );
      if (enforcePassword) {
        throw new EntryWriteRefusedError(
          "enforcePassword policy requires a password before adding accounts",
          "import_requires_password"
        );
      }
      return;
    }
    if (!encryption?.getEncryptionStatus()) {
      throw new EntryWriteRefusedError(
        "Vault must be unlocked before writing entries",
        "import_error_password"
      );
    }
  }

  static async import(
    encryption: Encryption,
    data: { [hash: string]: RawOTPStorage }
  ) {
    await this.assertCanWriteEntries(encryption);
    const reservedKeys = await BrowserStorage.getReservedStorageKeys();
    let _data = await BrowserStorage.get();
    for (const hash of Object.keys(data)) {
      // never trust data import from user
      // data must be decrypted before calling this method
      if (!data[hash].secret || data[hash].encrypted) {
        console.warn(
          `Skipping imported entry "${hash}": missing secret or still encrypted.`
        );
        continue;
      }

      const rawAlgorithm = data[hash].algorithm;
      const entryData: {
        account: string;
        encrypted: false;
        index: number;
        issuer: string;
        secret: string;
        type: OTPType;
        counter: number;
        period: number;
        hash: string;
        digits: number;
        algorithm: OTPAlgorithm;
        pinned: boolean;
        group?: string;
        note?: string;
        icon?: string;
      } = {
        type: parseOTPType(data[hash].type),
        index: data[hash].index || 0,
        issuer: data[hash].issuer || "",
        account: data[hash].account || "",
        encrypted: false,
        secret: data[hash].secret,
        counter: data[hash].counter || 0,
        period: data[hash].period || 30,
        digits: data[hash].digits || 6,
        algorithm: parseOTPAlgorithm(rawAlgorithm),
        pinned: data[hash].pinned || false,
        group: data[hash].group?.trim() || undefined,
        note: data[hash].note?.trim() || undefined,
        icon: data[hash].icon?.trim() || undefined,
        hash: data[hash].hash || hash,
      };

      if (isNaN(entryData.period) || entryData.period <= 0) {
        entryData.period = 30;
      }

      // If invalid digits, then use default.
      if (entryData.digits > 10 || entryData.digits < 1) {
        entryData.digits = 6;
      }

      // If invalid algorithm, then use default
      if (!OTPAlgorithm[entryData.algorithm]) {
        entryData.algorithm = OTPAlgorithm.SHA1;
      }

      if (/^(blz-|bliz-)/.test(entryData.secret)) {
        const secretMatches = entryData.secret.match(/^(blz-|bliz-)(.*)/);
        if (secretMatches && secretMatches.length >= 3) {
          entryData.secret = secretMatches[2];
          entryData.type = OTPType.battle;
        }
      }

      if (/^stm-/.test(entryData.secret)) {
        const secretMatches = entryData.secret.match(/^stm-(.*)/);
        if (secretMatches && secretMatches.length >= 2) {
          entryData.secret = secretMatches[1];
          entryData.type = OTPType.steam;
        }
      }

      if (
        !/^[a-z2-7]+=*$/i.test(entryData.secret) &&
        /^[0-9a-f]+$/i.test(entryData.secret) &&
        entryData.type === OTPType.totp
      ) {
        entryData.type = OTPType.hex;
      }

      if (
        !/^[a-z2-7]+=*$/i.test(entryData.secret) &&
        /^[0-9a-f]+$/i.test(entryData.secret) &&
        entryData.type === OTPType.hotp
      ) {
        entryData.type = OTPType.hhex;
      }

      // not a valid / old hash, or collides with a reserved/Key storage key
      const uuidRe = /^[a-f0-9]{8}-?[a-f0-9]{4}-?4[a-f0-9]{3}-?[89ab][a-f0-9]{3}-?[a-f0-9]{12}$/i;
      if (!uuidRe.test(entryData.hash) || reservedKeys.has(entryData.hash)) {
        do {
          entryData.hash = crypto.randomUUID();
        } while (reservedKeys.has(entryData.hash));
      }

      if (!entryData.issuer || !entryData.issuer.trim()) {
        const existing = Object.values(_data)
          .filter(
            (item): item is RawOTPStorage =>
              typeof item === "object" && item !== null && "issuer" in item
          )
          .map((item) => ({ issuer: item.issuer }));
        entryData.issuer = getNextDefaultIssuer(existing);
      }

      const entry = new OTPEntry(entryData, encryption);
      _data[entryData.hash] = await this.getOTPStorageFromEntry(entry);
    }
    _data = this.ensureUniqueIndex(_data);
    await BrowserStorage.set(_data);
  }

  static async add(entry: OTPEntry) {
    await this.assertCanWriteEntries(entry.encryption);
    await BrowserStorage.set({
      [entry.hash]: await this.getOTPStorageFromEntry(entry),
    });
  }

  static async update(entry: OTPEntry) {
    let _data = await BrowserStorage.get();
    if (!Object.prototype.hasOwnProperty.call(_data, entry.hash)) {
      throw new Error("Entry to change does not exist.");
    }
    const storageItem = await this.getOTPStorageFromEntry(entry);
    _data[entry.hash] = storageItem;
    _data = this.ensureUniqueIndex(_data);
    await BrowserStorage.set(_data);
  }

  static async set(entries: OTPEntry[]) {
    let _data = await BrowserStorage.get();
    for (const entry of entries) {
      const storageItem = await this.getOTPStorageFromEntry(entry);
      _data[entry.hash] = storageItem;
    }
    _data = this.ensureUniqueIndex(_data);
    await BrowserStorage.set(_data);
  }

  static async get() {
    const _data = await BrowserStorage.get();
    const data: OTPEntry[] = [];

    for (const hash of Object.keys(_data)) {
      if (
        hash === "UserSettings" ||
        (_data[hash] as { dataType: string }).dataType === "Key" ||
        !this.isValidEntry(_data, hash)
      ) {
        continue;
      }

      const entryData = _data[hash];

      if (entryData.dataType === "EncOTPStorage") {
        data.push(
          new OTPEntry({
            encrypted: true,
            encData: entryData.data,
            keyId: entryData.keyId,
            hash,
            index: entryData.index,
          })
        );
        continue;
      }

      if (!entryData.hash) {
        entryData.hash = hash;
      }

      if (!entryData.type) {
        entryData.type = OTPType[OTPType.totp];
      }

      let type: OTPType;
      switch (entryData.type) {
        case "totp":
        case "hotp":
        case "battle":
        case "steam":
        case "hex":
        case "hhex":
          type = OTPType[entryData.type];
          break;
        default:
          // we need correct the type here
          // and save it
          type = OTPType.totp;
          entryData.type = OTPType[OTPType.totp];
      }

      let period: number | undefined;
      if (
        entryData.type === OTPType[OTPType.totp] &&
        entryData.period &&
        entryData.period > 0
      ) {
        period = entryData.period;
      }

      const entry = new OTPEntry({
        account: entryData.account,
        encrypted: entryData.encrypted,
        hash: entryData.hash,
        index: entryData.index,
        issuer: entryData.issuer,
        secret: entryData.secret,
        type,
        counter: entryData.counter,
        period,
        digits: entryData.digits ? Number(entryData.digits) : undefined,
        // @ts-expect-error - it's fine if this ends up undefined
        algorithm: OTPAlgorithm[entryData.algorithm],
        pinned: entryData.pinned,
        group: entryData.group?.trim() || undefined,
        note: entryData.note?.trim() || undefined,
        icon: entryData.icon?.trim() || undefined,
      });

      data.push(entry);
    }

    data.sort((a, b) => {
      return a.index - b.index;
    });

    return data;
  }

  static async remove(hash: string) {
    await BrowserStorage.remove(hash);
  }

  static async delete(entry: OTPEntry) {
    let _data = await BrowserStorage.get();
    if (Object.prototype.hasOwnProperty.call(_data, entry.hash)) {
      delete _data[entry.hash];
    }
    _data = this.ensureUniqueIndex(_data);
    await BrowserStorage.remove(entry.hash);
    await BrowserStorage.set(_data);
  }
}

export class ManagedStorage {
  static get<T>(key: string): T | undefined;
  static get<T>(key: string, defaultValue: T): T;
  static get<T>(key: string, defaultValue?: T) {
    const managedStoragePromise = new Promise(
      (resolve: (result: T | undefined) => void) => {
        if (chrome.storage.managed) {
          chrome.storage.managed.get((data) => {
            if (chrome.runtime.lastError) {
              return resolve(defaultValue);
            }
            if (data) {
              if (data[key]) {
                return resolve(data[key]);
              }
            }
            return resolve(defaultValue);
          });
        } else {
          // no available in Safari
          resolve(defaultValue);
        }
      }
    );

    const timeoutPromise = new Promise((resolve) => {
      setTimeout(() => resolve(defaultValue), 10);
    });

    return Promise.race([managedStoragePromise, timeoutPromise]);
  }
}
