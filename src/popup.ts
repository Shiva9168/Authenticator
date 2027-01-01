import { createApp } from "vue";
import { createPinia } from "pinia";

import Popup from "./components/Popup.vue";
import CommonComponents from "./components/common/index";

import { loadI18nMessages } from "./store/i18n";
import { useAccountsStore } from "./store/Accounts";
import { useAdvisorStore } from "./store/Advisor";
import { useBackupStore } from "./store/Backup";
import { useMenuStore } from "./store/Menu";
import { useNotificationStore } from "./store/Notification";
import { useStyleStore } from "./store/Style";
import { Dropbox, Drive, OneDrive } from "./models/backup";
import { syncTimeWithGoogle } from "./syncTime";
import { StorageLocation, UserSettings } from "./models/settings";
import { EntryStorage } from "./models/storage";
import { Encryption } from "./models/encryption";

async function migrateLocalStorageToBrowserStorage() {
  if (localStorage.length > 0) {
    const location =
      (localStorage.storageLocation as StorageLocation) || StorageLocation.Sync;
    await UserSettings.convertFromLocalStorage(localStorage, location);
    localStorage.clear();
  }
}

async function init() {
  await migrateLocalStorageToBrowserStorage();
  await UserSettings.updateItems();

  const i18n = await loadI18nMessages();
  const pinia = createPinia();

  const app = createApp(Popup);
  app.use(pinia);
  app.config.globalProperties.i18n = i18n;

  for (const component of CommonComponents) {
    app.component(component.name, component.component);
  }

  const accountsStore = useAccountsStore(pinia);
  const advisorStore = useAdvisorStore(pinia);
  const backupStore = useBackupStore(pinia);
  const menuStore = useMenuStore(pinia);
  const notificationStore = useNotificationStore(pinia);
  const styleStore = useStyleStore(pinia);

  await Promise.all([
    accountsStore.init(),
    advisorStore.init(),
    backupStore.init(),
    menuStore.init(),
  ]);

  app.mount("#authenticator");

  // Update time based entries' codes aligned to exact second boundaries
  accountsStore.updateCodes();
  const msToNextSecond = 1000 - (Date.now() % 1000);
  setTimeout(() => {
    accountsStore.updateCodes();
    setInterval(() => {
      accountsStore.updateCodes();
    }, 1000);
  }, msToNextSecond);

  // Load encrypted entries if session key is cached; otherwise Popup.vue renders Lock Screen
  if (accountsStore.shouldShowPassphrase) {
    if (accountsStore.defaultEncryption) {
      await accountsStore.updateEntries();
    }
  } else {
    accountsStore.markInitComplete();
  }

  // Immediately lock open popup if session passphrase is cleared (e.g. autolock)
  if (chrome.storage.session?.onChanged) {
    chrome.storage.session.onChanged.addListener(async (changes) => {
      if ("cachedPassphrase" in changes && !changes.cachedPassphrase.newValue) {
        if (await EntryStorage.hasEncryptionKey()) {
          accountsStore.lockVault();
        }
      }
    });
  }

  // Auto focus on first entry
  document.querySelector<HTMLAnchorElement>("a.entry[tabindex='0']")?.focus();

  // Set document title
  try {
    document.title = i18n.extShortName;
  } catch (e) {
    console.error(e);
  }

  // Warn if legacy password is set
  if (UserSettings.items.encodedPhrase) {
    notificationStore.alert(i18n.local_passphrase_warning);
  }

  // Backup reminder / run backup
  const backupReminder = setInterval(() => {
    if (accountsStore.entries.length === 0) {
      return;
    }

    if (accountsStore.currentlyEncrypted) {
      return;
    }

    clearInterval(backupReminder);

    const clientTime = Math.floor(new Date().getTime() / 1000 / 3600 / 24);
    if (!UserSettings.items.lastRemindingBackupTime) {
      UserSettings.items.lastRemindingBackupTime = clientTime;
      UserSettings.commitItems();
    } else if (
      clientTime - Number(UserSettings.items.lastRemindingBackupTime) >= 30 ||
      clientTime - Number(UserSettings.items.lastRemindingBackupTime) < 0
    ) {
      runScheduledBackup(clientTime, i18n);
    }
  }, 5000);

  // Open search if '/' is pressed outside text inputs
  document.addEventListener(
    "keyup",
    (e) => {
      if (e.key === "/") {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        if (styleStore.isMenuShown) {
          return;
        }
        accountsStore.stopFilter();
        accountsStore.showSearchBox();
        const searchDiv = document.getElementById("search");
        const searchInput = document.getElementById("searchInput");
        if (!searchInput || !searchDiv) {
          return;
        }
        searchDiv.style.display = "block";
        searchInput.focus();
      }
    },
    false
  );

  // Show search box if more than 10 entries
  if (
    accountsStore.entries.length >= 10 &&
    !(accountsStore.shouldFilter && accountsStore.filter)
  ) {
    accountsStore.showSearchBox();
  }

  const query = new URLSearchParams(document.location.search.substring(1));
  if (query.get("sidepanel") === "1" || query.get("popup") === "true") {
    document.documentElement.classList.add("is-sidepanel");
    document.body.classList.add("is-sidepanel");
  }
  if (query.get("popup")) {
    const correctHeight = 540;
    const correctWidth = 360;
    if (
      window.innerHeight !== correctHeight ||
      window.innerWidth !== correctWidth
    ) {
      const adjustedHeight =
        correctHeight + (window.outerHeight - window.innerHeight);
      const adjustedWidth =
        correctWidth + (window.outerWidth - window.innerWidth);
      chrome.windows.update(chrome.windows.WINDOW_ID_CURRENT, {
        height: adjustedHeight,
        width: adjustedWidth,
      });
    }
  }

  chrome.permissions.contains(
    { origins: ["https://www.google.com/"] },
    (hasPermission) => {
      if (hasPermission) {
        syncTimeWithGoogle();
      }
    }
  );
}

if (
  typeof document !== "undefined" &&
  document.getElementById("authenticator")
) {
  void init();
}

async function runScheduledBackup(
  clientTime: number,
  i18n: { [key: string]: string }
) {
  const accountsStore = useAccountsStore();
  const backupStore = useBackupStore();
  const notificationStore = useNotificationStore();

  const activeEncryption =
    (accountsStore.encryption.get(
      accountsStore.defaultEncryption
    ) as Encryption) || new Encryption("", "");

  if (backupStore.dropboxToken) {
    chrome.permissions.contains(
      { origins: ["https://*.dropboxapi.com/*"] },
      async (hasPermission) => {
        if (hasPermission) {
          try {
            const dropbox = new Dropbox();
            const res = await dropbox.upload(activeEncryption);
            if (res) {
              UserSettings.items.lastRemindingBackupTime = clientTime;
              UserSettings.commitItems();
              return;
            } else if (UserSettings.items.dropboxRevoked === true) {
              notificationStore.alert(
                chrome.i18n.getMessage("token_revoked", ["Dropbox"])
              );
              await UserSettings.removeItem("dropboxRevoked");
            }
          } catch {
            // ignore
          }
        }
        notificationStore.alert(i18n.remind_backup);
        UserSettings.items.lastRemindingBackupTime = clientTime;
        UserSettings.commitItems();
      }
    );
  }
  if (backupStore.driveToken) {
    chrome.permissions.contains(
      {
        origins: [
          "https://www.googleapis.com/*",
          "https://accounts.google.com/o/oauth2/revoke",
        ],
      },
      async (hasPermission) => {
        if (hasPermission) {
          try {
            const drive = new Drive();
            const res = await drive.upload(activeEncryption);
            if (res) {
              UserSettings.items.lastRemindingBackupTime = clientTime;
              UserSettings.commitItems();
              return;
            } else if (UserSettings.items.driveRevoked === true) {
              notificationStore.alert(
                chrome.i18n.getMessage("token_revoked", ["Google Drive"])
              );
              await UserSettings.removeItem("driveRevoked");
            }
          } catch {
            // ignore
          }
        }
        notificationStore.alert(i18n.remind_backup);
        UserSettings.items.lastRemindingBackupTime = clientTime;
        UserSettings.commitItems();
      }
    );
  }
  if (backupStore.oneDriveToken) {
    chrome.permissions.contains(
      {
        origins: [
          "https://graph.microsoft.com/me/*",
          "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        ],
      },
      async (hasPermission) => {
        if (hasPermission) {
          try {
            const onedrive = new OneDrive();
            const res = await onedrive.upload(activeEncryption);
            if (res) {
              UserSettings.items.lastRemindingBackupTime = clientTime;
              UserSettings.commitItems();
              return;
            } else if (UserSettings.items.oneDriveRevoked === true) {
              notificationStore.alert(
                chrome.i18n.getMessage("token_revoked", ["OneDrive"])
              );
              await UserSettings.removeItem("oneDriveRevoked");
            }
          } catch {
            // ignore
          }
        }
        notificationStore.alert(i18n.remind_backup);
        UserSettings.items.lastRemindingBackupTime = clientTime;
        UserSettings.commitItems();
      }
    );
  }
  if (
    !backupStore.driveToken &&
    !backupStore.dropboxToken &&
    !backupStore.oneDriveToken
  ) {
    notificationStore.alert(i18n.remind_backup);
    UserSettings.items.lastRemindingBackupTime = clientTime;
    UserSettings.commitItems();
  }
}
