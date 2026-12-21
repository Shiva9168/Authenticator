<template>
  <div>
    <div class="section-card">
      <a-button class="button-primary method-btn" @click="beginCapture()">
        <IconScan aria-hidden="true" />
        <span>{{ i18n.add_qr }}</span>
      </a-button>
      <a-button @click="showInfo('AddAccountPage', $event)">
        {{ i18n.add_secret }}
      </a-button>
    </div>
    <div class="section-card">
      <div class="section-title">{{ i18n.import_section }}</div>
      <a-button-link href="import.html?QrImport">{{
        i18n.import_qr_images
      }}</a-button-link>
      <div class="method-subtitle">{{ i18n.import_qr_hint }}</div>
      <a-button-link href="import.html?TextImport">{{
        i18n.import_otp_urls
      }}</a-button-link>
      <div class="method-subtitle">{{ i18n.import_otp_hint }}</div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { getCurrentTab, okToInjectContentScript } from "../../utils";
import { useAccountsStore } from "../../store/Accounts";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";
import { useCurrentViewStore } from "../../store/CurrentView";
import IconScan from "../../../svg/scan.svg";

export default defineComponent({
  components: {
    IconScan,
  },
  methods: {
    showInfo(page: string, event?: MouseEvent) {
      if (useAccountsStore().currentlyEncrypted) {
        useNotificationStore().alert(this.i18n.phrase_incorrect);
        return;
      }
      useStyleStore().showInfo(false, event);
      useCurrentViewStore().changeView(page);
    },
    async beginCapture() {
      const notificationStore = useNotificationStore();
      if (useAccountsStore().currentlyEncrypted) {
        notificationStore.alert(this.i18n.phrase_incorrect);
        return;
      }

      // Insert content script
      const tab = await getCurrentTab();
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
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["/dist/content.js"],
        });
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id },
          files: ["/css/content.css"],
        });

        chrome.runtime.sendMessage({ action: "updateContentTab", data: tab });
        chrome.tabs.sendMessage(tab.id, { action: "capture" }, (result) => {
          if (result !== "beginCapture") {
            notificationStore.alert(this.i18n.capture_failed);
          } else {
            window.close();
          }
        });
      } catch {
        notificationStore.alert(
          this.i18n.capture_unsupported_url || this.i18n.capture_failed
        );
      }
    },
  },
});
</script>
