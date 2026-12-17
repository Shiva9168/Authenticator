<template>
  <div>
    <a-select-input
      :label="i18n.theme"
      v-model="theme"
      style="margin-left: 10px"
    >
      <option value="auto">{{ i18n.theme_system || "System" }}</option>
      <option value="normal">{{ i18n.theme_light }}</option>
      <option value="dark">{{ i18n.theme_dark }}</option>
      <option value="simple">{{ i18n.theme_simple }}</option>
      <option value="compact">{{ i18n.theme_compact }}</option>
      <option value="accessibility">{{ i18n.theme_high_contrast }}</option>
      <option value="flat">{{ i18n.theme_flat }}</option>
    </a-select-input>
    <a-select-input
      :label="i18n.scale"
      v-model="zoom"
      style="margin-left: 10px"
    >
      <option value="125">125%</option>
      <option value="100">100%</option>
      <option value="90">90%</option>
      <option value="80">80%</option>
      <option value="67">67%</option>
      <option value="57">57%</option>
      <option value="50">50%</option>
      <option value="40">40%</option>
      <option value="33">33%</option>
      <option value="25">25%</option>
      <option value="20">20%</option>
    </a-select-input>
    <a-toggle-input :label="i18n.use_autofill" v-model="useAutofill" />
    <a-toggle-input
      :label="i18n.browser_sync"
      v-model="browserSync"
      :disabled="storageArea"
      @change="migrateStorage()"
    />
    <a-toggle-input :label="i18n.smart_filter" v-model="smartFilter" />
    <a-toggle-input
      :label="i18n.enable_context_menu"
      v-model="enableContextMenu"
      @change="requireContextMenuPermission()"
      v-if="isSupported"
    />
    <div class="control-group" v-show="!!defaultEncryption">
      <label class="combo-label">{{ i18n.autolock }}</label>
      <input
        class="input"
        type="number"
        min="0"
        style="width: 70px; text-align: center"
        v-model="autolock"
        :disabled="Boolean(enforceAutolock)"
      />
      <span class="combo-label" style="margin-left: 0; margin-right: 20px">{{
        i18n.minutes
      }}</span>
    </div>
    <a-select-input
      :label="i18n.clipboard_auto_clear || 'Clipboard Auto-Clear'"
      v-model="clipboardClearSeconds"
      style="margin-left: 10px"
    >
      <option value="0">{{ i18n.off || "Off" }}</option>
      <option value="15">15s</option>
      <option value="30">30s</option>
      <option value="60">60s</option>
    </a-select-input>
    <a-button @click="popOut()">{{ i18n.popout }}</a-button>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { isFirefox, isSafari } from "../../browser";
import { UserSettings } from "../../models/settings";
import { useMenuStore } from "../../store/Menu";
import { useNotificationStore } from "../../store/Notification";
import { useAccountsStore } from "../../store/Accounts";
import { useCurrentViewStore } from "../../store/CurrentView";

export default defineComponent({
  computed: {
    zoom: {
      get(): number {
        return useMenuStore().zoom;
      },
      set(zoom: number) {
        useMenuStore().setZoom(zoom);
      },
    },
    useAutofill: {
      get(): boolean {
        return useMenuStore().useAutofill;
      },
      set(useAutofill: boolean) {
        useMenuStore().setAutofill(useAutofill);
      },
    },
    smartFilter: {
      get(): boolean {
        return useMenuStore().smartFilter;
      },
      set(smartFilter: boolean) {
        useMenuStore().setSmartFilter(smartFilter);
        useNotificationStore().alert(this.i18n.activate_auto_filter);
      },
    },
    enableContextMenu: {
      get(): boolean {
        return useMenuStore().enableContextMenu;
      },
      set(enableContextMenu: boolean) {
        useMenuStore().setEnableContextMenu(enableContextMenu);
      },
    },
    theme: {
      get(): string {
        return useMenuStore().theme;
      },
      set(theme: string) {
        useMenuStore().setTheme(theme);
      },
    },
    defaultEncryption(): string {
      return useAccountsStore().defaultEncryption;
    },
    enforceAutolock() {
      return useMenuStore().enforceAutolock;
    },
    autolock: {
      get(): number {
        const menuStore = useMenuStore();
        if (menuStore.enforceAutolock) {
          return Number(menuStore.enforceAutolock);
        }
        return menuStore.autolock;
      },
      set(autolock: number) {
        useMenuStore().setAutolock(autolock);
        chrome.runtime.sendMessage({ action: "resetAutolock" });
      },
    },
    clipboardClearSeconds: {
      get(): number {
        return useMenuStore().clipboardClearSeconds;
      },
      set(seconds: number | string) {
        useMenuStore().setClipboardClearSeconds(Number(seconds) || 0);
      },
    },
    storageArea() {
      return useMenuStore().storageArea;
    },
    browserSync: {
      get(): boolean {
        return this.newStorageLocation === "sync";
      },
      set(value: boolean) {
        this.newStorageLocation = value ? "sync" : "local";
      },
    },
    isSupported(): boolean {
      return !isFirefox && !isSafari;
    },
  },
  data() {
    return {
      newStorageLocation: "",
    };
  },
  created() {
    UserSettings.updateItems().then(() => {
      this.newStorageLocation =
        useMenuStore().storageArea || UserSettings.items.storageLocation || "";
    });
  },
  methods: {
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
    },
    migrateStorage() {
      const currentViewStore = useCurrentViewStore();
      const notificationStore = useNotificationStore();
      currentViewStore.changeView("LoadingPage");
      useAccountsStore()
        .migrateStorage(this.newStorageLocation)
        .then((m) => {
          notificationStore.alert(this.i18n[m]);
          currentViewStore.changeView("PreferencesPage");
        })
        .catch((r: string) => {
          notificationStore.alert(this.i18n.updateFailure + r);
          currentViewStore.changeView("PreferencesPage");
        });
    },
    requireContextMenuPermission() {
      chrome.permissions.request(
        {
          permissions: ["contextMenus"],
        },
        (granted) => {
          if (!granted) {
            this.enableContextMenu = false;
            return;
          }
          chrome.runtime.sendMessage({
            action: "updateContextMenu",
          });
        }
      );
    },
  },
});
</script>
