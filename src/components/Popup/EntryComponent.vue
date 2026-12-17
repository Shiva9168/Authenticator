<template>
  <a
    role="button"
    data-x-role="entry"
    v-bind:tabindex="tabindex"
    v-bind:class="{
      entry: true,
      pinnedEntry: entry.pinned,
      'no-copy': noCopy(entry.code),
    }"
    v-on:click="copyCode(entry)"
    v-on:keydown.enter="copyCode(entry)"
  >
    <div
      class="deleteAction"
      aria-label="Delete"
      v-on:click="removeEntry(entry)"
    >
      <IconMinusCircle />
    </div>
    <div
      class="sector"
      v-if="entry.type !== OTPType.hotp && entry.type !== OTPType.hhex"
      v-show="sectorStart"
    >
      <svg viewBox="0 0 16 16">
        <circle
          cx="8"
          cy="8"
          r="4"
          v-bind:style="{
            animationDuration: entry.period + 's',
            animationDelay: (sectorOffset % entry.period) + 's',
          }"
        />
      </svg>
    </div>
    <div
      v-bind:class="{ counter: true, disabled: style.hotpDisabled }"
      aria-label="Next code"
      v-if="entry.type === OTPType.hotp || entry.type === OTPType.hhex"
      v-on:click="nextCode(entry)"
    >
      <IconRedo />
    </div>
    <div class="issuer">
      {{
        entry.issuer.split("::")[0] +
        (theme === "compact" ? ` (${entry.account})` : "")
      }}
    </div>
    <div class="issuerEdit">
      <input
        v-bind:placeholder="i18n.issuer"
        type="text"
        v-model="entry.issuer"
        v-on:change="entry.update()"
      />
    </div>
    <div
      v-bind:class="{
        code: true,
        hotp: entry.type === OTPType.hotp || entry.type === OTPType.hhex,
        timeout: entry.period - (second % entry.period) < 5,
      }"
    >
      {{ style.isEditing ? showBulls(entry) : showCode(entry.code) }}
    </div>
    <div class="issuer account">{{ entry.account }}</div>
    <div class="issuerEdit">
      <input
        v-bind:placeholder="i18n.accountName"
        type="text"
        v-model="entry.account"
        v-on:change="entry.update()"
      />
    </div>
    <div
      class="showqr"
      aria-label="Show QR code"
      v-if="shouldShowQrIcon(entry)"
      v-on:click.stop="showQr(entry)"
    >
      <IconQr />
    </div>
    <div class="pin" aria-label="Pin" v-on:click.stop="pin(entry)">
      <IconPin />
    </div>
    <div class="movehandle">
      <IconBars />
    </div>
  </a>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import * as QRGen from "qrcode-generator";
import { OTPEntry, OTPType, CodeState, OTPAlgorithm } from "../../models/otp";
import { UserSettings } from "../../models/settings";
import { EntryStorage } from "../../models/storage";
import { getCurrentTab, okToInjectContentScript } from "../../utils";
import { useAccountsStore } from "../../store/Accounts";
import { useStyleStore } from "../../store/Style";
import { useMenuStore } from "../../store/Menu";
import { useNotificationStore } from "../../store/Notification";
import { useQrStore } from "../../store/Qr";
import { useCurrentViewStore } from "../../store/CurrentView";

import IconMinusCircle from "../../../svg/minus-circle.svg";
import IconRedo from "../../../svg/redo.svg";
import IconQr from "../../../svg/qrcode.svg";
import IconBars from "../../../svg/bars.svg";
import IconPin from "../../../svg/pin.svg";

export default defineComponent({
  computed: {
    ...mapState(useAccountsStore, [
      "OTPType",
      "sectorStart",
      "sectorOffset",
      "second",
      "encryption",
    ]),
    ...mapState(useStyleStore, ["style"]),
    ...mapState(useMenuStore, ["theme"]),
  },
  props: {
    entry: {
      type: OTPEntry,
      required: true,
    },
    tabindex: Number,
  },
  methods: {
    noCopy(code: string) {
      return (
        code === CodeState.Encrypted ||
        code === CodeState.Invalid ||
        code.startsWith("&bull;")
      );
    },
    shouldShowQrIcon(entry: OTPEntry) {
      return (
        !useMenuStore().exportDisabled &&
        entry.secret !== null &&
        entry.type !== OTPType.battle &&
        entry.type !== OTPType.steam
      );
    },
    showCode(code: string) {
      if (code === CodeState.Encrypted) {
        return this.i18n.encrypted;
      } else if (code === CodeState.Invalid) {
        return this.i18n.invalid;
      } else if (code.startsWith("&bull;")) {
        return code.replace(/&bull;/g, "\u2022");
      } else {
        return code;
      }
    },
    showBulls(entry: OTPEntry) {
      if (entry.code === CodeState.Encrypted) {
        return this.i18n.encrypted;
      } else if (entry.code === CodeState.Invalid) {
        return this.i18n.invalid;
      }

      if (entry.code.startsWith("&bull;")) {
        return entry.code.replace(/&bull;/g, "\u2022");
      }

      return new Array(entry.digits).fill("\u2022").join("");
    },
    async removeEntry(entry: OTPEntry) {
      if (await useNotificationStore().confirm(this.i18n.confirm_delete)) {
        await entry.delete();
        await useAccountsStore().deleteCode(entry.hash);
      }
      return;
    },
    async pin(entry: OTPEntry) {
      const accountsStore = useAccountsStore();
      accountsStore.pinEntry(entry);
      await EntryStorage.set(accountsStore.entries as OTPEntry[]);
      const codesEl = document.getElementById("codes") as HTMLDivElement;
      codesEl.scrollTop = 0;
    },
    showQr(entry: OTPEntry) {
      useQrStore().setQr(getQrUrl(entry));
      useStyleStore().showQr();
      return;
    },
    async nextCode(entry: OTPEntry) {
      const styleStore = useStyleStore();
      if (styleStore.style.hotpDisabled) {
        return;
      }
      styleStore.toggleHotpDisabled();
      await entry.next();
      setTimeout(() => {
        styleStore.toggleHotpDisabled();
      }, 3000);
      return;
    },
    async copyCode(entry: OTPEntry) {
      const styleStore = useStyleStore();
      const menuStore = useMenuStore();
      const notificationStore = useNotificationStore();

      if (
        styleStore.style.isEditing ||
        entry.code === CodeState.Invalid ||
        entry.code.startsWith("&bull;")
      ) {
        return;
      }

      if (entry.code === CodeState.Encrypted) {
        styleStore.showInfo(true);
        useCurrentViewStore().changeView("EnterPasswordPage");
        return;
      }

      chrome.permissions.request(
        { permissions: ["clipboardWrite"] },
        async (granted) => {
          if (granted) {
            const codeClipboard = document.getElementById(
              "codeClipboard"
            ) as HTMLInputElement;
            if (!codeClipboard) {
              return;
            }

            if (menuStore.useAutofill) {
              await insertContentScript();
              const tab = await getCurrentTab();
              if (tab && tab.id) {
                chrome.tabs.sendMessage(tab.id, {
                  action: "pastecode",
                  code: entry.code,
                });
              }
            }

            let copied = false;
            if (navigator.clipboard && navigator.clipboard.writeText) {
              try {
                await navigator.clipboard.writeText(entry.code);
                copied = true;
              } catch {
                // Fallback to execCommand below
              }
            }

            if (!copied) {
              const lastActiveElement = document.activeElement as HTMLElement;
              codeClipboard.value = entry.code;
              codeClipboard.focus();
              codeClipboard.select();
              document.execCommand("Copy");
              lastActiveElement.focus();
            }

            notificationStore.ephermalMessage(this.i18n.copied);

            const clearDelay = Number(
              UserSettings.items.clipboardClearSeconds || 0
            );
            if (
              clearDelay > 0 &&
              navigator.clipboard &&
              navigator.clipboard.writeText
            ) {
              const copiedCode = entry.code;
              setTimeout(async () => {
                try {
                  if (navigator.clipboard.readText) {
                    const current = await navigator.clipboard.readText();
                    if (current !== copiedCode) {
                      return;
                    }
                  }
                  await navigator.clipboard.writeText("");
                } catch {
                  // Ignore clipboard clear errors if window lost focus
                }
              }, clearDelay * 1000);
            }
          }
        }
      );

      return;
    },
  },
  components: {
    IconMinusCircle,
    IconRedo,
    IconQr,
    IconBars,
    IconPin,
  },
});

// TODO: move most of this to a models file and reuse for backup stuff
function getQrUrl(entry: OTPEntry) {
  const label = entry.issuer
    ? entry.issuer + ":" + entry.account
    : entry.account;
  const type =
    entry.type === OTPType.hex
      ? OTPType[OTPType.totp]
      : entry.type === OTPType.hhex
      ? OTPType[OTPType.hotp]
      : OTPType[entry.type];
  const otpauth =
    "otpauth://" +
    type +
    "/" +
    encodeURIComponent(label) +
    "?secret=" +
    entry.secret +
    (entry.issuer
      ? "&issuer=" + encodeURIComponent(entry.issuer.split("::")[0])
      : "") +
    (entry.type === OTPType.hotp || entry.type === OTPType.hhex
      ? "&counter=" + entry.counter
      : "") +
    (entry.type === OTPType.totp && entry.period !== 30
      ? "&period=" + entry.period
      : "") +
    (entry.digits !== 6 ? "&digits=" + entry.digits : "") +
    (entry.algorithm !== OTPAlgorithm.SHA1
      ? "&algorithm=" + OTPAlgorithm[entry.algorithm]
      : "");
  const qr = QRGen(0, "L");
  qr.addData(otpauth);
  qr.make();
  return qr.createDataURL(5);
}

async function insertContentScript() {
  let tab = await getCurrentTab();
  if (okToInjectContentScript(tab)) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["/dist/content.js"],
    });
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ["/css/content.css"],
    });
  }
}
</script>
