<template>
  <div id="menuBody">
    <div class="menuList">
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.advisor"
        v-on:click="showInfo('AdvisorPage', $event)"
      >
        <span><IconAdvisor /></span>{{ i18n.advisor }}
      </button>
      <a class="menu-link" href="permissions.html" target="_blank">
        <span class="menu-row" v-bind:title="i18n.permissions">
          <span><IconClipboardCheck /></span>{{ i18n.permissions }}
        </span>
      </a>
    </div>
    <div class="menuList">
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.security"
        v-on:click="showInfo('SetPasswordPage', $event)"
      >
        <span><IconLock /></span>{{ i18n.security }}
      </button>
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.sync_clock"
        v-on:click="syncClock()"
        v-if="isSupported"
      >
        <span><IconSync /></span>{{ i18n.sync_clock }}
      </button>
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.resize_popup_page"
        v-on:click="showInfo('PreferencesPage', $event)"
      >
        <span><IconWrench /></span>{{ i18n.resize_popup_page }}
      </button>
    </div>
    <div class="menuList">
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.feedback"
        v-on:click="openHelp()"
      >
        <span><IconComments /></span>{{ i18n.feedback }}
      </button>
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.contribute"
        v-on:click="openLink(links.contribute)"
      >
        <span><IconGlobe /></span>{{ i18n.contribute }}
      </button>
      <button
        type="button"
        class="menu-row"
        v-bind:title="i18n.source"
        v-on:click="openLink(links.sourceCode)"
      >
        <span><IconCode /></span>{{ i18n.source }}
      </button>
      <a class="menu-link" href="licenses.html" target="_blank">
        <span class="menu-row" v-bind:title="i18n.about">
          <span><IconInfo /></span>{{ i18n.about }}
        </span>
      </a>
    </div>
    <div id="version">Version {{ version }}</div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { APP_LINKS } from "../../config/links";
import { syncTimeWithGoogle } from "../../syncTime";
import { useMenuStore } from "../../store/Menu";
import { useStyleStore } from "../../store/Style";
import { useAccountsStore } from "../../store/Accounts";
import { useNotificationStore } from "../../store/Notification";
import { useCurrentViewStore } from "../../store/CurrentView";

import IconInfo from "../../../svg/info.svg";
import IconLock from "../../../svg/lock.svg";
import IconSync from "../../../svg/sync.svg";
import IconWrench from "../../../svg/wrench.svg";
import IconAdvisor from "../../../svg/lightbulb.svg";
import IconComments from "../../../svg/comments.svg";
import IconGlobe from "../../../svg/globe.svg";
import IconCode from "../../../svg/code.svg";
import IconClipboardCheck from "../../../svg/clipboard-check.svg";
import { isSafari } from "../../browser";
import { UserSettings } from "../../models/settings";

export default defineComponent({
  components: {
    IconInfo,
    IconLock,
    IconSync,
    IconWrench,
    IconAdvisor,
    IconComments,
    IconGlobe,
    IconCode,
    IconClipboardCheck,
  },
  computed: {
    links() {
      return APP_LINKS;
    },
    version: function () {
      return useMenuStore().version;
    },
    isSupported(): boolean {
      return !isSafari;
    },
  },
  methods: {
    openHelp() {
      let url = APP_LINKS.issues;

      const feedbackURL = useMenuStore().feedbackURL;
      if (typeof feedbackURL === "string" && feedbackURL) {
        url = feedbackURL;
      }

      chrome.tabs.create({ url });
    },
    openLink(url: string) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    },
    showInfo(tab: string, event?: MouseEvent) {
      if (useAccountsStore().currentlyEncrypted) {
        if (tab === "SetPasswordPage") {
          useNotificationStore().alert(this.i18n.phrase_incorrect);
          return;
        }
      }
      useStyleStore().showInfo(false, event);
      useCurrentViewStore().changeView(tab);
      return;
    },
    syncClock() {
      chrome.permissions.request(
        { origins: ["https://www.google.com/"] },
        async (granted) => {
          if (granted) {
            await UserSettings.updateItems();
            const message = await syncTimeWithGoogle();
            useNotificationStore().ephermalMessage(this.i18n[message]);
          }
          return;
        }
      );
      return;
    },
  },
});
</script>
