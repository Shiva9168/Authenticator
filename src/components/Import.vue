<template>
  <div id="import">
    <header class="import-header">
      <h1>{{ i18n.import_backup }}</h1>
      <p id="import_info">
        {{ i18n.otp_backup_inform }}
        <a href="#" v-on:click.prevent="openLink(backupHelpUrl)">{{
          i18n.otp_backup_learn
        }}</a>
      </p>
    </header>

    <div v-if="!shouldShowPassphrase" class="import-body">
      <div class="import-notice" role="note">
        {{ i18n.import_overwrite_notice }}
      </div>

      <div class="import_tab" role="tablist">
        <input
          type="radio"
          id="import_file_radio"
          value="FileImport"
          v-model="importType"
        />
        <label for="import_file_radio">{{ i18n.import_backup_file }}</label>
        <input
          type="radio"
          id="import_qr_radio"
          value="QrImport"
          v-model="importType"
        />
        <label for="import_qr_radio">{{ i18n.import_backup_qr }}</label>
        <input
          type="radio"
          id="import_code_radio"
          value="TextImport"
          v-model="importType"
        />
        <label for="import_code_radio">{{ i18n.import_backup_code }}</label>
      </div>

      <div class="import-panel">
        <component v-bind:is="importType" />
      </div>
    </div>

    <div v-if="shouldShowPassphrase" class="error_password">
      {{ i18n.import_error_password }}
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { APP_LINKS } from "../config/links";
import FileImport from "./Import/FileImport.vue";
import QrImport from "./Import/QrImport.vue";
import TextImport from "./Import/TextImport.vue";

export default defineComponent({
  data: function () {
    const query = location.search ? location.search.substr(1) : "";
    const importType = ["FileImport", "QrImport", "TextImport"].includes(query)
      ? query
      : "FileImport";
    return {
      importType,
      shouldShowPassphrase: shouldShowPassphrase(this.$entries),
      backupHelpUrl: APP_LINKS.backupHelp,
    };
  },
  methods: {
    openLink(url: string) {
      window.open(url, "_blank");
    },
  },
  components: {
    FileImport,
    QrImport,
    TextImport,
  },
  mounted() {
    chrome.runtime.onMessage.addListener((event) => {
      if (event.action === "stopImport") {
        this.shouldShowPassphrase = true;
      }

      // https://stackoverflow.com/a/56483156
      return true;
    });
  },
});

function shouldShowPassphrase(entries: OTPEntryInterface[]) {
  for (const entry of entries) {
    if (!entry.secret) {
      return true;
    }
  }
  return false;
}
</script>
