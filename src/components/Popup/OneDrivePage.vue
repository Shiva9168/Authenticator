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
      <a-button v-show="!backupToken" @click="getBackupToken(true)">
        {{ i18n.sign_in_business }}
      </a-button>
      <div class="text" v-show="!backupToken">
        <a
          v-on:click="openLink(oneDriveBusinessHelpUrl)"
          :href="oneDriveBusinessHelpUrl"
          >{{ i18n.onedrive_business_perms }}</a
        >
      </div>
      <a-button v-show="backupToken" @click="backupUpload()">
        {{ i18n.manual_dropbox }}
      </a-button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { APP_LINKS } from "../../config/links";
import { OneDrive } from "../../models/backup";
import { Encryption } from "../../models/encryption";
import { UserSettings } from "../../models/settings";
import { useAccountsStore } from "../../store/Accounts";
import { useBackupStore } from "../../store/Backup";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";

const service = "onedrive";

export default defineComponent({
  data: function () {
    return {
      email: this.i18n.loading,
      oneDriveBusinessHelpUrl: APP_LINKS.oneDriveBusinessHelp,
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
        if (UserSettings.items.oneDriveEncrypted === null) {
          useBackupStore().setEnc({ service, value: true });
          UserSettings.items.oneDriveEncrypted = true;
          UserSettings.commitItems();
          return true;
        }
        return useBackupStore().oneDriveEncrypted;
      },
      set(newValue: string) {
        const boolVal = newValue === "true";
        UserSettings.items.oneDriveEncrypted = boolVal;
        UserSettings.commitItems();
        useBackupStore().setEnc({ service, value: boolVal });
      },
    },
    backupToken: function () {
      return useBackupStore().oneDriveToken;
    },
  },
  methods: {
    openLink(url: string) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    },
    async getBackupToken(business?: boolean) {
      UserSettings.items.oneDriveBusiness = Boolean(business);
      await UserSettings.commitItems();
      chrome.runtime.sendMessage({ action: service });
    },
    async backupLogout() {
      await UserSettings.removeItem("oneDriveToken");
      await UserSettings.removeItem("oneDriveRefreshToken");
      useBackupStore().setToken({ service, value: false });
      useStyleStore().hideInfo();
    },
    async backupUpload() {
      const accountsStore = useAccountsStore();
      const notificationStore = useNotificationStore();
      const oneDrive = new OneDrive();
      const encryption =
        (accountsStore.encryption.get(
          accountsStore.defaultEncryption
        ) as Encryption) || new Encryption("", "");
      const response = await oneDrive.upload(encryption);
      if (response === true) {
        notificationStore.ephermalMessage(this.i18n.updateSuccess);
      } else if (UserSettings.items.oneDriveRevoked === true) {
        notificationStore.alert(
          chrome.i18n.getMessage("token_revoked", ["OneDrive"])
        );
        await UserSettings.removeItem("oneDriveRevoked");
        useBackupStore().setToken({ service, value: false });
      } else {
        notificationStore.alert(this.i18n.updateFailure);
      }
    },
    async getUser() {
      const oneDrive = new OneDrive();
      return await oneDrive.getUser();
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
