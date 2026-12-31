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
          <Transition :name="tabTransition" mode="out-in">
            <KeepAlive include="MainBody">
              <MainBody
                v-if="activeTab === 'vault'"
                key="vault"
                :isScrolled="isScrolled"
                v-bind:class="{
                  timeout: style.timeout && !style.isEditing,
                  edit: style.isEditing,
                }"
              />
              <BackupPage
                v-else-if="activeTab === 'backup'"
                key="backup"
                class="tab-page"
              />
              <MenuPage v-else key="settings" class="tab-page" />
            </KeepAlive>
          </Transition>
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
import { attachElasticScroll, resolveTheme } from "../utils";

export default defineComponent({
  data: function () {
    return {
      hideoutline: true,
      isScrolled: false,
      tabTransition: "tab-slide-left",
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
      return resolveTheme(this.theme);
    },
  },
  watch: {
    activeTab(nextTab: string, prevTab: string) {
      const order: Record<string, number> = {
        vault: 0,
        backup: 1,
        settings: 2,
      };
      this.tabTransition =
        (order[nextTab] ?? 0) >= (order[prevTab] ?? 0)
          ? "tab-slide-left"
          : "tab-slide-right";
      const shell = this.$refs.shellContent as HTMLElement | undefined;
      if (shell) {
        shell.scrollTop = 0;
        this.isScrolled = false;
      }
    },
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
    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", this.onBeforeUnload);
    }
    this.bindElasticScroll();
  },
  beforeUnmount() {
    if (this.mediaQuery) {
      this.mediaQuery.removeEventListener("change", this.onColorSchemeChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("beforeunload", this.onBeforeUnload);
    }
    this.detachElasticScroll?.();
  },
  methods: {
    onBeforeUnload() {
      const store = useAccountsStore();
      void store.flushPendingDelete();
      void store.flushPendingUngroup();
    },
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
