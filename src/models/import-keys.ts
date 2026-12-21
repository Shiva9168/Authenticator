export function normalizeImportKeys(importData: {
  key?: unknown;
  enc?: unknown;
  hash?: unknown;
  [k: string]: unknown;
}) {
  if (Object.prototype.hasOwnProperty.call(importData, "key")) {
    const rawKey = importData.key as (Key & { [id: string]: Key }) | undefined;
    delete importData.key;
    if (rawKey && typeof rawKey === "object") {
      if (rawKey.dataType === "Key" && rawKey.id) {
        importData[rawKey.id] = rawKey;
      } else {
        for (const keyId of Object.keys(rawKey)) {
          const candidate = rawKey[keyId];
          if (
            candidate &&
            typeof candidate === "object" &&
            candidate.dataType === "Key"
          ) {
            importData[keyId] = candidate;
          }
        }
      }
    }
  } else if (importData.enc && importData.hash) {
    delete importData.hash;
    delete importData.enc;
  }
}
