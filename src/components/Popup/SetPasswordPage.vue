<template>
  <div class="security-card">
    <a-callout type="warning">{{ i18n.security_warning }}</a-callout>
    <a-text-input
      :label="i18n.current_phrase"
      type="password"
      v-model="currentPhrase"
      v-show="!!defaultEncryption"
    />
    <a-text-input
      :label="i18n.phrase"
      type="password"
      v-model="phrase"
      :class="{ badInput: Boolean(passwordPolicyError) }"
    />
    <span class="warning" v-show="Boolean(passwordPolicyError)">{{
      passwordPolicyError
    }}</span>
    <a-text-input
      :label="i18n.confirm_phrase"
      type="password"
      v-model="confirm"
      :class="{ badInput: Boolean(confirmMismatchError) }"
      @enter="changePassphrase()"
    />
    <span class="warning" v-show="Boolean(confirmMismatchError)">{{
      confirmMismatchError
    }}</span>
    <div class="security-actions" v-show="!enforcePassword">
      <button
        type="button"
        id="security-save"
        class="button button-primary"
        :disabled="!canSavePassphrase"
        @click="changePassphrase()"
      >
        {{ i18n.ok }}
      </button>
      <button
        v-if="!!defaultEncryption"
        type="button"
        id="security-remove"
        class="button button-danger-outline security-hold-btn"
        :class="{ 'is-holding': isHolding }"
        :disabled="!canRemovePassphrase"
        :aria-busy="isHolding"
        @pointerdown="startRemoveHold"
        @pointerup="cancelRemoveHold"
        @pointerleave="cancelRemoveHold"
        @pointercancel="cancelRemoveHold"
        @keydown.space.prevent="startRemoveHold"
        @keydown.enter.prevent="startRemoveHold"
        @keyup.space="cancelRemoveHold"
        @keyup.enter="cancelRemoveHold"
        @blur="cancelRemoveHold"
      >
        <span
          class="security-hold-fill"
          :style="{ transform: `scaleX(${holdProgress})` }"
          aria-hidden="true"
        ></span>
        <span class="security-hold-label">{{
          isHolding ? i18n.hold_to_remove || "Hold to remove…" : i18n.remove
        }}</span>
      </button>
    </div>
    <button
      type="button"
      class="button button-small button-primary"
      v-show="enforcePassword"
      :disabled="!canSavePassphrase"
      @click="changePassphrase()"
    >
      {{ i18n.ok }}
    </button>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { verifyPasswordUsingKeyID } from "../../models/password";
import { useMenuStore } from "../../store/Menu";
import { useAccountsStore } from "../../store/Accounts";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";

const HOLD_DURATION_MS = 3000;

export default defineComponent({
  data: function () {
    return {
      phrase: "",
      currentPhrase: "",
      confirm: "",
      isHolding: false,
      holdProgress: 0,
      holdStartTime: 0,
      holdRafId: 0,
    };
  },
  beforeUnmount() {
    this.cancelRemoveHold();
  },
  computed: {
    canSavePassphrase(): boolean {
      if (this.defaultEncryption && !this.currentPhrase) {
        return false;
      }
      if (!this.phrase || !this.confirm) {
        return false;
      }
      return !this.passwordPolicyError && !this.confirmMismatchError;
    },
    canRemovePassphrase(): boolean {
      return Boolean(this.defaultEncryption && this.currentPhrase);
    },
    enforcePassword: function () {
      return useMenuStore().enforcePassword;
    },
    passwordPolicy: function () {
      const policy = useMenuStore().passwordPolicy;
      if (!policy) {
        return null;
      }

      try {
        return new RegExp(policy);
      } catch {
        console.warn(
          "Invalid password policy. The password policy is not a valid regular expression.",
          policy
        );
        return null;
      }
    },
    passwordPolicyHint: function () {
      return useMenuStore().passwordPolicyHint;
    },
    defaultEncryption: function (): string | undefined {
      return useAccountsStore().defaultEncryption;
    },
    passwordPolicyError(): string {
      if (!this.phrase || !this.passwordPolicy) {
        return "";
      }
      if (!this.passwordPolicy.test(this.phrase)) {
        return (
          this.passwordPolicyHint || this.i18n.password_policy_default_hint
        );
      }
      return "";
    },
    confirmMismatchError(): string {
      if (!this.confirm) {
        return "";
      }
      if (this.phrase !== this.confirm) {
        return this.i18n.phrase_not_match;
      }
      return "";
    },
  },
  methods: {
    startRemoveHold() {
      if (!this.canRemovePassphrase || this.isHolding) {
        return;
      }
      this.isHolding = true;
      this.holdProgress = 0;
      this.holdStartTime = performance.now();
      const tick = (now: number) => {
        if (!this.isHolding) {
          return;
        }
        const elapsed = now - this.holdStartTime;
        this.holdProgress = Math.min(1, elapsed / HOLD_DURATION_MS);
        if (this.holdProgress >= 1) {
          this.isHolding = false;
          this.holdRafId = 0;
          this.holdProgress = 0;
          this.removePassphrase();
          return;
        }
        this.holdRafId = requestAnimationFrame(tick);
      };
      this.holdRafId = requestAnimationFrame(tick);
    },
    cancelRemoveHold() {
      if (this.holdRafId) {
        cancelAnimationFrame(this.holdRafId);
        this.holdRafId = 0;
      }
      this.isHolding = false;
      this.holdProgress = 0;
    },
    async removePassphrase() {
      if (!this.canRemovePassphrase) {
        return;
      }
      const currentViewStore = useCurrentViewStore();
      const notificationStore = useNotificationStore();
      currentViewStore.changeView("LoadingPage");

      if (this.defaultEncryption) {
        const isCorrectPassword = await verifyPasswordUsingKeyID(
          this.defaultEncryption,
          this.currentPhrase
        );
        if (!isCorrectPassword) {
          notificationStore.ephermalMessage(this.i18n.phrase_wrong);
          currentViewStore.changeView("SetPasswordPage");
          return;
        }
      }

      await useAccountsStore().changePassphrase("");
      this.currentPhrase = "";
      this.phrase = "";
      this.confirm = "";
      notificationStore.ephermalMessage(this.i18n.updateSuccess);
      useStyleStore().hideInfo();
      return;
    },
    async changePassphrase() {
      const currentViewStore = useCurrentViewStore();
      const notificationStore = useNotificationStore();

      if (this.phrase === "") {
        return;
      }

      if (this.passwordPolicy && !this.passwordPolicy.test(this.phrase)) {
        const hint =
          this.passwordPolicyHint || this.i18n.password_policy_default_hint;
        notificationStore.ephermalMessage(hint);
        return;
      }

      if (this.phrase !== this.confirm) {
        notificationStore.ephermalMessage(this.i18n.phrase_not_match);
        return;
      }

      currentViewStore.changeView("LoadingPage");

      if (this.defaultEncryption) {
        const isCorrectPassword = await verifyPasswordUsingKeyID(
          this.defaultEncryption,
          this.currentPhrase
        );
        if (!isCorrectPassword) {
          notificationStore.ephermalMessage(this.i18n.phrase_wrong);
          currentViewStore.changeView("SetPasswordPage");
          return;
        }
        if (this.phrase === this.currentPhrase) {
          notificationStore.ephermalMessage(
            this.i18n.phrase_same_as_current ||
              "New password must be different from your current password."
          );
          currentViewStore.changeView("SetPasswordPage");
          return;
        }
      }

      await useAccountsStore().changePassphrase(this.phrase);
      this.currentPhrase = "";
      this.phrase = "";
      this.confirm = "";
      notificationStore.ephermalMessage(this.i18n.updateSuccess);
      useStyleStore().hideInfo();
      return;
    },
  },
});
</script>
