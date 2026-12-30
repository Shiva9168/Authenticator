<template>
  <section class="onboarding-card">
    <div class="onboarding-icon" aria-hidden="true">
      <IconKey />
    </div>
    <h2 class="onboarding-title">{{ i18n.extShortName }}</h2>
    <p class="onboarding-desc">{{ i18n.no_entires }}</p>
    <div class="onboarding-actions">
      <button
        type="button"
        class="onboarding-btn onboarding-btn-primary"
        @click="scanQr()"
      >
        {{ i18n.add_qr }}
      </button>
      <button type="button" class="onboarding-btn" @click="openManualEntry()">
        {{ i18n.add_secret }}
      </button>
      <button type="button" class="onboarding-btn" @click="openImport()">
        {{ i18n.import_backup }}
      </button>
    </div>
    <a
      class="onboarding-link"
      href="#"
      @click.prevent="openLink(quickstartUrl)"
    >
      {{ i18n.learn_more }}
    </a>
  </section>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { APP_LINKS } from "../../config/links";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";
import {
  getCurrentTab,
  okToInjectContentScript,
  startTabQrCapture,
} from "../../utils";
import IconKey from "../../../svg/key-solid.svg";

export default defineComponent({
  name: "Onboarding",
  components: {
    IconKey,
  },
  data() {
    return {
      quickstartUrl: APP_LINKS.quickstart,
    };
  },
  methods: {
    openLink(url: string) {
      chrome.tabs.create({ url });
    },
    openManualEntry() {
      useCurrentViewStore().changeView("AddAccountPage");
      useStyleStore().showInfo();
    },
    openImport() {
      window.open("import.html", "_blank");
    },
    async scanQr() {
      const notificationStore = useNotificationStore();
      const tab = await getCurrentTab();
      if (!tab || !okToInjectContentScript(tab)) {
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
});
</script>
