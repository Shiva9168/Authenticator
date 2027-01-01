<template>
  <div class="file-import">
    <template v-if="!getFilePassphrase">
      <label
        class="dropzone"
        :class="{ dragover: isDragover }"
        @dragover.prevent="isDragover = true"
        @dragleave.prevent="isDragover = false"
        @drop.prevent="onDropFile($event)"
      >
        <input
          type="file"
          class="dropzone-input"
          accept="application/json, text/plain, .2fas"
          @change="importFile($event, true)"
        />
        <div class="dropzone-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M12 3v12" />
            <polyline points="7 8 12 3 17 8" />
            <path d="M5 21h14" />
          </svg>
        </div>
        <div class="dropzone-text">
          <div class="dropzone-title">
            {{ i18n.import_drop_file || "Drop a backup file here" }}
          </div>
          <div class="dropzone-hint">
            {{
              i18n.import_file_accepts ||
              "Supports .json, .2fas, and .txt backups"
            }}
          </div>
        </div>
        <span class="dropzone-btn">{{
          i18n.import_choose_file || "Choose file"
        }}</span>
      </label>
      <div class="import-note">
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="11" width="16" height="10" rx="2.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        <span>{{
          i18n.import_encrypted_note ||
          "Encrypted backups will prompt for your password locally."
        }}</span>
      </div>
    </template>
    <div class="import_file_passphrase" v-else>
      <div v-if="selectedFileName" class="file-card">
        <div class="file-card-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M14 3v5h5" />
            <path
              d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9l5 5v11a2 2 0 0 1-2 2z"
            />
          </svg>
        </div>
        <div class="file-card-text">
          <div class="file-card-name">{{ selectedFileName }}</div>
          <div class="file-card-badge">
            <svg
              viewBox="0 0 24 24"
              width="11"
              height="11"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="4" y="11" width="16" height="10" rx="2.5" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            {{ i18n.import_enc_required || "Password required" }}
          </div>
        </div>
        <button
          type="button"
          class="file-card-remove"
          :aria-label="i18n.close || 'Remove file'"
          @click="cancelPassphrase()"
        >
          &times;
        </button>
      </div>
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
import {
  decrypt2FasBackup,
  decryptAegisVault,
  detectExternalBackupFormat,
  parse2FasPlaintext,
  parseAegisPlaintext,
  parseBitwardenJson,
} from "../../models/external-importers";
import { EntryStorage, EntryWriteRefusedError } from "../../models/storage";
import { Encryption } from "../../models/encryption";

export default defineComponent({
  data: function () {
    return {
      getFilePassphrase: false,
      isDragover: false,
      selectedFileName: "",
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
    onDropFile(event: DragEvent) {
      this.isDragover = false;
      const file = event.dataTransfer?.files?.[0];
      if (!file) {
        return;
      }
      this.processFile(file, true);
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
        this.processFile(file, closeWindow);
      } else {
        this.setStatus(this.i18n.migration_fail, "danger", false);
      }
      return;
    },
    processFile(file: File, closeWindow: Boolean) {
      this.statusMessage = "";
      this.canClose = false;
      this.selectedFileName = file.name;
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
        const rawText = String(reader.result || "").trim();
        let parsedJson: unknown = null;
        let hasParsedJson = false;
        if (rawText.startsWith("otpauth")) {
          const result = await getEntryDataFromOTPAuthPerLine(rawText);
          importData = result.exportData;
          failedCount = result.failedCount;
          succeededCount = result.succeededCount;
        } else {
          try {
            parsedJson = JSON.parse(rawText);
            hasParsedJson = true;
          } catch (e) {
            if (!(e instanceof SyntaxError)) {
              console.warn(e);
            }
            const result = await getEntryDataFromOTPAuthPerLine(rawText);
            importData = result.exportData;
            failedCount = result.failedCount;
            succeededCount = result.succeededCount;
          }
        }

        let requiresPassphrase = false;
        let externalHandled = false;

        if (hasParsedJson) {
          const external = detectExternalBackupFormat(parsedJson);
          if (external) {
            externalHandled = true;
            if (external.format === "bitwarden" && external.encrypted) {
              this.getFilePassphrase = false;
              this.importFilePassphrase = "";
              this.selectedFileName = "";
              this.setStatus(
                "Bitwarden encrypted exports are not supported. Export as unencrypted JSON instead.",
                "danger",
                false
              );
              return;
            }
            if (external.format === "ente" && external.encrypted) {
              this.getFilePassphrase = false;
              this.importFilePassphrase = "";
              this.selectedFileName = "";
              this.setStatus(
                "Ente Auth encrypted exports are not supported yet. Export as unencrypted .txt instead.",
                "danger",
                false
              );
              return;
            }

            requiresPassphrase = external.encrypted;
            try {
              let password: string | null = null;
              if (external.encrypted) {
                password = await this.getOldPassphrase();
                if (!password) {
                  this.getFilePassphrase = false;
                  this.importFilePassphrase = "";
                  this.selectedFileName = "";
                  return;
                }
              }

              if (external.format === "aegis") {
                decryptedFileData = external.encrypted
                  ? await decryptAegisVault(parsedJson, password as string)
                  : await parseAegisPlaintext(parsedJson);
              } else if (external.format === "twofas") {
                decryptedFileData = external.encrypted
                  ? await decrypt2FasBackup(parsedJson, password as string)
                  : await parse2FasPlaintext(parsedJson);
              } else if (external.format === "bitwarden") {
                decryptedFileData = await parseBitwardenJson(parsedJson);
              }
              succeededCount = Object.keys(decryptedFileData).length;
            } catch {
              decryptedFileData = {};
            }
          } else {
            importData = parsedJson as typeof importData;
            succeededCount = Object.keys(importData).filter(
              (key) => ["key", "enc", "hash"].indexOf(key) === -1
            ).length;
          }
        }

        if (!externalHandled) {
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
              requiresPassphrase = true;
              try {
                const oldPassphrase = await this.getOldPassphrase();
                if (!oldPassphrase) {
                  this.getFilePassphrase = false;
                  this.importFilePassphrase = "";
                  this.selectedFileName = "";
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
        }
        this.getFilePassphrase = false;
        this.importFilePassphrase = "";
        this.selectedFileName = "";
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
      this.selectedFileName = "";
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
