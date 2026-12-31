<template>
  <a
    role="button"
    draggable="false"
    data-x-role="entry"
    :data-entry-hash="entry.hash"
    v-bind:tabindex="tabindex"
    v-bind:class="{
      entry: true,
      pinnedEntry: entry.pinned,
      'no-copy': noCopy(entry.code),
      'just-copied': justCopied,
      'is-filtered': filtered,
      'is-not-searched': notSearched,
      'has-menu-open': moreMenuOpen,
      'is-hover-active': isHovered || isFocused || moreMenuOpen,
    }"
    v-on:click="copyCode(entry, $event)"
    v-on:keydown.enter="copyCode(entry)"
    v-on:mouseenter="onMouseEnter()"
    v-on:mouseleave="onMouseLeave()"
    v-on:focusin="isFocused = true"
    v-on:focusout="isFocused = false"
  >
    <span class="entry-ripple-layer" aria-hidden="true">
      <span
        v-for="r in ripples"
        :key="r.id"
        class="entry-ripple"
        :style="{
          left: r.x + 'px',
          top: r.y + 'px',
          width: r.size + 'px',
          height: r.size + 'px',
        }"
      ></span>
    </span>
    <div class="entry-left">
      <div
        class="entry-avatar"
        :class="{
          monochrome: avatarStyle === 'monochrome',
          'has-icon': Boolean(categoryIconPaths),
        }"
        aria-hidden="true"
        v-bind:style="
          avatarStyle === 'colored' ? { background: avatarColor } : undefined
        "
      >
        <svg
          v-if="categoryIconPaths"
          viewBox="0 0 24 24"
          class="entry-avatar-icon"
          aria-hidden="true"
        >
          <path v-for="(d, i) in categoryIconPaths" :key="i" :d="d" />
        </svg>
        <template v-else>{{ avatarText }}</template>
      </div>
      <div class="entry-meta" :title="entry.note || undefined">
        <div class="entry-top-row">
          <div class="issuer">
            <span :title="displayIssuer">{{ displayIssuer }}</span>
            <span
              class="note-indicator"
              v-if="entry.note"
              :title="entry.note"
              :aria-label="entry.note"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"
                />
                <path d="M14 2v6h6" />
                <path d="M8 13h8" />
                <path d="M8 17h5" />
              </svg>
            </span>
            <span class="pin-indicator" v-if="entry.pinned" aria-hidden="true">
              <IconPin />
            </span>
          </div>
          <div
            class="issuer account"
            v-if="entry.account"
            :title="entry.account"
          >
            {{ entry.account }}
          </div>
        </div>
        <div class="issuerEdit">
          <input
            v-bind:placeholder="i18n.issuer"
            type="text"
            v-model="entry.issuer"
            v-on:change="saveEntryEdit(entry)"
            v-on:click.stop
          />
        </div>
        <div class="issuerEdit">
          <input
            v-bind:placeholder="i18n.accountName"
            type="text"
            v-model="entry.account"
            v-on:change="saveEntryEdit(entry)"
            v-on:click.stop
          />
        </div>
        <div class="entry-bottom-row" v-show="!style.isEditing">
          <div
            v-bind:class="{
              code: true,
              hotp: entry.type === OTPType.hotp || entry.type === OTPType.hhex,
              timeout: isExpiring,
              'is-code-masked': shouldMaskCode,
            }"
          >
            <Transition name="fade-pill" mode="out-in">
              <span
                v-if="style.isEditing || shouldMaskCode || noCopy(entry.code)"
                key="static"
                >{{
                  style.isEditing || shouldMaskCode
                    ? showBulls(entry)
                    : showCode(entry.code)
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
            v-if="!compactMode && !style.isEditing && entry.code !== '-2'"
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
            <div class="entry-more-wrap">
              <button
                ref="moreBtn"
                type="button"
                class="entry-quick-btn entry-more-btn"
                :class="{ active: moreMenuOpen }"
                :title="i18n.more_actions || 'More actions'"
                :aria-label="i18n.more_actions || 'More actions'"
                aria-haspopup="menu"
                :aria-expanded="moreMenuOpen"
                v-on:click.stop="toggleMoreMenu()"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  aria-hidden="true"
                >
                  <circle cx="5" cy="12" r="2" fill="currentColor" />
                  <circle cx="12" cy="12" r="2" fill="currentColor" />
                  <circle cx="19" cy="12" r="2" fill="currentColor" />
                </svg>
              </button>
              <Transition name="entry-menu-pop">
                <div
                  v-if="moreMenuOpen"
                  class="entry-more-menu"
                  :class="{ 'open-up': moreMenuUp }"
                  role="menu"
                  v-on:click.stop
                >
                  <button
                    type="button"
                    class="entry-more-item"
                    role="menuitem"
                    v-on:click="onMoreEdit(entry, $event)"
                  >
                    {{ i18n.edit || "Edit" }}
                  </button>
                  <button
                    v-if="entry.account"
                    type="button"
                    class="entry-more-item"
                    role="menuitem"
                    v-on:click="onMoreCopyAccount(entry)"
                  >
                    {{ i18n.copy_account || "Copy account" }}
                  </button>
                  <button
                    type="button"
                    class="entry-more-item entry-more-subtoggle"
                    role="menuitem"
                    :aria-expanded="moveMenuExpanded"
                    v-on:click="moveMenuExpanded = !moveMenuExpanded"
                  >
                    <span>{{ i18n.move_to_group || "Move to group" }}</span>
                    <span
                      class="subtoggle-caret"
                      :class="{ expanded: moveMenuExpanded }"
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 24 24" width="11" height="11">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </span>
                  </button>
                  <div
                    class="entry-group-collapse"
                    :class="{ expanded: moveMenuExpanded }"
                  >
                    <div class="entry-group-collapse-inner">
                      <div class="entry-group-picker">
                        <button
                          type="button"
                          class="entry-more-item is-nested"
                          :class="{ selected: !entry.group }"
                          v-on:click="onAssignGroup(entry, '')"
                        >
                          <span>{{ i18n.no_group || "No group" }}</span>
                          <span v-if="!entry.group" class="check-mark">✓</span>
                        </button>
                        <button
                          v-for="g in availableGroups"
                          :key="g"
                          type="button"
                          class="entry-more-item is-nested"
                          :class="{ selected: entry.group === g }"
                          v-on:click="onAssignGroup(entry, g)"
                        >
                          <span class="group-option-label">{{ g }}</span>
                          <span v-if="entry.group === g" class="check-mark"
                            >✓</span
                          >
                        </button>
                        <form
                          class="entry-group-new"
                          v-on:submit.prevent="onAssignCustomGroup(entry)"
                        >
                          <input
                            type="text"
                            v-model="customGroupName"
                            :placeholder="i18n.group || 'Group'"
                            maxlength="40"
                            v-on:click.stop
                          />
                          <button type="submit" aria-label="Add">+</button>
                        </form>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="entry-more-item is-danger"
                    role="menuitem"
                    v-on:click="onMoreDelete(entry)"
                  >
                    {{ i18n.delete || "Delete" }}
                  </button>
                </div>
              </Transition>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="entry-right">
      <div
        class="sector"
        v-bind:class="{
          timeout: isExpiring,
        }"
        v-if="
          !style.isEditing &&
          timerStyle === 'ring' &&
          entry.type !== OTPType.hotp &&
          entry.type !== OTPType.hhex
        "
        v-show="sectorStart"
      >
        <svg viewBox="0 0 28 28">
          <circle class="ring-track" cx="14" cy="14" r="11" />
          <circle
            class="ring-progress"
            cx="14"
            cy="14"
            r="11"
            v-bind:style="{
              strokeDashoffset: ringDashOffset,
              transition: ringTransition,
            }"
          />
        </svg>
        <span class="ring-countdown" aria-hidden="true">{{ secondsLeft }}</span>
      </div>
      <div
        v-bind:class="{ counter: true, disabled: style.hotpDisabled }"
        aria-label="Next code"
        v-if="entry.type === OTPType.hotp || entry.type === OTPType.hhex"
        v-on:click.stop="nextCode(entry)"
      >
        <IconRedo />
      </div>
    </div>

    <span
      v-if="
        !style.isEditing &&
        timerStyle === 'bar' &&
        entry.type !== OTPType.hotp &&
        entry.type !== OTPType.hhex
      "
      v-show="sectorStart"
      class="entry-time-bar-track"
      aria-hidden="true"
    >
      <span
        class="entry-time-bar"
        :class="{ timeout: isExpiring }"
        :style="{
          transform: `scaleX(${timeBarScale})`,
          transition: barTransition,
        }"
      ></span>
    </span>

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
import {
  getCurrentTab,
  getMatchedEntriesHash,
  getSiteNameFromTab,
  injectContentScript,
  okToInjectContentScript,
} from "../../utils";
import { useAccountsStore } from "../../store/Accounts";
import { useStyleStore } from "../../store/Style";
import { useMenuStore } from "../../store/Menu";
import { useNotificationStore } from "../../store/Notification";
import { useQrStore } from "../../store/Qr";
import { useCurrentViewStore } from "../../store/CurrentView";
import { getCategoryIconPaths } from "../../config/icons";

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
      isHovered: false,
      isFocused: false,
      rippleSeq: 0,
      ripples: [] as Array<{ id: number; x: number; y: number; size: number }>,
      hoverTimer: null as ReturnType<typeof setTimeout> | null,
      copiedTimer: null as ReturnType<typeof setTimeout> | null,
      moreMenuOpen: false,
      moreMenuUp: false,
      moveMenuExpanded: false,
      customGroupName: "",
      ringSnapZero: false,
      ringIsInitialTick: true,
      ringInitialOffset: (initialFraction * 69.12).toFixed(2) as string | null,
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
    document.addEventListener("click", this.closeMoreMenu);
    document.addEventListener("keydown", this.onMoreKeydown);
    window.addEventListener(
      "authcycle:close-entry-menus",
      this.onOtherMenuOpen
    );
  },
  beforeUnmount() {
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
    document.removeEventListener("click", this.closeMoreMenu);
    document.removeEventListener("keydown", this.onMoreKeydown);
    window.removeEventListener(
      "authcycle:close-entry-menus",
      this.onOtherMenuOpen
    );
  },
  computed: {
    ...mapState(useAccountsStore, [
      "OTPType",
      "sectorStart",
      "sectorOffset",
      "second",
      "encryption",
      "availableGroups",
    ]),
    ...mapState(useStyleStore, ["style"]),
    ...mapState(useMenuStore, [
      "avatarStyle",
      "theme",
      "compactMode",
      "hideCodes",
      "timerStyle",
    ]),
    isExpiring(): boolean {
      const period = Math.max(1, this.entry.period || 30);
      const elapsed = ((this.second % period) + period) % period;
      return period - elapsed <= 5;
    },
    secondsLeft(): number {
      const period = Math.max(1, this.entry.period || 30);
      const elapsed = ((this.second % period) + period) % period;
      return period - elapsed;
    },
    timeBarScale(): string {
      if (this.ringSnapZero) {
        return "1";
      }
      const period = Math.max(1, this.entry.period || 30);
      const elapsed = ((this.second % period) + period) % period;
      return Math.max(0, Math.min(1, (period - elapsed - 1) / period)).toFixed(
        4
      );
    },
    barTransition(): string {
      if (this.ringSnapZero || this.ringInitialOffset !== null) {
        return "none";
      }
      if (this.ringIsInitialTick) {
        return `transform ${this.ringInitialDuration}s linear`;
      }
      return "transform 0.98s linear";
    },
    shouldMaskCode(): boolean {
      return (
        this.hideCodes &&
        !this.style.isEditing &&
        !this.justCopied &&
        !this.isHovered &&
        !this.isFocused &&
        !this.moreMenuOpen &&
        !this.noCopy(this.entry.code)
      );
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
      return (((elapsed + 1) / period) * 69.12).toFixed(2);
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
    categoryIconPaths(): string[] | null {
      return getCategoryIconPaths(this.entry.icon);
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
    onMouseEnter() {
      if (this.hoverTimer) {
        clearTimeout(this.hoverTimer);
      }
      this.hoverTimer = setTimeout(() => {
        this.isHovered = true;
        this.hoverTimer = null;
      }, 260);
    },
    onMouseLeave() {
      if (this.hoverTimer) {
        clearTimeout(this.hoverTimer);
        this.hoverTimer = null;
      }
      this.isHovered = false;
    },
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
    async saveEntryEdit(entry: OTPEntry) {
      await entry.update();
      await useAccountsStore().refreshExports();
    },
    spawnRipple(event?: MouseEvent) {
      if (
        !event ||
        (typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      ) {
        return;
      }
      const el = this.$el as HTMLElement | undefined;
      if (!el) {
        return;
      }
      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.4;
      const x = event.clientX - rect.left - size / 2;
      const y = event.clientY - rect.top - size / 2;
      const id = ++this.rippleSeq;
      this.ripples.push({ id, x, y, size });
      setTimeout(() => {
        this.ripples = this.ripples.filter((r) => r.id !== id);
      }, 720);
    },
    async removeEntry(entry: OTPEntry) {
      await useAccountsStore().queueDelete(entry);
    },
    toggleMoreMenu() {
      const opening = !this.moreMenuOpen;
      if (opening) {
        window.dispatchEvent(
          new CustomEvent("authcycle:close-entry-menus", {
            detail: this.entry.hash,
          })
        );
        const btn = this.$refs.moreBtn as HTMLElement | undefined;
        if (btn) {
          const rect = btn.getBoundingClientRect();
          const spaceBelow = window.innerHeight - rect.bottom - 56;
          this.moreMenuUp = spaceBelow < 180;
        } else {
          this.moreMenuUp = false;
        }
      } else {
        this.moveMenuExpanded = false;
        this.customGroupName = "";
      }
      this.moreMenuOpen = opening;
    },
    onOtherMenuOpen(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== this.entry.hash) {
        this.moreMenuOpen = false;
        this.moveMenuExpanded = false;
        this.customGroupName = "";
      }
    },
    closeMoreMenu() {
      this.moreMenuOpen = false;
      this.moveMenuExpanded = false;
      this.customGroupName = "";
    },
    onMoreKeydown(event: KeyboardEvent) {
      if (event.key === "Escape" && this.moreMenuOpen) {
        this.moreMenuOpen = false;
        this.moveMenuExpanded = false;
        this.customGroupName = "";
      }
    },
    async onAssignGroup(entry: OTPEntry, group: string) {
      this.closeMoreMenu();
      await useAccountsStore().setEntryGroup(entry, group);
    },
    async onAssignCustomGroup(entry: OTPEntry) {
      const name = this.customGroupName.trim();
      if (!name) {
        return;
      }
      await this.onAssignGroup(entry, name);
    },
    onMoreEdit(entry: OTPEntry, event: MouseEvent) {
      this.closeMoreMenu();
      useCurrentViewStore().setEditingEntryHash(entry.hash);
      useCurrentViewStore().changeView("AddAccountPage");
      useStyleStore().showInfo(false, event);
    },
    onMoreCopyAccount(entry: OTPEntry) {
      this.moreMenuOpen = false;
      if (!entry.account) {
        return;
      }
      const account = entry.account;
      const notificationStore = useNotificationStore();
      chrome.permissions.request(
        { permissions: ["clipboardWrite"] },
        async (granted) => {
          if (!granted) {
            return;
          }
          let copied = false;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
              await navigator.clipboard.writeText(account);
              copied = true;
            } catch {
              // Fallback to execCommand below
            }
          }
          if (!copied) {
            const codeClipboard = document.getElementById(
              "codeClipboard"
            ) as HTMLInputElement | null;
            if (codeClipboard) {
              const lastActiveElement = document.activeElement as HTMLElement | null;
              codeClipboard.value = account;
              codeClipboard.focus();
              codeClipboard.select();
              copied = document.execCommand("Copy");
              lastActiveElement?.focus();
            }
          }
          if (copied) {
            notificationStore.ephermalMessage(this.i18n.copied);
          }
        }
      );
    },
    async onMoreDelete(entry: OTPEntry) {
      this.moreMenuOpen = false;
      await useAccountsStore().queueDelete(entry);
    },
    async pin(entry: OTPEntry) {
      const accountsStore = useAccountsStore();
      accountsStore.pinEntry(entry);
      await EntryStorage.set(accountsStore.entries as OTPEntry[]);
      const shellEl = document.querySelector<HTMLElement>(".shell-content");
      if (shellEl) {
        shellEl.scrollTop = 0;
      }
      const codesEl = document.getElementById("codes");
      if (codesEl) {
        codesEl.scrollTop = 0;
      }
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
    async copyCode(entry: OTPEntry, event?: MouseEvent) {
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

      this.spawnRipple(event);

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

            let autofillSkipped = false;
            if (menuStore.useAutofill) {
              const tab = await getCurrentTab();
              if (tab && okToInjectContentScript(tab)) {
                const siteName = getSiteNameFromTab(tab);
                const matches = getMatchedEntriesHash(siteName, [entry]);
                if (matches && matches.includes(entry.hash)) {
                  await injectContentScript(tab.id);
                  chrome.tabs.sendMessage(tab.id, {
                    action: "pastecode",
                    code: entry.code,
                  });
                } else {
                  autofillSkipped = true;
                }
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
              const lastActiveElement = document.activeElement as HTMLElement | null;
              codeClipboard.value = entry.code;
              codeClipboard.focus();
              codeClipboard.select();
              document.execCommand("Copy");
              lastActiveElement?.focus();
            }

            this.justCopied = true;
            if (this.copiedTimer) {
              clearTimeout(this.copiedTimer);
            }
            this.copiedTimer = setTimeout(() => {
              this.justCopied = false;
            }, 1200);

            notificationStore.ephermalMessage(
              autofillSkipped
                ? this.i18n.copied_no_autofill_match ||
                    "Copied (site didn't match for autofill)"
                : this.i18n.copied
            );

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
</script>
