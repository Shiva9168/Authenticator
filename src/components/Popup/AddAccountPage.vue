<template>
  <div>
    <a-text-input
      :label="i18n.issuer"
      v-model="newAccount.issuer"
    ></a-text-input>
    <template v-if="editingEntry">
      <a-text-input
        :label="i18n.accountName"
        v-model="newAccount.account"
      ></a-text-input>
      <label>{{ i18n.group || "Group" }}</label>
      <input
        type="text"
        class="input"
        list="authcycle-existing-groups"
        v-model="newAccount.group"
        maxlength="40"
      />
      <datalist id="authcycle-existing-groups">
        <option v-for="g in availableGroups" :key="g" :value="g"></option>
      </datalist>
      <a-text-input
        :label="i18n.note || 'Note'"
        v-model="newAccount.note"
        :maxlength="120"
      ></a-text-input>
      <label>{{ i18n.icon || "Icon" }}</label>
      <div class="icon-picker-grid">
        <button
          v-for="icon in categoryIcons"
          :key="icon.key"
          type="button"
          class="icon-picker-btn"
          :class="{ selected: newAccount.icon === icon.key }"
          :title="icon.label"
          :aria-label="icon.label"
          :aria-pressed="newAccount.icon === icon.key"
          @click="toggleIcon(icon.key)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-for="(d, i) in icon.paths" :key="i" :d="d" />
          </svg>
        </button>
      </div>
    </template>
    <template v-else>
      <a-text-input
        :label="i18n.secret"
        v-model="newAccount.secret"
        :class="{
          badInput: Boolean(secretError),
          'anim-headshake': secretShakeActive,
        }"
        @input="secretTouched = true"
      ></a-text-input>
      <span class="warning" v-show="Boolean(secretError)">{{
        secretError
      }}</span>
      <details>
        <summary>{{ i18n.advanced }}</summary>
        <a-text-input
          :label="i18n.accountName"
          v-model="newAccount.account"
        ></a-text-input>
        <label>{{ i18n.group || "Group" }}</label>
        <input
          type="text"
          class="input"
          list="authcycle-existing-groups"
          v-model="newAccount.group"
          maxlength="40"
        />
        <datalist id="authcycle-existing-groups">
          <option v-for="g in availableGroups" :key="g" :value="g"></option>
        </datalist>
        <a-text-input
          :label="i18n.note || 'Note'"
          v-model="newAccount.note"
          :maxlength="120"
        ></a-text-input>
        <label>{{ i18n.icon || "Icon" }}</label>
        <div class="icon-picker-grid">
          <button
            v-for="icon in categoryIcons"
            :key="icon.key"
            type="button"
            class="icon-picker-btn"
            :class="{ selected: newAccount.icon === icon.key }"
            :title="icon.label"
            :aria-label="icon.label"
            :aria-pressed="newAccount.icon === icon.key"
            @click="toggleIcon(icon.key)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path v-for="(d, i) in icon.paths" :key="i" :d="d" />
            </svg>
          </button>
        </div>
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
          <option :value="OTPAlgorithm.GOST3411_2012_256">
            GOST 34.11 256
          </option>
          <option :value="OTPAlgorithm.GOST3411_2012_512">
            GOST 34.11 512
          </option>
        </a-select-input>
        <a-select-input :label="i18n.type" v-model.number="newAccount.type">
          <option :value="OTPType.totp">{{ i18n.based_on_time }}</option>
          <option :value="OTPType.hotp">{{ i18n.based_on_counter }}</option>
          <option :value="OTPType.battle">Battle.net</option>
          <option :value="OTPType.steam">Steam</option>
        </a-select-input>
      </details>
    </template>
    <div
      v-if="duplicateWarning"
      class="bw-callout callout-warning duplicate-account-warning"
      role="status"
    >
      {{ duplicateWarning }}
    </div>
    <a-button
      type="small"
      @click="editingEntry ? saveEdit() : addNewAccount()"
      >{{ i18n.ok }}</a-button
    >
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import { OTPType, OTPEntry, OTPAlgorithm } from "../../models/otp";
import { useAccountsStore } from "../../store/Accounts";
import { useNotificationStore } from "../../store/Notification";
import { useStyleStore } from "../../store/Style";
import { useCurrentViewStore } from "../../store/CurrentView";
import { getNextDefaultIssuer } from "../../utils";
import { CATEGORY_ICONS } from "../../config/icons";

export default defineComponent({
  data: function (): {
    secretTouched: boolean;
    secretShakeActive: boolean;
    categoryIcons: typeof CATEGORY_ICONS;
    newAccount: {
      issuer: string;
      account: string;
      group: string;
      note: string;
      icon: string;
      secret: string;
      type: OTPType;
      period: number | undefined;
      digits: number;
      algorithm: OTPAlgorithm;
    };
  } {
    return {
      secretTouched: false,
      secretShakeActive: false,
      categoryIcons: CATEGORY_ICONS,
      newAccount: {
        issuer: "",
        account: "",
        group: "",
        note: "",
        icon: "",
        secret: "",
        type: OTPType.totp,
        period: undefined,
        digits: 6,
        algorithm: OTPAlgorithm.SHA1,
      },
    };
  },
  computed: {
    ...mapState(useAccountsStore, [
      "OTPType",
      "OTPAlgorithm",
      "availableGroups",
    ]),
    editingEntry(): OTPEntry | null {
      const hash = useCurrentViewStore().editingEntryHash;
      if (!hash) {
        return null;
      }
      return (
        (useAccountsStore().entries.find((e) => e.hash === hash) as OTPEntry) ||
        null
      );
    },
    duplicateWarning(): string {
      if (this.editingEntry) {
        return "";
      }
      const entries = useAccountsStore().entries;
      const cleanSecret = this.newAccount.secret
        .replace(/\s+/g, "")
        .toUpperCase();
      const cleanIssuer = this.newAccount.issuer.trim().toLowerCase();
      const cleanAccount = this.newAccount.account.trim().toLowerCase();

      if (
        cleanSecret.length >= 16 &&
        entries.some(
          (e) =>
            (e.secret || "").replace(/\s+/g, "").toUpperCase() === cleanSecret
        )
      ) {
        return (
          this.i18n.duplicate_secret_warning ||
          "An account with this secret already exists in your vault."
        );
      }

      if (
        cleanIssuer &&
        cleanAccount &&
        entries.some(
          (e) =>
            (e.issuer || "").split("::")[0].trim().toLowerCase() ===
              cleanIssuer &&
            (e.account || "").trim().toLowerCase() === cleanAccount
        )
      ) {
        return (
          this.i18n.duplicate_account_warning ||
          "An account with this issuer and account name already exists."
        );
      }
      return "";
    },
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
  watch: {
    editingEntry: {
      immediate: true,
      handler(entry: OTPEntry | null) {
        if (entry) {
          this.newAccount.issuer = entry.issuer || "";
          this.newAccount.account = entry.account || "";
          this.newAccount.group = entry.group || "";
          this.newAccount.note = entry.note || "";
          this.newAccount.icon = entry.icon || "";
        } else {
          this.newAccount.issuer = "";
          this.newAccount.account = "";
          this.newAccount.group = "";
          this.newAccount.note = "";
          this.newAccount.icon = "";
          this.newAccount.secret = "";
          this.secretTouched = false;
        }
      },
    },
  },
  methods: {
    toggleIcon(key: string) {
      this.newAccount.icon = this.newAccount.icon === key ? "" : key;
    },
    async saveEdit() {
      const entry = this.editingEntry;
      if (!entry) {
        return;
      }
      const accountsStore = useAccountsStore();
      const target = accountsStore.entries.find((e) => e.hash === entry.hash);
      if (!target) {
        return;
      }
      target.issuer =
        this.newAccount.issuer.trim() ||
        getNextDefaultIssuer(
          accountsStore.entries.filter((e) => e.hash !== entry.hash)
        );
      target.account = this.newAccount.account;
      target.group = this.newAccount.group.trim() || undefined;
      target.note = this.newAccount.note.trim().slice(0, 120) || undefined;
      target.icon = this.newAccount.icon || undefined;
      if (
        accountsStore.groupFilter &&
        accountsStore.groupFilter !== "__ungrouped__" &&
        !accountsStore.availableGroups.includes(accountsStore.groupFilter)
      ) {
        accountsStore.groupFilter = "";
      }
      await target.update();
      await accountsStore.refreshExports();
      useCurrentViewStore().setEditingEntryHash("");
      useStyleStore().hideInfo();
    },
    triggerSecretShake() {
      this.secretShakeActive = false;
      requestAnimationFrame(() => {
        this.secretShakeActive = true;
        setTimeout(() => {
          this.secretShakeActive = false;
        }, 420);
      });
    },
    async addNewAccount() {
      const accountsStore = useAccountsStore();
      const notificationStore = useNotificationStore();
      const styleStore = useStyleStore();

      this.secretTouched = true;
      this.newAccount.secret = this.newAccount.secret.replace(/\s+/g, "");

      if (this.newAccount.secret.length < 16) {
        this.triggerSecretShake();
        notificationStore.ephermalMessage(this.i18n.errorsecret);
        return;
      }

      if (
        !/^[a-z2-7]+=*$/i.test(this.newAccount.secret) &&
        !/^[0-9a-f]+$/i.test(this.newAccount.secret)
      ) {
        this.triggerSecretShake();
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
          group: this.newAccount.group.trim() || undefined,
          note: this.newAccount.note.trim().slice(0, 120) || undefined,
          icon: this.newAccount.icon || undefined,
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
