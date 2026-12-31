<template>
  <div>
    <section class="prefs-section">
      <div class="prefs-section-title">
        {{ i18n.prefs_appearance || "Appearance" }}
      </div>
      <a-select-input :label="i18n.theme" v-model="theme" ref="themeSelect">
        <option value="dark">{{ i18n.theme_dark }}</option>
        <option value="graphite">{{ i18n.theme_graphite }}</option>
        <option value="normal">{{ i18n.theme_light }}</option>
        <option value="auto">{{ i18n.theme_system }}</option>
        <option value="accessibility">{{ i18n.theme_high_contrast }}</option>
      </a-select-input>
      <a-select-input :label="i18n.avatar_style" v-model="avatarStyle">
        <option value="monochrome">{{ i18n.avatar_style_monochrome }}</option>
        <option value="colored">{{ i18n.avatar_style_colored }}</option>
      </a-select-input>
      <a-select-input
        :label="i18n.timer_style || 'Timer Style'"
        v-model="timerStyle"
      >
        <option value="ring">
          {{ i18n.timer_style_ring || "Ring" }}
        </option>
        <option value="bar">
          {{ i18n.timer_style_bar || "Bar" }}
        </option>
      </a-select-input>
      <a-toggle-input :label="i18n.compact_mode" v-model="compactMode" />
      <a-select-input :label="i18n.popup_width" v-model="popupWidth">
        <option value="360">{{ i18n.popup_width_compact }}</option>
        <option value="420">{{ i18n.popup_width_default }}</option>
        <option value="500">{{ i18n.popup_width_wide }}</option>
      </a-select-input>
      <a-select-input :label="i18n.scale" v-model="zoom">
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
    </section>

    <section class="prefs-section">
      <div class="prefs-section-title">
        {{ i18n.prefs_behavior || "Behavior" }}
      </div>
      <a-select-input
        :label="i18n.default_sort || 'Default Sort'"
        v-model="sortMode"
      >
        <option value="manual">{{ i18n.sort_manual || "Manual order" }}</option>
        <option value="az">{{ i18n.sort_az || "A–Z" }}</option>
        <option value="za">{{ i18n.sort_za || "Z–A" }}</option>
      </a-select-input>
      <a-toggle-input
        :label="i18n.hide_codes || 'Hide Codes'"
        v-model="hideCodes"
      />
      <a-toggle-input :label="i18n.use_autofill" v-model="useAutofill" />
      <a-toggle-input :label="i18n.smart_filter" v-model="smartFilter" />
      <a-toggle-input
        :label="i18n.enable_context_menu"
        v-model="enableContextMenu"
        @change="requireContextMenuPermission()"
        v-if="isSupported"
      />
      <div v-if="hasGroups" class="prefs-group-actions">
        <button
          type="button"
          class="prefs-group-btn"
          @click="setAllGroupsCollapsed(false)"
        >
          {{ i18n.expand_all_groups || "Expand all groups" }}
        </button>
        <button
          type="button"
          class="prefs-group-btn"
          @click="setAllGroupsCollapsed(true)"
        >
          {{ i18n.collapse_all_groups || "Collapse all groups" }}
        </button>
      </div>
    </section>

    <section class="prefs-section">
      <div class="prefs-section-title">
        {{ i18n.prefs_security || "Security & Sync" }}
      </div>
      <a-select-input
        :label="i18n.autolock"
        v-model="autolock"
        :disabled="Boolean(enforceAutolock)"
        v-if="!!defaultEncryption"
      >
        <option value="0">{{ i18n.off }}</option>
        <option value="1">1m</option>
        <option value="5">5m</option>
        <option value="15">15m</option>
        <option value="30">30m</option>
        <option value="60">1h</option>
      </a-select-input>
      <a-select-input
        :label="i18n.clipboard_auto_clear"
        v-model="clipboardClearSeconds"
      >
        <option value="0">{{ i18n.off }}</option>
        <option value="15">15s</option>
        <option value="30">30s</option>
        <option value="60">60s</option>
        <option value="120">2m</option>
        <option value="300">5m</option>
      </a-select-input>
      <a-toggle-input
        :label="i18n.browser_sync"
        v-model="browserSync"
        :disabled="Boolean(storageArea) || isMigrating"
        @change="onBrowserSyncChange()"
      />
    </section>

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
    popupWidth: {
      get(): number {
        return useMenuStore().popupWidth;
      },
      set(width: number | string) {
        useMenuStore().setPopupWidth(Number(width) || 360);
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
        const prev = useMenuStore().smartFilter;
        useMenuStore().setSmartFilter(smartFilter);
        if (smartFilter) {
          useNotificationStore().alert(this.i18n.activate_auto_filter, () => {
            useMenuStore().setSmartFilter(prev);
          });
        }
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
    hideCodes: {
      get(): boolean {
        return useMenuStore().hideCodes;
      },
      set(hideCodes: boolean) {
        useMenuStore().setHideCodes(hideCodes);
      },
    },
    sortMode: {
      get(): "manual" | "az" | "za" {
        return useAccountsStore().sortMode;
      },
      set(mode: "manual" | "az" | "za") {
        void useAccountsStore().setSortMode(mode);
      },
    },
    hasGroups(): boolean {
      return useAccountsStore().availableGroups.length > 0;
    },
    theme: {
      get(): string {
        return useMenuStore().theme;
      },
      set(theme: string) {
        const el = (this.$refs.themeSelect as { $el?: HTMLElement } | undefined)
          ?.$el;
        const rect = el?.getBoundingClientRect();
        const origin = rect
          ? { x: rect.left + rect.width * 0.75, y: rect.top + rect.height / 2 }
          : undefined;
        useMenuStore().setTheme(theme, origin);
      },
    },
    compactMode: {
      get(): boolean {
        return useMenuStore().compactMode;
      },
      set(compactMode: boolean) {
        useMenuStore().setCompactMode(compactMode);
      },
    },
    avatarStyle: {
      get(): string {
        return useMenuStore().avatarStyle;
      },
      set(style: string) {
        useMenuStore().setAvatarStyle(style);
      },
    },
    timerStyle: {
      get(): string {
        return useMenuStore().timerStyle;
      },
      set(style: string) {
        useMenuStore().setTimerStyle(style);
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
      set(autolock: number | string) {
        useMenuStore().setAutolock(Number(autolock) || 0);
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
      isMigrating: false,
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
    async setAllGroupsCollapsed(collapsed: boolean) {
      await useAccountsStore().setAllGroupsCollapsed(collapsed);
    },
    async onBrowserSyncChange() {
      if (this.newStorageLocation === "sync" && !this.defaultEncryption) {
        const confirmed = await useNotificationStore().confirm(
          this.i18n.sync_unencrypted_warning ||
            "No vault password is set. Enabling Browser Sync will store your accounts unencrypted in browser sync storage. Continue anyway?"
        );
        if (!confirmed) {
          this.newStorageLocation = "local";
          return;
        }
      }
      this.migrateStorage();
    },
    migrateStorage() {
      const notificationStore = useNotificationStore();
      this.isMigrating = true;
      useAccountsStore()
        .migrateStorage(this.newStorageLocation)
        .then((m) => {
          if (m === "updateSuccess") {
            notificationStore.ephermalMessage(this.i18n[m]);
          } else {
            notificationStore.alert(this.i18n[m]);
          }
        })
        .catch((r: string) => {
          notificationStore.alert(this.i18n.updateFailure + r);
        })
        .finally(() => {
          this.isMigrating = false;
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
