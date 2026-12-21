import {
  decryptV4,
  deriveAesGcmKey,
  encryptV4,
  isV4Envelope,
} from "./crypto-v4";

export enum StorageLocation {
  Sync = "sync",
  Local = "local",
}

interface UserSettingsData {
  // local settings
  driveEncrypted?: boolean;
  driveFolder?: string;
  driveRefreshToken?: string;
  driveRevoked?: boolean;
  driveToken?: string;
  dropboxEncrypted?: boolean;
  dropboxRevoked?: boolean;
  dropboxToken?: string;
  encodedPhrase?: string;
  lastRemindingBackupTime?: number;
  offset?: number;
  oneDriveBusiness?: boolean;
  oneDriveEncrypted?: boolean;
  oneDriveRevoked?: boolean;
  oneDriveRefreshToken?: string;
  oneDriveToken?: string;
  storageLocation?: StorageLocation;

  // syncable settings
  advisorIgnoreList?: string[];
  autofill?: boolean;
  autolock?: number;
  avatarStyle?: "monochrome" | "colored";
  clipboardClearSeconds?: number;
  compactMode?: boolean;
  enableContextMenu?: boolean;
  popupWidth?: number;
  smartFilter?: boolean;
  theme?: string;
  zoom?: number;
}

// Maybe we can have a better way to define this
const LocalUserSettingsDataKeys = [
  "driveEncrypted",
  "driveFolder",
  "driveRefreshToken",
  "driveRevoked",
  "driveToken",
  "dropboxEncrypted",
  "dropboxRevoked",
  "dropboxToken",
  "encodedPhrase",
  "lastRemindingBackupTime",
  "offset",
  "oneDriveBusiness",
  "oneDriveEncrypted",
  "oneDriveRevoked",
  "oneDriveRefreshToken",
  "oneDriveToken",
  "storageLocation",
];

const OAUTH_TOKEN_KEYS = [
  "driveToken",
  "driveRefreshToken",
  "dropboxToken",
  "oneDriveToken",
  "oneDriveRefreshToken",
] as const;

type SessionCreds = {
  passwordHash: string;
  keyId: string;
};

async function getSessionCredentials(
  override?: SessionCreds | null
): Promise<SessionCreds | null> {
  if (override !== undefined) {
    return override && override.passwordHash && override.keyId
      ? override
      : null;
  }
  if (typeof chrome !== "undefined" && chrome.storage?.session?.get) {
    const {
      cachedPassphrase,
      cachedKeyId,
    } = await chrome.storage.session.get();
    if (
      typeof cachedPassphrase === "string" &&
      cachedPassphrase &&
      typeof cachedKeyId === "string" &&
      cachedKeyId
    ) {
      return { passwordHash: cachedPassphrase, keyId: cachedKeyId };
    }
  }
  return null;
}

async function decryptStoredTokens(
  data: UserSettingsData,
  creds: SessionCreds | null
): Promise<void> {
  if (!creds) {
    return;
  }
  let aesKey: CryptoKey | null = null;
  for (const keyName of OAUTH_TOKEN_KEYS) {
    const val = data[keyName];
    if (typeof val !== "string" || !isV4Envelope(val)) {
      continue;
    }
    try {
      if (!aesKey) {
        aesKey = await deriveAesGcmKey(creds.passwordHash, creds.keyId);
      }
      const decrypted = await decryptV4(val, aesKey);
      data[keyName] = decrypted || undefined;
    } catch {
      data[keyName] = undefined;
    }
  }
}

async function encryptTokensForStorage(
  data: UserSettingsData,
  creds: SessionCreds | null
): Promise<UserSettingsData> {
  const copy: UserSettingsData = JSON.parse(JSON.stringify(data));
  if (!creds) {
    return copy;
  }
  let aesKey: CryptoKey | null = null;
  for (const keyName of OAUTH_TOKEN_KEYS) {
    const val = copy[keyName];
    if (typeof val !== "string" || !val || isV4Envelope(val)) {
      continue;
    }
    if (!aesKey) {
      aesKey = await deriveAesGcmKey(creds.passwordHash, creds.keyId);
    }
    copy[keyName] = await encryptV4(val, aesKey);
  }
  return copy;
}

export class UserSettings {
  static items: UserSettingsData = {};

  static async updateItems(credsOverride?: SessionCreds | null) {
    const items = await UserSettings.getAllItems();
    const creds = await getSessionCredentials(credsOverride);
    await decryptStoredTokens(items, creds);
    UserSettings.items = items;
  }

  static async migratePlaintextTokens(passwordHash: string, keyId: string) {
    const creds = passwordHash && keyId ? { passwordHash, keyId } : null;
    if (!creds) {
      return;
    }
    const raw = await UserSettings.getAllItems();
    const hasPlaintext = OAUTH_TOKEN_KEYS.some((k) => {
      const val = raw[k];
      return typeof val === "string" && val.length > 0 && !isV4Envelope(val);
    });
    if (hasPlaintext) {
      UserSettings.items = raw;
      await decryptStoredTokens(UserSettings.items, creds);
      await UserSettings.commitItems(creds);
    } else {
      await decryptStoredTokens(raw, creds);
      UserSettings.items = raw;
    }
  }

  static async reencryptTokens(passwordHash: string, keyId: string) {
    const creds = passwordHash && keyId ? { passwordHash, keyId } : null;
    await UserSettings.commitItems(creds);
  }

  static async convertFromLocalStorage(
    data: Storage,
    location: StorageLocation
  ) {
    const settings: UserSettingsData = {};

    for (const key in data) {
      if (isBooleanOption(key)) {
        settings[key] = data[key] === "true";
      } else if (isNumberOption(key)) {
        settings[key] = Number(data[key]);
      } else if (isJSONOption(key)) {
        settings[key] = JSON.parse(data[key]);
      } else {
        settings[key as keyof UserSettingsData] = data[key];
      }
    }

    settings.storageLocation = location;
    UserSettings.items = settings;
    await UserSettings.commitItems();
  }

  static async commitItems(credsOverride?: SessionCreds | null) {
    const storageLocation =
      UserSettings.items.storageLocation || StorageLocation.Local;
    const creds = await getSessionCredentials(credsOverride);
    const prepared = await encryptTokensForStorage(UserSettings.items, creds);

    if (storageLocation === StorageLocation.Local) {
      await chrome.storage[storageLocation].set({
        // JSON.parse(JSON.stringify()) strips functions (e.g. getItem, setItem, ...) which may have been added to the object.
        // Without this, a crash may occur as chrome.storage throws an error when trying to serialize a function.
        UserSettings: prepared,
      });
    } else {
      const { syncableSettings, localSettings } = UserSettings.splitSettings(
        prepared
      );

      await Promise.all([
        chrome.storage[StorageLocation.Local].set({
          UserSettings: localSettings,
        }),
        chrome.storage[StorageLocation.Sync].set({
          UserSettings: syncableSettings,
        }),
      ]);
    }

    await UserSettings.updateItems(credsOverride);
  }

  static async removeItem(key: keyof UserSettingsData) {
    const localSettings = await UserSettings.getStorageData(
      StorageLocation.Local
    );
    const storageLocation =
      localSettings.storageLocation || StorageLocation.Local;

    const location = LocalUserSettingsDataKeys.includes(key)
      ? StorageLocation.Local
      : storageLocation;
    const storageData: UserSettingsData =
      (await chrome.storage[location].get("UserSettings"))?.UserSettings || {};
    delete storageData[key];

    UserSettings.items = storageData;

    await UserSettings.commitItems();
  }

  private static async getStorageData(location: StorageLocation) {
    const storageData: UserSettingsData =
      (await chrome.storage[location].get("UserSettings"))?.UserSettings || {};

    return storageData;
  }

  private static splitSettings(storageData: UserSettingsData) {
    const syncableSettings: UserSettingsData = Object.assign({}, storageData);
    const localSettings: UserSettingsData = Object.assign({}, storageData);

    let key: keyof UserSettingsData;
    for (key in storageData) {
      if (LocalUserSettingsDataKeys.includes(key)) {
        delete syncableSettings[key];
      } else {
        delete localSettings[key];
      }
    }

    return {
      syncableSettings,
      localSettings,
    };
  }

  private static async getAllItems() {
    const localSettings = await UserSettings.getStorageData(
      StorageLocation.Local
    );
    const storageLocation =
      localSettings.storageLocation || StorageLocation.Local;

    if (storageLocation === StorageLocation.Local) {
      return localSettings;
    }

    const syncableSettings = await UserSettings.getStorageData(
      StorageLocation.Sync
    );
    return { ...syncableSettings, ...localSettings };
  }
}

type BooleanOption =
  | "autofill"
  | "compactMode"
  | "driveEncrypted"
  | "driveRevoked"
  | "dropboxEncrypted"
  | "dropboxRevoked"
  | "enableContextMenu"
  | "oneDriveBusiness"
  | "oneDriveEncrypted"
  | "oneDriveRevoked"
  | "smartFilter";

type NumberOption =
  | "autolock"
  | "clipboardClearSeconds"
  | "lastRemindingBackupTime"
  | "offset"
  | "popupWidth"
  | "zoom";

type JSONOption = "advisorIgnoreList";

function isBooleanOption(key: string): key is BooleanOption {
  return [
    "autofill",
    "compactMode",
    "driveEncrypted",
    "driveRevoked",
    "dropboxEncrypted",
    "dropboxRevoked",
    "enableContextMenu",
    "oneDriveBusiness",
    "oneDriveEncrypted",
    "oneDriveRevoked",
    "smartFilter",
  ].includes(key);
}

function isNumberOption(key: string): key is NumberOption {
  return [
    "autolock",
    "clipboardClearSeconds",
    "lastRemindingBackupTime",
    "offset",
    "popupWidth",
    "zoom",
  ].includes(key);
}

function isJSONOption(key: string): key is JSONOption {
  return ["advisorIgnoreList"].includes(key);
}
