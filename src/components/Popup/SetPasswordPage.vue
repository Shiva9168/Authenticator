<template>
  <div>
    <div class="text warning">{{ i18n.security_warning }}</div>
    <a-text-input
      :label="i18n.current_phrase"
      type="password"
      v-model="currentPhrase"
      v-show="!!defaultEncryption"
    />
    <a-text-input :label="i18n.phrase" type="password" v-model="phrase" />
    <a-text-input
      :label="i18n.confirm_phrase"
      type="password"
      v-model="confirm"
      @enter="changePassphrase()"
    />
    <div v-show="!enforcePassword">
      <a-button id="security-save" @click="changePassphrase()">
        {{ i18n.ok }}
      </a-button>
      <a-button id="security-remove" @click="removePassphrase()">
        {{ i18n.remove }}
      </a-button>
    </div>
    <a-button type="small" v-show="enforcePassword" @click="changePassphrase()">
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
          notificationStore.alert(this.i18n.phrase_not_match);
          currentViewStore.changeView("SetPasswordPage");
          return;
        }
      }

      await useAccountsStore().changePassphrase("");
      notificationStore.alert(this.i18n.updateSuccess);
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
        notificationStore.alert(hint);
        return;
      }

      if (this.phrase !== this.confirm) {
        notificationStore.alert(this.i18n.phrase_not_match);
        return;
      }

      currentViewStore.changeView("LoadingPage");

      if (this.defaultEncryption) {
        const isCorrectPassword = await verifyPasswordUsingKeyID(
          this.defaultEncryption,
          this.currentPhrase
        );
        if (!isCorrectPassword) {
          notificationStore.alert(this.i18n.phrase_wrong);
          currentViewStore.changeView("SetPasswordPage");
          return;
        }
      }

      await useAccountsStore().changePassphrase(this.phrase);
      notificationStore.alert(this.i18n.updateSuccess);
      useStyleStore().hideInfo();
      return;
    },
  },
});
</script>
