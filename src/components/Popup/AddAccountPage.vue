<template>
  <div>
    <a-text-input
      :label="i18n.issuer"
      v-model="newAccount.issuer"
    ></a-text-input>
    <a-text-input
      :label="i18n.secret"
      v-model="newAccount.secret"
      :class="{ badInput: Boolean(secretError) }"
      @input="secretTouched = true"
    ></a-text-input>
    <span class="warning" v-show="Boolean(secretError)">{{ secretError }}</span>
    <details>
      <summary>{{ i18n.advanced }}</summary>
      <a-text-input
        :label="i18n.accountName"
        v-model="newAccount.account"
      ></a-text-input>
      <label>{{ i18n.period }}</label>
      <input
        type="number"
        min="1"
        class="input"
        v-model.number="newAccount.period"
        :disabled="newAccount.type === OTPType.hotp"
      />
      <a-select-input :label="i18n.digits" v-model.number="newAccount.digits">
        <option value="6">6</option>
        <option value="8">8</option>
      </a-select-input>
      <a-select-input
        :label="i18n.algorithm"
        v-model.number="newAccount.algorithm"
      >
        <option :value="OTPAlgorithm.SHA1">SHA-1</option>
        <option :value="OTPAlgorithm.SHA256">SHA-256</option>
        <option :value="OTPAlgorithm.SHA512">SHA-512</option>
        <option :value="OTPAlgorithm.GOST3411_2012_256">GOST 34.11 256</option>
        <option :value="OTPAlgorithm.GOST3411_2012_512">GOST 34.11 512</option>
      </a-select-input>
      <a-select-input :label="i18n.type" v-model.number="newAccount.type">
        <option :value="OTPType.totp">{{ i18n.based_on_time }}</option>
        <option :value="OTPType.hotp">{{ i18n.based_on_counter }}</option>
        <option :value="OTPType.battle">Battle.net</option>
        <option :value="OTPType.steam">Steam</option>
      </a-select-input>
    </details>
    <a-button type="small" @click="addNewAccount()">{{ i18n.ok }}</a-button>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import { OTPType, OTPEntry, OTPAlgorithm } from "../../models/otp";
import { useAccountsStore } from "../../store/Accounts";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";
import { getNextDefaultIssuer } from "../../utils";

export default defineComponent({
  data: function (): {
    secretTouched: boolean;
    newAccount: {
      issuer: string;
      account: string;
      secret: string;
      type: OTPType;
      period: number | undefined;
      digits: number;
      algorithm: OTPAlgorithm;
    };
  } {
    return {
      secretTouched: false,
      newAccount: {
        issuer: "",
        account: "",
        secret: "",
        type: OTPType.totp,
        period: undefined,
        digits: 6,
        algorithm: OTPAlgorithm.SHA1,
      },
    };
  },
  computed: {
    ...mapState(useAccountsStore, ["OTPType", "OTPAlgorithm"]),
    secretError(): string {
      if (!this.secretTouched) {
        return "";
      }
      const clean = this.newAccount.secret.replace(/\s+/g, "");
      if (!clean || clean.length < 16) {
        return this.i18n.errorsecret;
      }
      if (!/^[a-z2-7]+=*$/i.test(clean) && !/^[0-9a-f]+$/i.test(clean)) {
        return this.i18n.errorsecret;
      }
      return "";
    },
  },
  methods: {
    async addNewAccount() {
      const accountsStore = useAccountsStore();
      const notificationStore = useNotificationStore();
      const styleStore = useStyleStore();

      this.secretTouched = true;
      this.newAccount.secret = this.newAccount.secret.replace(/\s+/g, "");

      if (this.newAccount.secret.length < 16) {
        notificationStore.ephermalMessage(this.i18n.errorsecret);
        return;
      }

      if (
        !/^[a-z2-7]+=*$/i.test(this.newAccount.secret) &&
        !/^[0-9a-f]+$/i.test(this.newAccount.secret)
      ) {
        notificationStore.ephermalMessage(this.i18n.errorsecret);
        return;
      }
      let type: OTPType;
      if (
        !/^[a-z2-7]+=*$/i.test(this.newAccount.secret) &&
        /^[0-9a-f]+$/i.test(this.newAccount.secret) &&
        this.newAccount.type === OTPType.totp
      ) {
        type = OTPType.hex;
      } else if (
        !/^[a-z2-7]+=*$/i.test(this.newAccount.secret) &&
        /^[0-9a-f]+$/i.test(this.newAccount.secret) &&
        this.newAccount.type === OTPType.hotp
      ) {
        type = OTPType.hhex;
      } else {
        type = this.newAccount.type;
      }

      if (type === OTPType.hhex || type === OTPType.hotp) {
        this.newAccount.period = undefined;
      } else if (
        typeof this.newAccount.period !== "number" ||
        this.newAccount.period < 1
      ) {
        this.newAccount.period = undefined;
      }

      const defaultEncryptionKey = accountsStore.defaultEncryption;
      const encryption = accountsStore.encryption.get(defaultEncryptionKey);

      const issuer =
        this.newAccount.issuer.trim() ||
        getNextDefaultIssuer(accountsStore.entries);

      const entry = new OTPEntry(
        {
          type,
          index: 0,
          issuer,
          account: this.newAccount.account,
          encrypted: false,
          secret: this.newAccount.secret,
          counter: 0,
          period: this.newAccount.period,
          digits: this.newAccount.digits,
          algorithm: this.newAccount.algorithm,
        },
        encryption
      );

      await entry.create();
      await accountsStore.addCode(entry);
      styleStore.hideInfo();
      if (styleStore.style.isEditing) {
        styleStore.toggleEdit();
      }

      const shell = document.querySelector<HTMLElement>(".shell-content");
      const codes = document.getElementById("codes");
      if (shell || codes) {
        // wait vue apply changes to dom
        setTimeout(() => {
          if (shell) {
            shell.scrollTop = 0;
          }
          if (codes) {
            codes.scrollTop = 0;
          }
        }, 0);
      }
      return;
    },
  },
});
</script>
