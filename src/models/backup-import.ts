import { Encryption } from "./encryption";
import { decryptV4, deriveAesGcmKey, isV4Envelope } from "./crypto-v4";
import { legacyDecrypt } from "./legacy-decrypt";
import { argonHash, argonVerify } from "./password";
import { EntryStorage } from "./storage";
import { normalizeImportKeys } from "./import-keys";
import { getOTPAuthPerLineFromOPTAuthMigration } from "./migration";
import { parseOtpAuthUri } from "./otpauth";

export { normalizeImportKeys };

export async function countExistingUpdates(
  incoming: { [hash: string]: RawOTPStorage },
  encryption?: Encryption
): Promise<{ overwriteCount: number; duplicateTokenCount: number }> {
  const currentEntries = await EntryStorage.get();
  if (encryption?.getEncryptionStatus()) {
    await Promise.all(
      currentEntries.map((entry) => entry.applyEncryption(encryption))
    );
  }
  const existingHashes = new Set(currentEntries.map((e) => e.hash));
  const existingSecrets = new Set(
    currentEntries
      .map((e) => e.secret?.trim().toUpperCase())
      .filter((s): s is string => Boolean(s))
  );

  let overwriteCount = 0;
  let duplicateTokenCount = 0;
  for (const [h, item] of Object.entries(incoming)) {
    if (existingHashes.has(item.hash || h)) {
      overwriteCount += 1;
    } else {
      const normSecret = item.secret?.trim().toUpperCase();
      if (normSecret && existingSecrets.has(normSecret)) {
        duplicateTokenCount += 1;
      }
    }
  }
  return { overwriteCount, duplicateTokenCount };
}

export async function decryptBackupData(
  backupData: { [hash: string]: OTPStorage | Key },
  passphrase: string | null
) {
  const decryptedBackupData: { [hash: string]: RawOTPStorage } = {};
  const keys: Map<string, string | null> = new Map();
  for (const hash in backupData) {
    const unknownStorageItem = backupData[hash];
    if (
      typeof unknownStorageItem !== "object" ||
      unknownStorageItem.dataType === "Key"
    ) {
      continue;
    }
    let storageItem: RawOTPStorage;
    if (unknownStorageItem.dataType === "EncOTPStorage") {
      if (!passphrase) {
        continue;
      }

      if (!keys.has(unknownStorageItem.keyId)) {
        keys.set(
          unknownStorageItem.keyId,
          await findAndUnlockKey(
            backupData,
            unknownStorageItem.keyId,
            passphrase
          )
        );
      }
      const decryptKey = keys.get(unknownStorageItem.keyId);
      if (!decryptKey) {
        // wrong password for key
        continue;
      }

      let decryptedJson: string | null = null;
      if (isV4Envelope(unknownStorageItem.data)) {
        const key = await deriveAesGcmKey(decryptKey, unknownStorageItem.keyId);
        decryptedJson = await decryptV4(unknownStorageItem.data, key);
      } else if (typeof unknownStorageItem.data === "string") {
        // Upstream Authenticator (crypto-js AES-256-CBC "Salted__" framing)
        decryptedJson = await legacyDecrypt(
          unknownStorageItem.data,
          decryptKey
        );
      }
      if (!decryptedJson) {
        continue;
      }

      storageItem = {
        ...unknownStorageItem,
        ...JSON.parse(decryptedJson),
        encrypted: false,
      };
    } else {
      storageItem = unknownStorageItem;
    }
    if (!storageItem.secret || storageItem.encrypted) {
      continue;
    }
    decryptedBackupData[hash] = storageItem;
  }
  return decryptedBackupData;
}

async function findAndUnlockKey(
  importData: { [key: string]: OTPStorage | Key },
  keyId: string,
  password: string
): Promise<string | null> {
  if (!(keyId in importData)) {
    return null;
  }

  const key = importData[keyId];
  if (key.dataType !== "Key" || key.id !== keyId) {
    return null;
  }

  const paramMatch = /^\$argon2id\$v=19\$m=(16384|19456),t=(1|2),p=1\$/.exec(
    key.hash
  );
  const memKiB = paramMatch ? Number(paramMatch[1]) : undefined;
  const time = paramMatch ? Number(paramMatch[2]) : undefined;

  const rawHash = await argonHash(password, key.salt, memKiB, time);
  if (!rawHash) {
    throw new Error("argon2 did not return a hash!");
  }

  // https://passlib.readthedocs.io/en/stable/lib/passlib.hash.argon2.html#format-algorithm
  const possibleHash = rawHash.split("$")[5];
  if (!possibleHash) {
    throw new Error("argon2 did not return a hash!");
  }

  // verify user password by comparing their password hash with the
  // hash of their password's hash
  const isCorrectPassword = await argonVerify(possibleHash, key.hash);

  if (!isCorrectPassword) {
    return null;
  }

  return possibleHash;
}

export async function getEntryDataFromOTPAuthPerLine(importCode: string) {
  const lines = importCode.split("\n");
  const exportData: { [hash: string]: RawOTPStorage } = {};
  let failedCount = 0;
  let succeededCount = 0;
  for (let item of lines) {
    item = item.trim();
    if (item.startsWith("otpauth-migration:")) {
      const migrationData = getOTPAuthPerLineFromOPTAuthMigration(item);
      for (const line of migrationData) {
        lines.push(line);
      }
      continue;
    }
    if (!item.startsWith("otpauth:")) {
      continue;
    }

    const parsed = parseOtpAuthUri(item);
    if (!parsed.ok) {
      failedCount++;
      continue;
    }

    exportData[parsed.entry.hash] = parsed.entry;
    succeededCount++;
  }

  return { exportData, failedCount, succeededCount };
}
