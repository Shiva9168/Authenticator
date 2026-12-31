<template>
  <div class="import-text-layout">
    <div class="import_code">
      <textarea
        spellcheck="false"
        v-model="importCode"
        placeholder="otpauth://totp/...
otpauth://totp/...
otpauth://hotp/...
..."
      ></textarea>
    </div>
    <div class="import-text-controls">
      <div class="import_encrypted">
        <input type="checkbox" id="encryptedCode" v-model="importEncrypted" />
        <label for="encryptedCode">{{ i18n.encrypted }}</label>
      </div>
      <a-text-input
        :label="i18n.phrase"
        v-model="importPassphrase"
        type="password"
        v-show="importEncrypted"
      />
      <a-button @click="importBackupCode()">
        {{ i18n.import_backup_code }}
      </a-button>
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
        <button type="button" class="import-status-close" @click="closeTab()">
          {{ i18n.close }}
        </button>
      </div>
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
      importCode: "",
      importEncrypted: false,
      importPassphrase: "",
      statusMessage: "",
      statusType: "success" as "success" | "warning" | "danger",
      pendingImportData: null as { [hash: string]: RawOTPStorage } | null,
      pendingTotalCount: 0,
      pendingUpdateCount: 0,
      pendingDuplicateCount: 0,
      pendingFailedCount: 0,
      pendingSucceededCount: 0,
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
      this.pendingImportData = null;
      try {
        await EntryStorage.import(this.$encryption as Encryption, data);
      } catch (err) {
        if (err instanceof EntryWriteRefusedError) {
          this.setStatus(this.i18n[err.messageKey] || err.message, "danger");
          return;
        }
        throw err;
      }
      if (failedCount === 0) {
        this.setStatus(this.i18n.updateSuccess, "success");
      } else if (succeededCount) {
        this.setStatus(this.i18n.import_backup_qr_partly_failed, "warning");
      } else {
        this.setStatus(this.i18n.updateFailure, "danger");
      }
    },
    setStatus(message: string, type: "success" | "warning" | "danger") {
      this.statusMessage = message;
      this.statusType = type;
    },
    async importBackupCode() {
      this.statusMessage = "";
      let exportData: {
        // @ts-ignore
        key?: { enc: string; hash: string };
        [hash: string]: OTPStorage | Key;
      } = {};
      let failedCount = 0;
      let succeededCount = 0;
      const content = this.importCode.trim();
      if (content.startsWith("otpauth")) {
        const result = await getEntryDataFromOTPAuthPerLine(content);
        exportData = result.exportData;
        failedCount = result.failedCount;
        succeededCount = result.succeededCount;
      } else {
        try {
          exportData = JSON.parse(content);
        } catch (error) {
          if (!(error instanceof SyntaxError)) {
            console.warn(error);
          }
          // Maybe one-otpauth-per line text
          const result = await getEntryDataFromOTPAuthPerLine(content);
          exportData = result.exportData;
          failedCount = result.failedCount;
          succeededCount = result.succeededCount;
        }
      }

      normalizeImportKeys(exportData);

      try {
        const passphrase: string | null =
          this.importEncrypted && this.importPassphrase
            ? this.importPassphrase
            : null;
        const decryptedbackupData = await decryptBackupData(
          exportData,
          passphrase
        );

        if (Object.keys(decryptedbackupData).length) {
          const counts = await countExistingUpdates(
            decryptedbackupData,
            this.$encryption as Encryption
          );
          this.pendingImportData = decryptedbackupData;
          this.pendingTotalCount = Object.keys(decryptedbackupData).length;
          this.pendingUpdateCount = counts.overwriteCount;
          this.pendingDuplicateCount = counts.duplicateTokenCount;
          this.pendingFailedCount = failedCount;
          this.pendingSucceededCount = succeededCount;
        } else {
          this.setStatus(this.i18n.updateFailure, "danger");
        }
        return;
      } catch (error) {
        throw error;
      }
    },
  },
});
</script>
