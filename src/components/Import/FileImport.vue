<template>
  <div>
    <a-file-input
      button-type="file"
      accept="application/json, text/plain"
      v-if="!getFilePassphrase"
      @change="importFile($event, true)"
      :label="i18n.import_backup_file"
    />
    <div class="import_file_passphrase" v-else>
      <p class="error_password">{{ i18n.passphrase_info }}</p>
      <a-text-input
        :label="i18n.phrase"
        type="password"
        @enter="readFilePassphrase = true"
        v-model="importFilePassphrase"
      />
      <a-button @click="readFilePassphrase = true">{{ i18n.ok }}</a-button>
    </div>
    <div
      v-if="statusMessage"
      class="import-status"
      :class="statusType"
      role="status"
    >
      <span>{{ statusMessage }}</span>
      <button
        v-if="canClose"
        type="button"
        class="import-status-close"
        @click="closeTab()"
      >
        {{ i18n.close }}
      </button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import {
  decryptBackupData,
  getEntryDataFromOTPAuthPerLine,
  normalizeImportKeys,
} from "../../import";
import { EntryStorage } from "../../models/storage";
import { Encryption } from "../../models/encryption";

export default defineComponent({
  data: function () {
    return {
      getFilePassphrase: false,
      readFilePassphrase: false,
      importFilePassphrase: "",
      statusMessage: "",
      statusType: "success" as "success" | "warning" | "danger",
      canClose: false,
    };
  },
  methods: {
    closeTab() {
      window.close();
    },
    setStatus(
      message: string,
      type: "success" | "warning" | "danger",
      canClose = false
    ) {
      this.statusMessage = message;
      this.statusType = type;
      this.canClose = canClose;
    },
    importFile(event: Event, closeWindow: Boolean) {
      this.statusMessage = "";
      this.canClose = false;
      const target = event.target as HTMLInputElement;
      if (!target || !target.files) {
        return;
      }
      if (target.files[0]) {
        const reader = new FileReader();
        let decryptedFileData: { [hash: string]: RawOTPStorage } = {};
        reader.onload = async () => {
          let importData: {
            // @ts-ignore
            key?: { enc: string; hash: string };
            [hash: string]: RawOTPStorage | Key;
            // Bug #557, uploaded backups were missing `key`
            // @ts-ignore
            enc?: string;
            // @ts-ignore
            hash?: string;
          } = {};
          let failedCount = 0;
          let succeededCount = 0;
          try {
            importData = JSON.parse(reader.result as string);
            succeededCount = Object.keys(importData).filter(
              (key) => ["key", "enc", "hash"].indexOf(key) === -1
            ).length;
          } catch (e) {
            console.warn(e);
            const result = await getEntryDataFromOTPAuthPerLine(
              reader.result as string
            );
            importData = result.exportData;
            failedCount = result.failedCount;
            succeededCount = result.succeededCount;
          }

          normalizeImportKeys(importData);

          for (const hash in importData) {
            const possibleEntry = importData[hash];
            if (
              !possibleEntry ||
              typeof possibleEntry !== "object" ||
              possibleEntry.dataType === "Key"
            ) {
              // don't try to import keys as an OTPEntry
              continue;
            }

            if (possibleEntry.keyId || possibleEntry.encrypted) {
              try {
                const oldPassphrase:
                  | string
                  | null = await this.getOldPassphrase();

                decryptedFileData = await decryptBackupData(
                  importData,
                  oldPassphrase
                );

                break;
              } catch {
                break;
              }
            } else {
              decryptedFileData[hash] = possibleEntry;
            }
          }
          if (Object.keys(decryptedFileData).length) {
            await EntryStorage.import(
              this.$encryption as Encryption,
              decryptedFileData
            );
            if (failedCount === 0) {
              this.setStatus(
                this.i18n.updateSuccess,
                "success",
                Boolean(closeWindow)
              );
            } else if (succeededCount) {
              this.setStatus(
                this.i18n.migration_partly_fail,
                "warning",
                Boolean(closeWindow)
              );
            } else {
              this.setStatus(this.i18n.migration_fail, "danger", false);
            }
          } else {
            this.setStatus(this.i18n.migration_fail, "danger", false);
            this.getFilePassphrase = false;
            this.importFilePassphrase = "";
          }
        };
        reader.readAsText(target.files[0], "utf8");
      } else {
        this.setStatus(this.i18n.migration_fail, "danger", false);
      }
      return;
    },
    async getOldPassphrase() {
      this.getFilePassphrase = true;
      while (true) {
        if (this.readFilePassphrase) {
          if (this.importFilePassphrase) {
            this.readFilePassphrase = false;
            break;
          } else {
            this.readFilePassphrase = false;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return this.importFilePassphrase;
    },
  },
});
</script>
