<template>
  <div
    v-cloak
    v-bind:class="{
      'theme-dark': resolvedTheme === 'dark',
      'theme-graphite': resolvedTheme === 'graphite',
      'theme-normal': resolvedTheme === 'normal',
      'theme-accessibility': resolvedTheme === 'accessibility',
      'compact-mode': compactMode,
      hideoutline,
    }"
    v-on:mousedown="hideoutline = true"
    v-on:keydown="hideoutline = false"
  >
    <div class="popup-shell">
      <EnterPasswordPage v-if="isLocked" />

      <template v-else>
        <MainHeader />

        <div class="shell-content" ref="shellContent" @scroll="onShellScroll">
          <MainBody
            v-show="activeTab === 'vault'"
            :isScrolled="isScrolled"
            v-bind:class="{
              timeout: style.timeout && !style.isEditing,
              edit: style.isEditing,
            }"
          />
          <BackupPage v-if="activeTab === 'backup'" class="tab-page" />
          <MenuPage v-if="activeTab === 'settings'" class="tab-page" />
        </div>

        <BottomNav v-show="!isPopupWindow" />

        <PageHandler
          v-bind:class="{
            fadein: style.fadein,
            fadeout: style.fadeout,
            show: style.show,
          }"
        />

        <!-- QR -->
        <div
          id="qr"
          v-bind:class="{
            qrfadein: style.qrfadein,
            qrfadeout: style.qrfadeout,
          }"
          v-bind:style="{ 'background-image': qr }"
          v-on:click="hideQr()"
        ></div>
      </template>

      <NotificationHandler />

      <!-- EPHEMERAL MESSAGE -->
      <div
        id="notification"
        role="status"
        aria-live="polite"
        v-bind:class="{
          fadein: style.notificationFadein,
          fadeout: style.notificationFadeout,
        }"
      >
        {{ notification }}
      </div>

      <!-- CLIPBOARD -->
      <input type="text" id="codeClipboard" tabindex="-1" />
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";

import MainHeader from "./Popup/MainHeader.vue";
import MainBody from "./Popup/MainBody.vue";
import BackupPage from "./Popup/BackupPage.vue";
import MenuPage from "./Popup/MenuPage.vue";
import BottomNav from "./Popup/BottomNav.vue";
import PageHandler from "./Popup/PageHandler.vue";
import EnterPasswordPage from "./Popup/EnterPasswordPage.vue";
import NotificationHandler from "./Popup/NotificationHandler.vue";

import { useStyleStore } from "../store/Style";
import { useMenuStore } from "../store/Menu";
import { useQrStore } from "../store/Qr";
import { useNotificationStore } from "../store/Notification";
import { useCurrentViewStore } from "../store/CurrentView";
import { useAccountsStore } from "../store/Accounts";
import { attachElasticScroll } from "../utils";

export default defineComponent({
  data: function () {
    return {
      hideoutline: true,
      isScrolled: false,
      detachElasticScroll: null as (() => void) | null,
      systemPrefersDark:
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
      mediaQuery: null as MediaQueryList | null,
    };
  },
  computed: {
    ...mapState(useStyleStore, ["style"]),
    ...mapState(useMenuStore, ["theme", "compactMode"]),
    ...mapState(useQrStore, ["qr"]),
    ...mapState(useNotificationStore, ["notification"]),
    ...mapState(useCurrentViewStore, ["activeTab"]),
    ...mapState(useAccountsStore, ["isLocked"]),
    isPopupWindow(): boolean {
      const params = new URLSearchParams(document.location.search.substring(1));
      return Boolean(params.get("popup"));
    },
    resolvedTheme(): string {
      if (this.theme === "auto") {
        return this.systemPrefersDark ? "dark" : "normal";
      }
      if (
        this.theme === "normal" ||
        this.theme === "accessibility" ||
        this.theme === "dark" ||
        this.theme === "graphite"
      ) {
        return this.theme;
      }
      return "dark";
    },
  },
  watch: {
    isLocked(val: boolean) {
      if (!val) {
        this.$nextTick(() => this.bindElasticScroll());
      }
    },
    resolvedTheme: {
      immediate: true,
      handler() {
        this.syncRootAttributes();
      },
    },
  },
  mounted() {
    this.syncRootAttributes();
    if (typeof window !== "undefined" && window.matchMedia) {
      this.mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      this.mediaQuery.addEventListener("change", this.onColorSchemeChange);
    }
    this.bindElasticScroll();
  },
  beforeUnmount() {
    if (this.mediaQuery) {
      this.mediaQuery.removeEventListener("change", this.onColorSchemeChange);
    }
    this.detachElasticScroll?.();
  },
  methods: {
    syncRootAttributes() {
      if (typeof document === "undefined") {
        return;
      }
      const root = document.documentElement;
      root.classList.remove(
        "theme-dark",
        "theme-graphite",
        "theme-normal",
        "theme-accessibility"
      );
      root.classList.add(`theme-${this.resolvedTheme}`);
    },
    bindElasticScroll() {
      this.detachElasticScroll?.();
      this.detachElasticScroll = null;
      const shell = this.$refs.shellContent as HTMLElement | undefined;
      if (shell) {
        this.detachElasticScroll = attachElasticScroll(shell);
      }
    },
    onColorSchemeChange(event: MediaQueryListEvent) {
      this.systemPrefersDark = event.matches;
    },
    onShellScroll(event: Event) {
      const target = event.target as HTMLElement | null;
      this.isScrolled = Boolean(target && target.scrollTop > 2);
    },
    hideQr() {
      useStyleStore().hideQr();
    },
  },
  components: {
    MainHeader,
    MainBody,
    BackupPage,
    MenuPage,
    BottomNav,
    PageHandler,
    EnterPasswordPage,
    NotificationHandler,
  },
});
</script>
