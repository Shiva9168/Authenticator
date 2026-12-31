<template>
  <div class="lock-screen" v-on:keydown.stop>
    <div class="lock-card">
      <div class="lock-badge" aria-hidden="true">
        <IconLock />
      </div>
      <h2 class="lock-title">{{ i18n.extShortName }}</h2>
      <p class="lock-subtitle">{{ i18n.passphrase_info }}</p>
      <a-text-input
        type="password"
        v-model="password"
        @enter="applyPassphrase()"
        :class="{ badInput: wrongPassword, 'anim-headshake': shakeActive }"
        :autofocus="true"
      />
      <label class="warning bw-callout callout-danger" v-show="wrongPassword">{{
        i18n.phrase_not_match
      }}</label>
      <a-button class="button-primary" @click="applyPassphrase()">{{
        i18n.ok
      }}</a-button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { useAccountsStore } from "../../store/Accounts";
import IconLock from "../../../svg/lock.svg";

export default defineComponent({
  components: {
    IconLock,
  },
  data: function () {
    return {
      password: "",
      shakeActive: false,
      shakeTimer: null as ReturnType<typeof setTimeout> | null,
    };
  },
  computed: {
    wrongPassword() {
      return useAccountsStore().wrongPassword;
    },
  },
  beforeUnmount() {
    if (this.shakeTimer) {
      clearTimeout(this.shakeTimer);
    }
  },
  methods: {
    triggerShake() {
      this.shakeActive = false;
      requestAnimationFrame(() => {
        this.shakeActive = true;
        if (this.shakeTimer) {
          clearTimeout(this.shakeTimer);
        }
        this.shakeTimer = setTimeout(() => {
          this.shakeActive = false;
        }, 420);
      });
    },
    async applyPassphrase() {
      await useAccountsStore().applyPassphrase(this.password);
      this.password = "";
      if (useAccountsStore().wrongPassword) {
        this.triggerShake();
      }
      const firstEntry = document.querySelector(
        ".entry[tabindex='0']"
      ) as HTMLElement;
      firstEntry?.focus();
    },
  },
});
</script>
