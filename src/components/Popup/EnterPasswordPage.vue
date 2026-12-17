<template>
  <div v-on:keydown.stop>
    <div class="text">{{ i18n.passphrase_info }}</div>
    <a-text-input
      type="password"
      v-model="password"
      @enter="applyPassphrase()"
      :class="{ badInput: wrongPassword }"
      :autofocus="true"
    />
    <label class="warning" v-show="wrongPassword">{{
      i18n.phrase_not_match
    }}</label>
    <a-button type="small" @click="applyPassphrase()">{{ i18n.ok }}</a-button>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { useAccountsStore } from "../../store/Accounts";

export default defineComponent({
  data: function () {
    return {
      password: "",
    };
  },
  computed: {
    wrongPassword() {
      return useAccountsStore().wrongPassword;
    },
  },
  methods: {
    async applyPassphrase() {
      await useAccountsStore().applyPassphrase(this.password);
      const firstEntry = document.querySelector(
        ".entry[tabindex='0']"
      ) as HTMLElement;
      firstEntry?.focus();
    },
  },
});
</script>
