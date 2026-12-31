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
      <a-button
        id="security-save"
        class="button-primary"
        @click="changePassphrase()"
      >
        {{ i18n.ok }}
      </a-button>
      <a-button
        id="security-remove"
        class="button-danger-outline"
        @click="removePassphrase()"
      >
        {{ i18n.remove }}
      </a-button>
    </div>
    <a-button
      type="small"
      class="button-primary"
      v-show="enforcePassword"
      @click="changePassphrase()"
    >
      {{ i18n.ok }}
    </a-button>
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

export default defineComponent({
  data: function () {
    return {
      phrase: "",
      currentPhrase: "",
      confirm: "",
    };
  },
  computed: {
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
    async removePassphrase() {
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
