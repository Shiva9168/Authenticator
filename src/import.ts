import { createApp } from "vue";
import ImportView from "./components/Import.vue";
import CommonComponents from "./components/common/index";
import { loadI18nMessages } from "./store/i18n";

import { Encryption } from "./models/encryption";
import { EntryStorage } from "./models/storage";
import { UserSettings } from "./models/settings";
import {
  countExistingUpdates,
  decryptBackupData,
  getEntryDataFromOTPAuthPerLine,
  normalizeImportKeys,
} from "./models/backup-import";
import { applyDocumentTheme } from "./utils";
import { reloadOnLock } from "./lock-watch";

export {
  countExistingUpdates,
  decryptBackupData,
  getEntryDataFromOTPAuthPerLine,
  normalizeImportKeys,
};

async function init() {
  const i18n = await loadI18nMessages();
  await UserSettings.updateItems();
  applyDocumentTheme(UserSettings.items.theme);

  const app = createApp(ImportView);
  app.config.globalProperties.i18n = i18n;

  // Load common components globally
  for (const component of CommonComponents) {
    app.component(component.name, component.component);
  }

  // Load entries to global
  const cachedSecrets = await getCachedSecrets();
  const encryption = new Encryption(
    cachedSecrets.cachedPassphrase,
    cachedSecrets.cachedKeyId
  );
  const entries = await EntryStorage.get();

  if (encryption.getEncryptionStatus()) {
    for (const entry of entries) {
      await entry.applyEncryption(encryption);
    }
  }

  app.config.globalProperties.$entries = entries;
  app.config.globalProperties.$encryption = encryption;

  app.mount("#app");
  reloadOnLock();

  // Set title
  try {
    document.title = i18n.extShortName;
  } catch (e) {
    console.error(e);
  }
}

if (typeof document !== "undefined" && document.getElementById("app")) {
  void init();
}

async function getCachedSecrets() {
  const { cachedPassphrase, cachedKeyId } = await chrome.storage.session.get();

  return { cachedPassphrase, cachedKeyId };
}
