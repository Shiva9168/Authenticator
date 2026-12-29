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
        @enter="submitPassphrase()"
        v-model="importFilePassphrase"
      />
      <div class="import-preview-actions">
        <button
          type="button"
          class="import-status-close"
          @click="cancelPassphrase()"
        >
          {{ i18n.close }}
        </button>
        <a-button class="button-primary" @click="submitPassphrase()">{{
          i18n.ok
        }}</a-button>
      </div>
    </div>
    <div v-if="pendingImportData" class="import-preview">
      <p class="import-preview-text">
        Found {{ pendingTotalCount }} account(s)
        <span v-if="pendingUpdateCount > 0">
          ({{ pendingUpdateCount }} existing will be updated)
        </span>
        <span v-if="pendingDuplicateCount > 0">
          ({{ pendingDuplicateCount }} duplicate token(s))
        </span>
      </p>
      <div class="import-preview-actions">
        <button
          type="button"
          class="import-status-close"
          @click="cancelImport()"
        >
          Cancel
        </button>
        <a-button class="button-primary" @click="confirmImport()">{{
          i18n.ok
        }}</a-button>
      </div>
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
  countExistingUpdates,
  decryptBackupData,
  getEntryDataFromOTPAuthPerLine,
  normalizeImportKeys,
} from "../../models/backup-import";
import { EntryStorage, EntryWriteRefusedError } from "../../models/storage";
import { Encryption } from "../../models/encryption";

export default defineComponent({
  data: function () {
    return {
      getFilePassphrase: false,
      passphraseResolver: null as ((value: string | null) => void) | null,
      importFilePassphrase: "",
      statusMessage: "",
      statusType: "success" as "success" | "warning" | "danger",
      canClose: false,
      pendingImportData: null as { [hash: string]: RawOTPStorage } | null,
      pendingTotalCount: 0,
      pendingUpdateCount: 0,
      pendingDuplicateCount: 0,
      pendingFailedCount: 0,
      pendingSucceededCount: 0,
      pendingCloseWindow: false,
    };
  },
  methods: {
    closeTab() {
      window.close();
    },
    cancelImport() {
      this.pendingImportData = null;
      this.pendingTotalCount = 0;
      this.pendingUpdateCount = 0;
      this.pendingDuplicateCount = 0;
    },
    async confirmImport() {
      if (!this.pendingImportData) {
        return;
      }
      const data = this.pendingImportData;
      const failedCount = this.pendingFailedCount;
      const succeededCount = this.pendingSucceededCount;
      const closeWindow = this.pendingCloseWindow;
      this.pendingImportData = null;
      try {
        await EntryStorage.import(this.$encryption as Encryption, data);
      } catch (err) {
        if (err instanceof EntryWriteRefusedError) {
          this.setStatus(
            this.i18n[err.messageKey] || err.message,
            "danger",
            Boolean(closeWindow)
          );
          return;
        }
        throw err;
      }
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
      const file = target.files[0];
      target.value = "";
      if (file) {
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

          let requiresPassphrase = false;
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
              requiresPassphrase = true;
              try {
                const oldPassphrase = await this.getOldPassphrase();
                if (!oldPassphrase) {
                  this.getFilePassphrase = false;
                  this.importFilePassphrase = "";
                  return;
                }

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
          this.getFilePassphrase = false;
          this.importFilePassphrase = "";
          if (Object.keys(decryptedFileData).length) {
            const counts = await countExistingUpdates(
              decryptedFileData,
              this.$encryption as Encryption
            );
            this.pendingImportData = decryptedFileData;
            this.pendingTotalCount = Object.keys(decryptedFileData).length;
            this.pendingUpdateCount = counts.overwriteCount;
            this.pendingDuplicateCount = counts.duplicateTokenCount;
            this.pendingFailedCount = failedCount;
            this.pendingSucceededCount = succeededCount;
            this.pendingCloseWindow = Boolean(closeWindow);
          } else {
            this.setStatus(
              requiresPassphrase
                ? this.i18n.phrase_wrong || this.i18n.migration_fail
                : this.i18n.migration_fail,
              "danger",
              false
            );
          }
        };
        reader.readAsText(file, "utf8");
      } else {
        this.setStatus(this.i18n.migration_fail, "danger", false);
      }
      return;
    },
    submitPassphrase() {
      if (!this.importFilePassphrase || !this.passphraseResolver) {
        return;
      }
      const resolve = this.passphraseResolver;
      this.passphraseResolver = null;
      resolve(this.importFilePassphrase);
    },
    cancelPassphrase() {
      const resolve = this.passphraseResolver;
      this.passphraseResolver = null;
      this.getFilePassphrase = false;
      this.importFilePassphrase = "";
      resolve?.(null);
    },
    getOldPassphrase(): Promise<string | null> {
      this.getFilePassphrase = true;
      return new Promise((resolve) => {
        this.passphraseResolver = resolve;
      });
    },
  },
});
</script>
