<template>
  <div>
    <p class="import-hint">
      {{ i18n.import_backup_qr_in_batches }}
    </p>
    <div class="import-actions-center">
      <a-file-input
        button-type="file"
        accept="image/*"
        @change="importQr($event, true)"
        multiple="true"
        :label="i18n.import_backup_qr"
      />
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
import { decodeQrDataUrlRegion } from "../../models/qr-decode";
import { getEntryDataFromOTPAuthPerLine } from "../../models/backup-import";
import { EntryStorage, EntryWriteRefusedError } from "../../models/storage";
import { Encryption } from "../../models/encryption";

export default defineComponent({
  data() {
    return {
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
    async importQr(event: Event, closeWindow: Boolean) {
      this.statusMessage = "";
      this.canClose = false;
      const target = event.target as HTMLInputElement;
      if (!target || !target.files) {
        return;
      }
      if (target.files.length) {
        const otpUrlList: string[] = [];
        let hasFailedResults = false;
        for (let fileIndex = 0; fileIndex < target.files.length; fileIndex++) {
          const file = target.files[fileIndex];
          const otpUrl = await getOtpUrlFromQrFile(file);
          if (otpUrl !== null) {
            otpUrlList.push(otpUrl);
          } else {
            hasFailedResults = true;
          }
        }

        const result = await getEntryDataFromOTPAuthPerLine(
          otpUrlList.join("\n")
        );

        let importData: {
          // @ts-ignore
          key?: { enc: string; hash: string };
          [hash: string]: RawOTPStorage;
        } = result.exportData;

        const { failedCount, succeededCount } = result;

        let decryptedFileData: { [hash: string]: RawOTPStorage } = importData;

        if (Object.keys(decryptedFileData).length) {
          try {
            await EntryStorage.import(
              this.$encryption as Encryption,
              decryptedFileData
            );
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

          if (hasFailedResults) {
            this.setStatus(
              this.i18n.import_backup_qr_partly_failed,
              "warning",
              Boolean(closeWindow)
            );
          } else if (failedCount && succeededCount) {
            this.setStatus(
              this.i18n.migration_partly_fail,
              "warning",
              Boolean(closeWindow)
            );
          } else if (succeededCount) {
            this.setStatus(
              this.i18n.updateSuccess,
              "success",
              Boolean(closeWindow)
            );
          } else {
            this.setStatus(this.i18n.migration_fail, "danger", false);
          }
        } else {
          this.setStatus(this.i18n.errorqr, "danger", false);
        }
      } else {
        this.setStatus(this.i18n.updateFailure, "danger", false);
      }
      return;
    },
  },
});

async function getOtpUrlFromQrFile(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = async () => {
      try {
        const imageUrl = reader.result as string;
        const decoded = await decodeQrDataUrlRegion(imageUrl);
        if (
          !decoded ||
          (decoded.indexOf("otpauth://") !== 0 &&
            decoded.indexOf("otpauth-migration://") !== 0)
        ) {
          resolve(null);
          return;
        }
        resolve(decoded);
      } catch (error) {
        console.error(error);
        resolve(null);
      }
    };
    reader.readAsDataURL(file);
  });
}
</script>
