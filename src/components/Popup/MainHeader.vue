<template>
  <div class="header">
    <span v-on:dblclick="popOut()">{{ i18n.extName }}</span>
    <div v-show="!isPopup()">
      <div
        class="icon"
        id="i-menu"
        role="button"
        tabindex="0"
        v-bind:title="i18n.settings"
        v-bind:aria-label="i18n.settings"
        v-on:click="showMenu()"
        v-on:keydown.enter="showMenu()"
        v-show="!style.isEditing"
      >
        <IconCog />
      </div>
      <div
        class="icon"
        id="i-plus"
        role="button"
        tabindex="0"
        v-bind:title="i18n.add_code"
        v-bind:aria-label="i18n.add_code"
        v-on:click="showInfo('AddMethodPage')"
        v-on:keydown.enter="showInfo('AddMethodPage')"
        v-show="style.isEditing"
      >
        <IconPlus />
      </div>
      <div
        class="icon"
        id="i-lock"
        role="button"
        tabindex="0"
        v-bind:title="i18n.lock"
        v-bind:aria-label="i18n.lock"
        v-on:click="lock()"
        v-on:keydown.enter="lock()"
        v-show="!style.isEditing && !!defaultEncryption"
      >
        <IconLock />
      </div>
      <div
        class="icon"
        id="i-sync"
        role="button"
        tabindex="0"
        v-bind:title="i18n.backup"
        v-bind:aria-label="i18n.backup"
        v-bind:style="{
          left: !!defaultEncryption ? '70px' : '45px',
        }"
        v-on:click="showInfo('BackupPage')"
        v-on:keydown.enter="showInfo('BackupPage')"
        v-show="
          (dropboxToken || driveToken || oneDriveToken) && !style.isEditing
        "
      >
        <IconSync />
      </div>
      <div
        class="icon"
        id="i-qr"
        role="button"
        tabindex="0"
        v-bind:title="i18n.add_qr"
        v-bind:aria-label="i18n.add_qr"
        v-show="!style.isEditing"
        v-on:click="beginCapture()"
        v-on:keydown.enter="beginCapture()"
      >
        <IconScan />
      </div>
      <div
        class="icon"
        id="i-edit"
        role="button"
        tabindex="0"
        v-bind:title="i18n.edit"
        v-bind:aria-label="i18n.edit"
        v-if="!style.isEditing"
        v-on:click="editEntry()"
        v-on:keydown.enter="editEntry()"
      >
        <IconPencil />
      </div>
      <div
        class="icon"
        id="i-edit"
        role="button"
        tabindex="0"
        v-bind:title="i18n.edit"
        v-bind:aria-label="i18n.edit"
        v-else
        v-on:click="editEntry()"
        v-on:keydown.enter="editEntry()"
      >
        <IconCheck />
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import { getCurrentTab, okToInjectContentScript } from "../../utils";
import { useStyleStore } from "../../store/Style";
import { useAccountsStore } from "../../store/Accounts";
import { useBackupStore } from "../../store/Backup";
import { useMenuStore } from "../../store/Menu";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useNotificationStore } from "../../store/Notification";

// Icons
import IconCog from "../../../svg/cog.svg";
import IconLock from "../../../svg/lock.svg";
import IconSync from "../../../svg/sync.svg";
import IconScan from "../../../svg/scan.svg";
import IconPencil from "../../../svg/pencil.svg";
import IconCheck from "../../../svg/check.svg";
import IconPlus from "../../../svg/plus.svg";
import { isFirefox } from "../../browser";

export default defineComponent({
  computed: {
    ...mapState(useStyleStore, ["style"]),
    ...mapState(useAccountsStore, ["defaultEncryption"]),
    ...mapState(useBackupStore, [
      "driveToken",
      "dropboxToken",
      "oneDriveToken",
    ]),
  },
  methods: {
    isPopup() {
      const params = new URLSearchParams(document.location.search.substring(1));
      return params.get("popup");
    },
    popOut() {
      let windowType;
      if (isFirefox) {
        windowType = "detached_panel";
      } else {
        windowType = "panel";
      }
      chrome.windows.create({
        url: chrome.runtime.getURL("view/popup.html?popup=true"),
        type: windowType as chrome.windows.createTypeEnum,
        height: window.innerHeight,
        width: window.innerWidth,
      });
      window.close();
    },
    showMenu() {
      useStyleStore().showMenu();
    },
    showInfo(page: string) {
      const menuStore = useMenuStore();
      const accountsStore = useAccountsStore();
      if (page === "AddMethodPage") {
        if (menuStore.enforcePassword && !accountsStore.defaultEncryption) {
          page = "SetPasswordPage";
        }
      }
      useStyleStore().showInfo();
      useCurrentViewStore().changeView(page);
    },
    editEntry() {
      useStyleStore().toggleEdit();
      useAccountsStore().stopFilter();
    },
    lock() {
      chrome.runtime.sendMessage({ action: "lock" }, window.close);
      return;
    },
    async beginCapture() {
      const menuStore = useMenuStore();
      const accountsStore = useAccountsStore();
      const notificationStore = useNotificationStore();

      if (menuStore.enforcePassword && !accountsStore.defaultEncryption) {
        useStyleStore().showInfo();
        useCurrentViewStore().changeView("SetPasswordPage");
        return;
      }

      if (accountsStore.currentlyEncrypted) {
        notificationStore.alert(this.i18n.phrase_incorrect);
        return;
      }

      const tab = await getCurrentTab();
      // Insert content script
      if (okToInjectContentScript(tab)) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["/dist/content.js"],
        });
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id },
          files: ["/css/content.css"],
        });

        if (tab.url?.startsWith("file:")) {
          if (
            await notificationStore.confirm(this.i18n.capture_local_file_failed)
          ) {
            window.open("import.html?QrImport", "_blank");
            return;
          }
        }

        chrome.runtime.sendMessage({ action: "updateContentTab", data: tab });
        chrome.tabs.sendMessage(tab.id, { action: "capture" }, (result) => {
          if (result !== "beginCapture") {
            notificationStore.alert(this.i18n.capture_failed);
          } else {
            window.close();
          }
        });
      }
    },
  },
  components: {
    IconCog,
    IconLock,
    IconSync,
    IconScan,
    IconPencil,
    IconCheck,
    IconPlus,
  },
});
</script>
