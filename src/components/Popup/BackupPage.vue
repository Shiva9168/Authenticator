<template>
  <div>
    <!-- File Backup & Import -->
    <div class="section-card">
      <div class="section-title">{{ i18n.file_backup_import }}</div>
      <div v-show="!exportDisabled">
        <a-callout type="warning" v-if="!defaultEncryption">
          {{ i18n.export_info }}
        </a-callout>
        <div class="section-desc">
          {{ i18n.backup_file_info }}
        </div>
        <a-callout type="warning" v-if="unsupportedAccounts">
          {{ i18n.otp_unsupported_warn }}
        </a-callout>
        <a-callout type="warning" v-if="currentlyEncrypted">
          {{ i18n.phrase_incorrect_export }}
        </a-callout>
        <a-button-link
          download="authenticator.txt"
          :href="exportOneLineOtpAuthFile"
          v-if="!unsupportedAccounts && isDataLinkSupported"
          >{{ i18n.download_backup }}</a-button-link
        >
        <button
          type="button"
          v-on:click="downloadBackUpOneLineOtpAuthFile()"
          v-if="!unsupportedAccounts && !isDataLinkSupported"
          class="button"
        >
          {{ i18n.download_backup }}
        </button>
        <a-button-link
          download="authenticator.json"
          :href="exportFile"
          v-if="unsupportedAccounts && isDataLinkSupported"
          >{{ i18n.download_backup }}</a-button-link
        >
        <button
          type="button"
          v-on:click="downloadBackUpExportFile()"
          v-if="unsupportedAccounts && !isDataLinkSupported"
          class="button"
        >
          {{ i18n.download_backup }}
        </button>
        <a-button-link
          download="authenticator.json"
          :href="exportEncryptedFile"
          v-if="!!defaultEncryption && isDataLinkSupported"
          >{{ i18n.download_enc_backup }}</a-button-link
        >
        <button
          type="button"
          v-on:click="downloadBackUpExportEncryptedFile()"
          v-if="!!defaultEncryption && !isDataLinkSupported"
          class="button"
        >
          {{ i18n.download_enc_backup }}
        </button>
      </div>
      <a-button-link href="import.html">{{ i18n.import_backup }}</a-button-link>
    </div>

    <!-- 3rd Party Backup Services -->
    <div
      class="section-card"
      v-show="!backupDisabled && isBackupServiceSupported"
    >
      <div class="section-title">{{ i18n.cloud_sync }}</div>
      <div class="section-desc">
        {{ i18n.storage_sync_info }}
      </div>
      <a-button @click="showInfo('DrivePage')">
        <span class="cloud-row">
          <span class="cloud-name">Google Drive</span>
          <span class="status-pill" :class="{ connected: driveConnected }">
            {{ driveConnected ? i18n.connected : i18n.not_connected }}
          </span>
        </span>
      </a-button>
      <a-button
        v-if="features.oneDriveBackup"
        @click="showInfo('OneDrivePage')"
      >
        <span class="cloud-row">
          <span class="cloud-name">OneDrive</span>
          <span class="status-pill" :class="{ connected: oneDriveConnected }">
            {{ oneDriveConnected ? i18n.connected : i18n.not_connected }}
          </span>
        </span>
      </a-button>
      <a-button @click="showInfo('DropboxPage')">
        <span class="cloud-row">
          <span class="cloud-name">Dropbox</span>
          <span class="status-pill" :class="{ connected: dropboxConnected }">
            {{ dropboxConnected ? i18n.connected : i18n.not_connected }}
          </span>
        </span>
      </a-button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { isSafari } from "../../browser";
import { FEATURES } from "../../config/features";
import { useAccountsStore } from "../../store/Accounts";
import { useMenuStore } from "../../store/Menu";
import { useStyleStore } from "../../store/Style";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useBackupStore } from "../../store/Backup";

export default defineComponent({
  data: function () {
    const accountsStore = useAccountsStore();
    const exportData = accountsStore.exportData as {
      [h: string]: RawOTPStorage;
    };
    const exportEncData = accountsStore.exportEncData as {
      [h: string]: RawOTPStorage;
    };
    const key = accountsStore.keys;

    return {
      features: FEATURES,
      unsupportedAccounts: hasUnsupportedAccounts(exportData),
      exportFile: getBackupFile(exportData),
      exportEncryptedFile: getBackupFile(exportEncData, key),
      exportOneLineOtpAuthFile: getOneLineOtpBackupFile(exportData),
    };
  },
  beforeUnmount() {
    for (const url of [
      this.exportFile,
      this.exportEncryptedFile,
      this.exportOneLineOtpAuthFile,
    ]) {
      if (url.startsWith("blob:")) {
        URL.revokeObjectURL(url);
      }
    }
  },
  computed: {
    defaultEncryption: function () {
      return useAccountsStore().defaultEncryption;
    },
    exportDisabled: function () {
      return useMenuStore().exportDisabled;
    },
    currentlyEncrypted: function () {
      return useAccountsStore().currentlyEncrypted;
    },
    backupDisabled: function () {
      return useMenuStore().backupDisabled;
    },
    isDataLinkSupported: function () {
      return !isSafari;
    },
    isBackupServiceSupported: function () {
      return !isSafari;
    },
    driveConnected(): boolean {
      return useBackupStore().driveToken;
    },
    oneDriveConnected(): boolean {
      return useBackupStore().oneDriveToken;
    },
    dropboxConnected(): boolean {
      return useBackupStore().dropboxToken;
    },
  },
  methods: {
    showInfo(tab: string) {
      if (tab === "DropboxPage") {
        chrome.permissions.request(
          { origins: ["https://*.dropboxapi.com/*"] },
          async (granted) => {
            if (granted) {
              useStyleStore().showInfo();
              useCurrentViewStore().changeView(tab);
            }
          }
        );
        return;
      } else if (tab === "DrivePage") {
        chrome.permissions.request(
          {
            origins: [
              "https://www.googleapis.com/*",
              "https://accounts.google.com/o/oauth2/revoke",
            ],
          },
          async (granted) => {
            if (granted) {
              useStyleStore().showInfo();
              useCurrentViewStore().changeView(tab);
            }
            return;
          }
        );
        return;
      } else if (tab === "OneDrivePage") {
        chrome.permissions.request(
          {
            origins: [
              "https://graph.microsoft.com/me/*",
              "https://login.microsoftonline.com/common/oauth2/v2.0/token",
            ],
          },
          async (granted) => {
            if (granted) {
              useStyleStore().showInfo();
              useCurrentViewStore().changeView(tab);
            }
            return;
          }
        );
        return;
      }
    },
    downloadBackUpOneLineOtpAuthFile() {
      const exportData = useAccountsStore().exportData as {
        [h: string]: RawOTPStorage;
      };
      const t = getOneLineOtpBackupFile(exportData);
      window.open(t);
    },
    downloadBackUpExportFile() {
      const exportData = useAccountsStore().exportData as {
        [h: string]: RawOTPStorage;
      };
      const t = getBackupFile(exportData);
      window.open(t);
    },
    downloadBackUpExportEncryptedFile() {
      const accountsStore = useAccountsStore();
      const exportEncData = accountsStore.exportEncData as {
        [h: string]: RawOTPStorage;
      };
      const key = accountsStore.keys;
      const t = getBackupFile(exportEncData, key);
      window.open(t);
    },
  },
});

function hasUnsupportedAccounts(exportData: { [h: string]: RawOTPStorage }) {
  for (const entry of Object.keys(exportData)) {
    if (
      exportData[entry].type === "battle" ||
      exportData[entry].type === "steam"
    ) {
      return true;
    }
  }
  return false;
}

function getBackupFile(
  entryData: { [hash: string]: RawOTPStorage },
  key?: Object
) {
  const payload = key ? { ...entryData, key } : { ...entryData };
  let json = JSON.stringify(payload, null, 2);
  // for windows notepad
  json = json.replace(/\n/g, "\r\n");
  return downloadFileUrlBuilder(json);
}

function getOneLineOtpBackupFile(entryData: { [hash: string]: RawOTPStorage }) {
  const otpAuthLines: string[] = [];
  for (const hash of Object.keys(entryData)) {
    const otpStorage = entryData[hash];
    const encodedIssuer = otpStorage.issuer
      ? removeUnsafeData(otpStorage.issuer)
      : "";
    const encodedAccount = otpStorage.account
      ? removeUnsafeData(otpStorage.account)
      : "";
    const label = encodedIssuer
      ? encodedIssuer + ":" + encodedAccount
      : encodedAccount;
    let type = "";
    if (otpStorage.type === "totp" || otpStorage.type === "hex") {
      type = "totp";
    } else if (otpStorage.type === "hotp" || otpStorage.type === "hhex") {
      type = "hotp";
    } else {
      continue;
    }

    const otpAuthLine =
      "otpauth://" +
      type +
      "/" +
      label +
      "?secret=" +
      otpStorage.secret +
      (encodedIssuer ? "&issuer=" + encodedIssuer : "") +
      (type === "hotp" ? "&counter=" + otpStorage.counter : "") +
      (type === "totp" && otpStorage.period
        ? "&period=" + otpStorage.period
        : "") +
      (otpStorage.digits ? "&digits=" + otpStorage.digits : "") +
      (otpStorage.algorithm ? "&algorithm=" + otpStorage.algorithm : "");

    otpAuthLines.push(otpAuthLine);
  }

  return downloadFileUrlBuilder(otpAuthLines.join("\r\n"));
}

function downloadFileUrlBuilder(content: string) {
  const blob = new Blob([content], { type: "application/octet-stream" });
  return URL.createObjectURL(blob);
}

function removeUnsafeData(data: string) {
  return encodeURIComponent(data.split("::")[0].replace(/:/g, ""));
}
</script>
