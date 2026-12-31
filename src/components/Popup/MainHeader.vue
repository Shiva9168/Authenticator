<template>
  <header class="header">
    <div class="header-title" v-on:dblclick="popOut()">
      <span class="brand-dot" aria-hidden="true"></span>
      <span>{{ headerTitle }}</span>
    </div>
    <div class="header-actions" v-show="!isPopup()">
      <button
        type="button"
        class="icon"
        id="i-popout"
        v-bind:title="i18n.popout_window"
        v-bind:aria-label="i18n.popout_window"
        v-on:click="popOut()"
        v-show="!style.isEditing && !isPopup() && activeTab === 'vault'"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M14 5h5v5m0-5-7 7M10 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-3"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
      <button
        type="button"
        class="icon"
        id="i-lock"
        v-bind:title="i18n.lock"
        v-bind:aria-label="i18n.lock"
        v-on:click="lock()"
        v-show="!style.isEditing && !!defaultEncryption"
      >
        <IconLock />
      </button>
      <button
        type="button"
        class="icon"
        id="i-qr"
        v-bind:title="i18n.add_qr"
        v-bind:aria-label="i18n.add_qr"
        v-show="!style.isEditing && activeTab === 'vault'"
        v-on:click="beginCapture()"
      >
        <IconScan />
      </button>
      <button
        type="button"
        class="icon accent-pill"
        id="i-plus"
        v-bind:title="i18n.add_code"
        v-bind:aria-label="i18n.add_code"
        v-on:click="showInfo('AddMethodPage', $event)"
        v-show="activeTab === 'vault'"
      >
        <IconPlus />
      </button>
      <button
        type="button"
        class="icon icon-morph-btn"
        :class="{ 'is-editing': style.isEditing }"
        id="i-edit"
        v-bind:title="i18n.edit"
        v-bind:aria-label="i18n.edit"
        v-show="activeTab === 'vault'"
        v-on:click="editEntry()"
      >
        <span class="morph-layer morph-pencil" aria-hidden="true">
          <IconPencil />
        </span>
        <span class="morph-layer morph-check" aria-hidden="true">
          <IconCheck />
        </span>
      </button>
    </div>
  </header>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import {
  getCurrentTab,
  okToInjectContentScript,
  startTabQrCapture,
} from "../../utils";
import { useStyleStore } from "../../store/Style";
import { useAccountsStore } from "../../store/Accounts";
import { useBackupStore } from "../../store/Backup";
import { useMenuStore } from "../../store/Menu";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useNotificationStore } from "../../store/Notification";

// Icons
import IconLock from "../../../svg/lock.svg";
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
    ...mapState(useCurrentViewStore, ["activeTab"]),
    headerTitle(): string {
      if (this.activeTab === "backup") {
        return this.i18n.backup;
      }
      if (this.activeTab === "settings") {
        return this.i18n.settings;
      }
      return this.i18n.extShortName;
    },
  },
  methods: {
    openBackupTab() {
      useCurrentViewStore().setTab("backup");
    },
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
    showInfo(page: string, event?: MouseEvent) {
      const menuStore = useMenuStore();
      const accountsStore = useAccountsStore();
      if (page === "AddMethodPage") {
        if (menuStore.enforcePassword && !accountsStore.defaultEncryption) {
          page = "SetPasswordPage";
        }
      }
      useStyleStore().showInfo(false, event);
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
      if (!okToInjectContentScript(tab)) {
        notificationStore.alert(
          this.i18n.capture_unsupported_url || this.i18n.capture_failed
        );
        return;
      }

      if (tab.url?.startsWith("file:")) {
        if (
          await notificationStore.confirm(this.i18n.capture_local_file_failed)
        ) {
          window.open("import.html?QrImport", "_blank");
          return;
        }
      }

      try {
        const started = await startTabQrCapture(tab);
        if (!started) {
          notificationStore.alert(this.i18n.capture_failed);
        } else {
          window.close();
        }
      } catch {
        notificationStore.alert(
          this.i18n.capture_unsupported_url || this.i18n.capture_failed
        );
      }
    },
  },
  components: {
    IconLock,
    IconScan,
    IconPencil,
    IconCheck,
    IconPlus,
  },
});
</script>
