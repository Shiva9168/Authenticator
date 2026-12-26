<template>
  <div>
    <div>
      <div class="text warning" v-show="!isEncrypted || !defaultEncryption">
        {{ i18n.dropbox_risk }}
      </div>
      <div v-show="backupToken">
        <div style="margin: 10px 0px 0px 20px; overflow-wrap: break-word">
          {{ i18n.account }} - {{ email }}
        </div>
      </div>
      <a-select-input
        v-show="!!defaultEncryption && backupToken"
        :label="i18n.encrypted"
        v-model="isEncrypted"
      >
        <option value="true">{{ i18n.yes }}</option>
        <option value="false">{{ i18n.no }}</option>
      </a-select-input>
      <a-button v-show="backupToken" @click="backupLogout()">
        {{ i18n.log_out }}
      </a-button>
      <a-button v-show="!backupToken" @click="getBackupToken()">
        {{ i18n.sign_in }}
      </a-button>
      <a-button v-show="backupToken" @click="backupUpload()">
        {{ i18n.manual_dropbox }}
      </a-button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { Drive } from "../../models/backup";
import { Encryption } from "../../models/encryption";
import { UserSettings } from "../../models/settings";
import { useAccountsStore } from "../../store/Accounts";
import { useBackupStore } from "../../store/Backup";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";

const service = "drive";

export default defineComponent({
  data: function () {
    return {
      email: this.i18n.loading,
    };
  },
  created() {
    void UserSettings.updateItems();
  },
  computed: {
    defaultEncryption: function () {
      return useAccountsStore().defaultEncryption;
    },
    isEncrypted: {
      get(): boolean {
        if (UserSettings.items[`${service}Encrypted`] === null) {
          useBackupStore().setEnc({ service, value: true });
          UserSettings.items[`${service}Encrypted`] = true;
          UserSettings.commitItems();
          return true;
        }
        return useBackupStore().driveEncrypted;
      },
      set(newValue: string) {
        const boolVal = newValue === "true";
        UserSettings.items.driveEncrypted = boolVal;
        UserSettings.commitItems();
        useBackupStore().setEnc({ service, value: boolVal });
      },
    },
    backupToken: function () {
      return useBackupStore().driveToken;
    },
  },
  methods: {
    getBackupToken() {
      chrome.runtime.sendMessage({ action: service });
    },
    async backupLogout() {
      await UserSettings.updateItems();
      const token = UserSettings.items.driveToken;
      if (token) {
        try {
          await fetch(
            "https://accounts.google.com/o/oauth2/revoke?token=" +
              encodeURIComponent(token),
            { method: "POST" }
          );
        } catch {
          // ignore network error on revoke
        }
        if (UserSettings.items.driveAuthMethod === "getAuthToken") {
          await chrome.identity.removeCachedAuthToken({ token });
        }
      }
      await UserSettings.removeItem("driveToken");
      await UserSettings.removeItem("driveRefreshToken");
      await UserSettings.removeItem("driveAuthMethod");
      useBackupStore().setToken({ service, value: false });
      useStyleStore().hideInfo();
    },
    async backupUpload() {
      const accountsStore = useAccountsStore();
      const notificationStore = useNotificationStore();
      const drive = new Drive();
      const encryption =
        (accountsStore.encryption.get(
          accountsStore.defaultEncryption
        ) as Encryption) || new Encryption("", "");
      const response = await drive.upload(encryption);
      if (response === true) {
        notificationStore.ephermalMessage(this.i18n.updateSuccess);
      } else if (UserSettings.items.driveRevoked === true) {
        notificationStore.alert(
          chrome.i18n.getMessage("token_revoked", ["Google Drive"])
        );
        await UserSettings.removeItem("driveRevoked");
        useBackupStore().setToken({ service, value: false });
      } else {
        notificationStore.alert(this.i18n.updateFailure);
      }
    },
    async getUser() {
      const drive = new Drive();
      return await drive.getUser();
    },
  },
  mounted: async function () {
    await UserSettings.updateItems();
    if (this.backupToken) {
      this.email = await this.getUser();
    }
  },
});
</script>
