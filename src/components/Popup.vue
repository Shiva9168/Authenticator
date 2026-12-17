<template>
  <div
    v-cloak
    v-bind:class="{
      'theme-normal':
        resolvedTheme !== 'accessibility' &&
        resolvedTheme !== 'dark' &&
        resolvedTheme !== 'simple' &&
        resolvedTheme !== 'compact' &&
        resolvedTheme !== 'flat',
      'theme-accessibility': resolvedTheme === 'accessibility',
      'theme-dark': resolvedTheme === 'dark',
      'theme-simple': resolvedTheme === 'simple',
      'theme-compact': resolvedTheme === 'compact',
      'theme-flat': resolvedTheme === 'flat',
      hideoutline,
    }"
    v-on:mousedown="hideoutline = true"
    v-on:keydown="hideoutline = false"
  >
    <MainHeader />
    <MainBody
      v-bind:class="{
        timeout: style.timeout && !style.isEditing,
        edit: style.isEditing,
      }"
    />

    <MenuPage
      id="menu"
      v-show="style.slidein || style.slideout"
      v-bind:class="{ slidein: style.slidein, slideout: style.slideout }"
    />

    <PageHandler
      v-bind:class="{
        fadein: style.fadein,
        fadeout: style.fadeout,
        show: style.show,
      }"
    />

    <NotificationHandler />

    <!-- EPHERMAL MESSAGE -->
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

    <!-- QR -->
    <div
      id="qr"
      v-bind:class="{ qrfadein: style.qrfadein, qrfadeout: style.qrfadeout }"
      v-bind:style="{ 'background-image': qr }"
      v-on:click="hideQr()"
    ></div>

    <!-- CLIPBOARD -->
    <input type="text" id="codeClipboard" tabindex="-1" />
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";

import MainHeader from "./Popup/MainHeader.vue";
import MainBody from "./Popup/MainBody.vue";
import MenuPage from "./Popup/MenuPage.vue";
import PageHandler from "./Popup/PageHandler.vue";
import NotificationHandler from "./Popup/NotificationHandler.vue";

import { useStyleStore } from "../store/Style";
import { useMenuStore } from "../store/Menu";
import { useQrStore } from "../store/Qr";
import { useNotificationStore } from "../store/Notification";

export default defineComponent({
  data: function () {
    return {
      hideoutline: true,
      systemPrefersDark:
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
      mediaQuery: null as MediaQueryList | null,
    };
  },
  computed: {
    ...mapState(useStyleStore, ["style"]),
    ...mapState(useMenuStore, ["theme"]),
    ...mapState(useQrStore, ["qr"]),
    ...mapState(useNotificationStore, ["notification"]),
    resolvedTheme(): string {
      if (this.theme === "auto") {
        return this.systemPrefersDark ? "dark" : "normal";
      }
      return this.theme;
    },
  },
  mounted() {
    if (typeof window !== "undefined" && window.matchMedia) {
      this.mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      this.mediaQuery.addEventListener("change", this.onColorSchemeChange);
    }
  },
  beforeUnmount() {
    if (this.mediaQuery) {
      this.mediaQuery.removeEventListener("change", this.onColorSchemeChange);
    }
  },
  methods: {
    onColorSchemeChange(event: MediaQueryListEvent) {
      this.systemPrefersDark = event.matches;
    },
    hideQr() {
      useStyleStore().hideQr();
    },
  },
  components: {
    MainHeader,
    MainBody,
    MenuPage,
    PageHandler,
    NotificationHandler,
  },
});
</script>
