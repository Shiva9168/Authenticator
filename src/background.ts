import { getCredentials } from "./models/credentials";
import { APP_LINKS } from "./config/links";
import { decodeQrDataUrlRegion } from "./models/qr-decode";
import { Encryption } from "./models/encryption";
import { BrowserStorage, EntryStorage, ManagedStorage } from "./models/storage";
import { Dropbox, Drive, OneDrive, revokeDropboxToken } from "./models/backup";
import {
  getSiteNameFromTab,
  getMatchedEntries,
  getCurrentTab,
  okToInjectContentScript,
} from "./utils";
import { CodeState } from "./models/otp";

import { getOTPAuthPerLineFromOPTAuthMigration } from "./models/migration";
import { parseOtpAuthUri } from "./models/otpauth";
import { isFirefox, isNativeGoogleChrome } from "./browser";
import { getDriveRedirectUri } from "./config/oauth";
import { UserSettings } from "./models/settings";

let contentTab: chrome.tabs.Tab | undefined;

function safeRuntimeSendMessage(message: unknown) {
  try {
    const result = chrome.runtime.sendMessage(message) as
      | Promise<unknown>
      | undefined;
    if (result && typeof result.catch === "function") {
      result.catch(() => {
        // Receiver page may not be open in MV3
      });
    }
  } catch {
    // Ignore when no receiver is listening
  }
}

async function isVaultLocked(): Promise<boolean> {
  const hasKey = await EntryStorage.hasEncryptionKey();
  if (!hasKey) {
    return false;
  }
  const { cachedPassphrase, cachedKeyId } = await chrome.storage.session.get();
  return !cachedPassphrase || !cachedKeyId;
}

// Put back data a clearLogs rewrite left half done when the worker stopped.
void BrowserStorage.restoreInterruptedClearLogs().catch((error) =>
  console.error(
    "Restoring storage after an interrupted clearLogs failed",
    error
  )
);

// Serialize captureTabId claims so two concurrent getCapture messages cannot
// both read the grant before either removes it.
let captureGrantQueue: Promise<unknown> = Promise.resolve();

function claimCaptureGrant(tabId: number): Promise<boolean> {
  const claim = captureGrantQueue.then(async () => {
    const { captureTabId } = await chrome.storage.session.get("captureTabId");
    if (captureTabId !== tabId) {
      return false;
    }
    await chrome.storage.session.remove("captureTabId");
    return true;
  });
  captureGrantQueue = claim.catch(() => undefined);
  return claim;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    return false;
  }

  const isExtensionPage =
    sender.url?.startsWith(chrome.runtime.getURL("")) === true;

  if (message.action === "clearLogs") {
    if (!isExtensionPage) {
      return false;
    }
    BrowserStorage.clearLogs()
      .catch((error) => console.error("clearLogs failed", error))
      .finally(() => sendResponse(true));
    return true;
  }

  void (async () => {
    if (message.action === "cachePassphrase") {
      if (!isExtensionPage) {
        return;
      }
      await chrome.storage.session.set({
        cachedPassphrase: message.value,
        cachedKeyId: message.keyId,
      });
      await UserSettings.updateItems();
      await chrome.alarms.clear("autolock");
      await setAutolock();
      return;
    }

    if (message.action === "lock") {
      if (!isExtensionPage) {
        return;
      }
      await chrome.storage.session.set({
        cachedPassphrase: null,
        cachedKeyId: null,
      });
      return;
    }

    await UserSettings.updateItems();

    if (message.action === "getCapture") {
      if (!sender.tab || !sender.tab.id) {
        return;
      }
      if (!(await claimCaptureGrant(sender.tab.id))) {
        return;
      }
      contentTab = sender.tab;
      const url = await getCapture(sender.tab);
      const region =
        message.info && typeof message.info === "object"
          ? message.info
          : undefined;
      try {
        const decoded = await decodeQrDataUrlRegion(url, region);
        await getTotp(
          decoded ?? "error decoding QR Code",
          false,
          sender.tab.id
        );
      } catch (error) {
        console.error("QR decode failed", error);
        await getTotp("error decoding QR Code", false, sender.tab.id);
      }
    } else if (["dropbox", "drive", "onedrive"].indexOf(message.action) > -1) {
      if (!isExtensionPage) {
        return;
      }
      getBackupToken(message.action);
    } else if (message.action === "resetAutolock") {
      if (!isExtensionPage) {
        return;
      }
      await chrome.alarms.clear("autolock");
      await setAutolock();
    } else if (message.action === "updateContextMenu") {
      if (!isExtensionPage) {
        return;
      }
      updateContextMenu();
    }
  })();

  return false;
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "autolock") {
    return;
  }
  chrome.storage.session.set({ cachedPassphrase: null, cachedKeyId: null });
  if (contentTab && contentTab.id) {
    chrome.tabs.sendMessage(contentTab.id, { action: "stopCapture" });
  }
  safeRuntimeSendMessage({ action: "stopImport" });
});

async function getCapture(tab: chrome.tabs.Tab) {
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "png",
  });

  return dataUrl;
}

async function getTotp(text: string, silent = false, targetTabId?: number) {
  const id = targetTabId ?? contentTab?.id;
  if (!id || !text) {
    return false;
  }

  if (await isVaultLocked()) {
    !silent && chrome.tabs.sendMessage(id, { action: "errorenc" });
    return false;
  }

  if (text.indexOf("otpauth://") !== 0) {
    if (text.indexOf("otpauth-migration://") === 0) {
      const otpUrls = getOTPAuthPerLineFromOPTAuthMigration(text);
      if (otpUrls.length === 0) {
        !silent && chrome.tabs.sendMessage(id, { action: "errorenc" });
        return false;
      }

      const getTotpPromises: Array<Promise<boolean>> = [];
      for (const otpUrl of otpUrls) {
        getTotpPromises.push(getTotp(otpUrl, true, id));
      }

      const getTotpResults = await Promise.allSettled(getTotpPromises);
      const failedCount = getTotpResults.filter(
        (res) => res.status === "rejected" || !res.value
      ).length;
      if (failedCount === otpUrls.length) {
        !silent && chrome.tabs.sendMessage(id, { action: "migrationfail" });
        return false;
      }

      if (failedCount > 0) {
        !silent &&
          chrome.tabs.sendMessage(id, { action: "migrationpartlyfail" });
        return true;
      }

      !silent && chrome.tabs.sendMessage(id, { action: "migrationsuccess" });
      return true;
    } else if (text === "error decoding QR Code") {
      !silent && chrome.tabs.sendMessage(id, { action: "errorqr" });
      return false;
    } else {
      !silent && chrome.tabs.sendMessage(id, { action: "text", text });
      return true;
    }
  } else {
    const parsed = parseOtpAuthUri(text);
    if (!parsed.ok) {
      if (parsed.reason === "invalid_secret" && parsed.secret) {
        !silent &&
          chrome.tabs.sendMessage(id, {
            action: "secretqr",
            secret: parsed.secret,
          });
      } else {
        !silent && chrome.tabs.sendMessage(id, { action: "errorqr" });
      }
      return false;
    }

    const {
      cachedPassphrase,
      cachedKeyId,
    } = await chrome.storage.session.get();
    const encryption = new Encryption(cachedPassphrase, cachedKeyId);
    if (
      // If the entries are encrypted and we aren't unlocked, error.
      (await EntryStorage.hasEncryptionKey()) !==
      encryption.getEncryptionStatus()
    ) {
      !silent && chrome.tabs.sendMessage(id, { action: "errorenc" });
      return false;
    }

    if (!parsed.entry.issuer?.trim()) {
      try {
        const scannedTab = await chrome.tabs.get(id);
        if (scannedTab?.url && /^https?:\/\//i.test(scannedTab.url)) {
          const hostname = new URL(scannedTab.url).hostname.replace(
            /^www\./i,
            ""
          );
          if (hostname) {
            parsed.entry.issuer = hostname;
          }
        }
      } catch {
        // Leave issuer empty to fall back to default OTP naming
      }
    }

    const entryData: { [hash: string]: RawOTPStorage } = {
      [parsed.entry.hash]: parsed.entry,
    };
    await EntryStorage.import(encryption, entryData);
    !silent &&
      chrome.tabs.sendMessage(id, {
        action: "added",
        account: parsed.entry.account,
      });
    return true;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function createPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = toBase64Url(bytes);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  return { verifier, challenge: toBase64Url(new Uint8Array(digest)) };
}

async function getBackupToken(service: string) {
  if (service === "drive" && (await isNativeGoogleChrome())) {
    const handled = await new Promise<boolean>((resolve) => {
      chrome.identity.getAuthToken(
        {
          interactive: true,
          scopes: ["https://www.googleapis.com/auth/drive.file"],
        },
        async (value) => {
          if (value) {
            await UserSettings.updateItems();
            UserSettings.items.driveToken = value;
            UserSettings.items.driveAuthMethod = "getAuthToken";
            await UserSettings.commitItems();
            safeRuntimeSendMessage({ action: "drivetoken", value });
            resolve(true);
            return;
          }
          const errMsg = chrome.runtime.lastError?.message || "";
          // If the user explicitly canceled/denied, do not open a second flow.
          resolve(/cancel|did not approve/i.test(errMsg));
        }
      );
    });
    if (handled) {
      return;
    }
  }
  {
    let authUrl = "";
    let redirUrl = "";
    let pkceVerifier = "";
    const oauthState = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
    if (service === "dropbox") {
      redirUrl = encodeURIComponent(chrome.identity.getRedirectURL());
      const pkce = await createPkcePair();
      pkceVerifier = pkce.verifier;
      authUrl =
        "https://www.dropbox.com/oauth2/authorize?response_type=code&code_challenge_method=S256&code_challenge=" +
        encodeURIComponent(pkce.challenge) +
        "&client_id=" +
        getCredentials().dropbox.client_id +
        "&redirect_uri=" +
        redirUrl +
        "&state=" +
        encodeURIComponent(oauthState);
    } else if (service === "drive") {
      redirUrl = encodeURIComponent(getDriveRedirectUri(isFirefox));

      authUrl =
        "https://accounts.google.com/o/oauth2/v2/auth?response_type=code&access_type=offline&client_id=" +
        getCredentials().drive.client_id +
        "&scope=https%3A//www.googleapis.com/auth/drive.file&prompt=consent&redirect_uri=" +
        redirUrl +
        "&state=" +
        encodeURIComponent(oauthState);
    } else if (service === "onedrive") {
      redirUrl = encodeURIComponent(chrome.identity.getRedirectURL());
      authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${
        getCredentials().onedrive.client_id
      }&response_type=code&redirect_uri=${redirUrl}&scope=https%3A%2F%2Fgraph.microsoft.com%2FFiles.ReadWrite${
        UserSettings.items.oneDriveBusiness !== true ? ".AppFolder" : ""
      }%20https%3A%2F%2Fgraph.microsoft.com%2FUser.Read%20offline_access&response_mode=query&prompt=consent&state=${encodeURIComponent(
        oauthState
      )}`;
    }
    chrome.identity.launchWebAuthFlow(
      { url: authUrl, interactive: true },
      async (url) => {
        if (!url) {
          return;
        }
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(url);
        } catch {
          return;
        }

        const queryParams = new URLSearchParams(parsedUrl.search);
        const hashParams = new URLSearchParams(
          parsedUrl.hash.startsWith("#")
            ? parsedUrl.hash.slice(1)
            : parsedUrl.hash
        );
        const getParam = (name: string) =>
          queryParams.get(name) ?? hashParams.get(name);

        const returnedState = getParam("state");
        if (returnedState !== oauthState) {
          console.error("OAuth state mismatch");
          return;
        }

        const accessToken = getParam("access_token");
        if (accessToken && service === "dropbox") {
          await UserSettings.updateItems();
          const oldToken = UserSettings.items.dropboxToken;
          if (oldToken && oldToken !== accessToken) {
            await revokeDropboxToken(oldToken);
          }
          UserSettings.items.dropboxToken = accessToken;
          await UserSettings.commitItems();
          await uploadBackup("dropbox");
          return;
        }

        const code = getParam("code");
        if (!code) {
          return;
        }

        if (service === "dropbox") {
          const body = new URLSearchParams({
            code,
            grant_type: "authorization_code",
            client_id: getCredentials().dropbox.client_id,
            redirect_uri: chrome.identity.getRedirectURL(),
            code_verifier: pkceVerifier,
          });
          const response = await fetch(
            "https://api.dropboxapi.com/oauth2/token",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "application/json",
              },
              body: body.toString(),
            }
          );
          if (response.ok) {
            const res = await response.json();
            if (res.access_token) {
              await UserSettings.updateItems();
              const oldToken = UserSettings.items.dropboxToken;
              if (oldToken && oldToken !== res.access_token) {
                await revokeDropboxToken(oldToken);
              }
              UserSettings.items.dropboxToken = res.access_token;
              await UserSettings.commitItems();
              await uploadBackup("dropbox");
            }
          }
          return;
        } else if (service === "drive") {
          let success = false;

          const body = new URLSearchParams({
            client_id: getCredentials().drive.client_id,
            client_secret: getCredentials().drive.client_secret,
            code,
            redirect_uri: decodeURIComponent(redirUrl),
            grant_type: "authorization_code",
          });
          const response = await fetch(
            "https://www.googleapis.com/oauth2/v4/token",
            {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: body.toString(),
            }
          );

          try {
            const res = await response.json();

            if (res.error) {
              console.error(res.error_description);
            } else {
              await UserSettings.updateItems();
              UserSettings.items.driveToken = res.access_token;
              UserSettings.items.driveRefreshToken = res.refresh_token;
              UserSettings.items.driveAuthMethod = "webAuthFlow";
              await UserSettings.commitItems();
              success = true;
            }
          } catch (error) {
            console.error(error);
            throw error;
          }

          if (success) {
            await uploadBackup("drive");
          }
          return success;
        } else if (service === "onedrive") {
          // Need to trade code we got from launchWebAuthFlow for a
          // token & refresh token
          let success = false;

          const oneDriveParams = new URLSearchParams({
            client_id: getCredentials().onedrive.client_id,
            client_secret: getCredentials().onedrive.client_secret,
            code,
            redirect_uri: decodeURIComponent(redirUrl),
            grant_type: "authorization_code",
            scope: `https://graph.microsoft.com/Files.ReadWrite${
              UserSettings.items.oneDriveBusiness !== true ? ".AppFolder" : ""
            } https://graph.microsoft.com/User.Read offline_access`,
          });

          const response = await fetch(
            "https://login.microsoftonline.com/common/oauth2/v2.0/token",
            {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: oneDriveParams.toString(),
            }
          );

          try {
            const res = await response.json();
            if (res.error) {
              console.error(res.error_description);
            } else {
              await UserSettings.updateItems();
              UserSettings.items.oneDriveToken = res.access_token;
              UserSettings.items.oneDriveRefreshToken = res.refresh_token;
              await UserSettings.commitItems();
              success = true;
            }
          } catch (error) {
            console.error(error);
            throw error;
          }

          if (success) {
            await uploadBackup("onedrive");
          }
          return success;
        }

        return;
      }
    );
  }
}

async function uploadBackup(service: string) {
  if (await isVaultLocked()) {
    return;
  }
  const { cachedPassphrase, cachedKeyId } = await chrome.storage.session.get();
  const encryption = new Encryption(cachedPassphrase, cachedKeyId);

  switch (service) {
    case "dropbox":
      await new Dropbox().upload(encryption);
      break;

    case "drive":
      await new Drive().upload(encryption);
      break;

    case "onedrive":
      await new OneDrive().upload(encryption);
      break;

    default:
      break;
  }
}

// Show issue page after first install
chrome.runtime.onInstalled.addListener(async (details) => {
  await updateContextMenu();

  if (details.reason !== "install") {
    return;
  } else if (await ManagedStorage.get("disableInstallHelp", false)) {
    return;
  }

  const url: string | null = APP_LINKS.installHelp || null;

  if (url) {
    chrome.tabs.create({ url, active: true });
  }

  // https://stackoverflow.com/a/56483156
  return true;
});

chrome.runtime.onStartup.addListener(() => {
  void updateContextMenu();
});

chrome.commands.onCommand.addListener(async (command: string) => {
  const { cachedPassphrase, cachedKeyId } = await chrome.storage.session.get();

  let tab: chrome.tabs.Tab | undefined;

  switch (command) {
    case "scan-qr":
      if (await isVaultLocked()) {
        return;
      }

      tab = await getCurrentTab();
      if (okToInjectContentScript(tab)) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["/dist/content.js"],
        });
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id },
          files: ["/css/content.css"],
        });

        contentTab = tab;
        await chrome.storage.session.set({ captureTabId: tab.id });
        chrome.tabs.sendMessage(tab.id, { action: "capture" });
      }
      break;

    case "autofill":
      if (await isVaultLocked()) {
        return;
      }
      tab = await getCurrentTab();
      if (okToInjectContentScript(tab)) {
        const siteName = getSiteNameFromTab(tab);
        const entries = await EntryStorage.get();
        const encryption = new Encryption(cachedPassphrase, cachedKeyId);
        await Promise.all(
          entries.map((entry) => entry.applyEncryption(encryption))
        );
        const matchedEntries = getMatchedEntries(siteName, entries);

        if (matchedEntries && matchedEntries.length === 1) {
          const entry = matchedEntries[0];
          if (
            entry.code !== CodeState.Encrypted &&
            entry.code !== CodeState.Invalid
          ) {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              files: ["/dist/content.js"],
            });
            await chrome.scripting.insertCSS({
              target: { tabId: tab.id },
              files: ["/css/content.css"],
            });
            contentTab = tab;
            chrome.tabs.sendMessage(tab.id, {
              action: "pastecode",
              code: entry.code,
            });
          }
        }
      }
      break;

    default:
      break;
  }

  // https://stackoverflow.com/a/56483156
  return true;
});

async function setAutolock() {
  const enforcedAutolock = Number(
    await ManagedStorage.get("enforceAutolock", false)
  );

  if (enforcedAutolock && enforcedAutolock > 0) {
    chrome.alarms.create("autolock", { delayInMinutes: enforcedAutolock });
    return;
  }

  // Set default autolock value
  if (UserSettings.items.autolock === undefined) {
    UserSettings.items.autolock = 30;
  }

  if (Number(UserSettings.items.autolock) > 0) {
    chrome.alarms.create("autolock", {
      delayInMinutes: Number(UserSettings.items.autolock),
    });
  }
}

if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener((_info, tab) => {
    let popupUrl = "view/popup.html?popup=true";
    if (tab && tab.url && tab.title) {
      popupUrl +=
        "&url=" +
        encodeURIComponent(tab.url) +
        "&title=" +
        encodeURIComponent(tab.title);
    }
    const windowType = isFirefox ? "detached_panel" : "panel";
    chrome.windows.create({
      url: chrome.runtime.getURL(popupUrl),
      type: windowType as chrome.windows.createTypeEnum,
      height: 480,
      width: 360,
    });
  });
}

async function updateContextMenu() {
  if (!chrome.contextMenus) {
    return;
  }
  await UserSettings.updateItems();
  chrome.permissions.contains(
    {
      permissions: ["contextMenus"],
    },
    (result) => {
      if (!result) {
        return;
      }
      if (UserSettings.items.enableContextMenu === true) {
        chrome.contextMenus.removeAll(() => {
          chrome.contextMenus.create({
            id: "otpContextMenu",
            title: chrome.i18n.getMessage("extShortName"),
            contexts: ["all"],
          });
        });
      } else {
        chrome.contextMenus.removeAll();
      }
    }
  );
}
