<template>
  <a
    role="button"
    draggable="false"
    data-x-role="entry"
    v-bind:tabindex="tabindex"
    v-bind:class="{
      entry: true,
      pinnedEntry: entry.pinned,
      'no-copy': noCopy(entry.code),
      'just-copied': justCopied,
      'is-filtered': filtered,
      'is-not-searched': notSearched,
    }"
    v-on:click="copyCode(entry)"
    v-on:keydown.enter="copyCode(entry)"
  >
    <div class="entry-left">
      <div
        class="entry-avatar"
        :class="{ monochrome: avatarStyle === 'monochrome' }"
        aria-hidden="true"
        v-bind:style="
          avatarStyle === 'colored' ? { background: avatarColor } : undefined
        "
      >
        {{ avatarText }}
      </div>
      <div class="entry-meta">
        <div class="issuer">
          <span :title="displayIssuer">{{ displayIssuer }}</span>
          <span class="pin-indicator" v-if="entry.pinned" aria-hidden="true">
            <IconPin />
          </span>
        </div>
        <div class="issuerEdit">
          <input
            v-bind:placeholder="i18n.issuer"
            type="text"
            v-model="entry.issuer"
            v-on:change="entry.update()"
            v-on:click.stop
          />
        </div>
        <div class="issuer account" v-if="entry.account" :title="entry.account">
          {{ entry.account }}
        </div>
        <div class="issuerEdit">
          <input
            v-bind:placeholder="i18n.accountName"
            type="text"
            v-model="entry.account"
            v-on:change="entry.update()"
            v-on:click.stop
          />
        </div>
      </div>
    </div>

    <div class="entry-right">
      <div
        v-bind:class="{
          code: true,
          hotp: entry.type === OTPType.hotp || entry.type === OTPType.hhex,
          timeout: isExpiring,
        }"
      >
        <Transition name="fade-pill" mode="out-in">
          <span v-if="justCopied" key="copied" class="copied-pill">{{
            i18n.copied_inline
          }}</span>
          <span
            v-else-if="style.isEditing || noCopy(entry.code)"
            key="static"
            >{{
              style.isEditing ? showBulls(entry) : showCode(entry.code)
            }}</span
          >
          <span
            v-else
            key="odometer"
            class="odometer-code"
            :aria-label="entry.code"
          >
            <span
              v-for="item in codeChars"
              :key="item.index"
              class="odometer-slot"
              :class="{ 'odometer-space': item.char === ' ' }"
            >
              <span
                v-if="/^[0-9]$/.test(item.char)"
                class="odometer-reel"
                :style="{
                  transform: `translateY(-${Number(item.char) * 10}%)`,
                }"
              >
                <span v-for="d in 10" :key="d - 1" class="odometer-digit">{{
                  d - 1
                }}</span>
              </span>
              <span v-else class="odometer-char">{{ item.char }}</span>
            </span>
          </span>
        </Transition>
      </div>

      <div
        class="sector"
        v-bind:class="{
          timeout: isExpiring,
        }"
        v-if="entry.type !== OTPType.hotp && entry.type !== OTPType.hhex"
        v-show="sectorStart"
      >
        <svg viewBox="0 0 24 24">
          <circle class="ring-track" cx="12" cy="12" r="9" />
          <circle
            class="ring-progress"
            cx="12"
            cy="12"
            r="9"
            v-bind:style="{
              strokeDashoffset: ringDashOffset,
              transition: ringTransition,
            }"
          />
        </svg>
      </div>
      <div
        v-bind:class="{ counter: true, disabled: style.hotpDisabled }"
        aria-label="Next code"
        v-if="entry.type === OTPType.hotp || entry.type === OTPType.hhex"
        v-on:click.stop="nextCode(entry)"
      >
        <IconRedo />
      </div>

      <div
        v-if="!compactMode && !style.isEditing && !noCopy(entry.code)"
        class="entry-quick-actions"
      >
        <button
          v-if="shouldShowQrIcon(entry)"
          type="button"
          class="entry-quick-btn"
          :title="i18n.show_qr"
          :aria-label="i18n.show_qr"
          v-on:click.stop="showQr(entry)"
        >
          <IconQr />
        </button>
        <button
          type="button"
          class="entry-quick-btn"
          :class="{ pinned: entry.pinned }"
          :title="i18n.pin"
          :aria-label="i18n.pin"
          v-on:click.stop="pin(entry)"
        >
          <IconPin />
        </button>
      </div>
    </div>

    <div class="entry-edit-actions">
      <button
        type="button"
        class="showqr"
        :aria-label="i18n.show_qr"
        v-if="shouldShowQrIcon(entry)"
        v-on:click.stop="showQr(entry)"
      >
        <IconQr />
      </button>
      <button
        type="button"
        class="pin"
        :aria-label="i18n.pin"
        v-on:click.stop="pin(entry)"
      >
        <IconPin />
      </button>
      <button
        type="button"
        class="deleteAction"
        :aria-label="i18n.delete"
        v-on:click.stop="removeEntry(entry)"
      >
        <IconMinusCircle />
      </button>
      <button
        type="button"
        class="movehandle"
        :aria-label="i18n.reorder"
        v-on:click.stop
      >
        <IconBars />
      </button>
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

const AVATAR_PALETTE = [
  "#2563EB",
  "#7C3AED",
  "#DB2777",
  "#059669",
  "#B45309",
  "#0891B2",
  "#4F46E5",
  "#DC2626",
];

export default defineComponent({
  data() {
    const period = Math.max(1, this.entry.period || 30);
    const nowSec = Date.now() / 1000 + (Number(UserSettings.items.offset) || 0);
    const initialFraction = (((nowSec % period) + period) % period) / period;
    return {
      justCopied: false,
      copiedTimer: null as ReturnType<typeof setTimeout> | null,
      ringSnapZero: false,
      ringIsInitialTick: true,
      ringInitialOffset: (initialFraction * 56.55).toFixed(2) as string | null,
      ringInitialDuration: Math.max(
        0.05,
        (1000 - (Date.now() % 1000)) / 1000
      ).toFixed(2),
    };
  },
  watch: {
    second(newVal: number) {
      const period = Math.max(1, this.entry.period || 30);
      const elapsed = ((newVal % period) + period) % period;
      this.ringInitialOffset = null;
      this.ringIsInitialTick = false;
      if (elapsed === 0) {
        this.ringSnapZero = true;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            this.ringSnapZero = false;
          });
        });
      }
    },
  },
  mounted() {
    if (this.ringInitialOffset !== null) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this.ringInitialOffset = null;
        });
      });
    }
  },
  computed: {
    ...mapState(useAccountsStore, [
      "OTPType",
      "sectorStart",
      "sectorOffset",
      "second",
      "encryption",
    ]),
    ...mapState(useStyleStore, ["style"]),
    ...mapState(useMenuStore, ["avatarStyle", "theme", "compactMode"]),
    isExpiring(): boolean {
      const period = Math.max(1, this.entry.period || 30);
      const elapsed = ((this.second % period) + period) % period;
      return period - elapsed <= 5;
    },
    ringDashOffset(): string {
      if (this.ringSnapZero) {
        return "0.00";
      }
      if (this.ringInitialOffset !== null) {
        return this.ringInitialOffset;
      }
      const period = Math.max(1, this.entry.period || 30);
      const elapsed = ((this.second % period) + period) % period;
      return (((elapsed + 1) / period) * 56.55).toFixed(2);
    },
    ringTransition(): string {
      if (this.ringSnapZero || this.ringInitialOffset !== null) {
        return "none";
      }
      if (this.ringIsInitialTick) {
        return `stroke-dashoffset ${this.ringInitialDuration}s linear`;
      }
      return "stroke-dashoffset 0.98s linear";
    },
    displayIssuer(): string {
      const clean = this.entry.issuer.split("::")[0].trim();
      return clean || this.entry.account || "OTP";
    },
    avatarText(): string {
      const source = this.displayIssuer.replace(/[^a-zA-Z0-9\s]/g, "").trim();
      if (!source) {
        return "#";
      }
      const parts = source.split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return source.slice(0, 2).toUpperCase();
    },
    avatarColor(): string {
      let hash = 0;
      const key = this.displayIssuer.toLowerCase();
      for (let i = 0; i < key.length; i++) {
        hash = key.charCodeAt(i) + ((hash << 5) - hash);
      }
      return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
    },
    codeChars(): Array<{ index: number; char: string }> {
      const formatted = this.formatCode(this.showCode(this.entry.code));
      return formatted.split("").map((char, index) => ({ index, char }));
    },
  },
  props: {
    entry: {
      type: OTPEntry,
      required: true,
    },
    tabindex: Number,
    filtered: Boolean,
    notSearched: Boolean,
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
    formatCode(code: string): string {
      if (/^\d{6}$/.test(code)) {
        return `${code.slice(0, 3)} ${code.slice(3)}`;
      }
      if (/^\d{8}$/.test(code)) {
        return `${code.slice(0, 4)} ${code.slice(4)}`;
      }
      return code;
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

            this.justCopied = true;
            if (this.copiedTimer) {
              clearTimeout(this.copiedTimer);
            }
            this.copiedTimer = setTimeout(() => {
              this.justCopied = false;
            }, 1200);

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
  const tab = await getCurrentTab();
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
