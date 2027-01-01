<template>
  <div>
    <label>{{ label }}</label>
    <div :class="type === 'password' ? 'input-password-wrap' : undefined">
      <input
        :type="type === 'password' && showPassword ? 'text' : type || 'text'"
        class="input"
        :value="modelValue !== undefined ? modelValue : value"
        :maxlength="maxlength"
        @input="onInput"
        @keyup.enter="$emit('enter')"
        ref="textInput"
      />
      <button
        v-if="type === 'password'"
        type="button"
        class="password-toggle-btn"
        :aria-label="showPassword ? 'Hide password' : 'Show password'"
        @click="showPassword = !showPassword"
      >
        <svg v-if="showPassword" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M3 3l18 18M10.58 10.58a2 2 0 0 0 2.83 2.83M9.88 5.09A10.94 10.94 0 0 1 12 4.91c5 0 9.27 3.11 11 7.5a11.83 11.83 0 0 1-3.17 4.49M6.61 6.61A11.84 11.84 0 0 0 1 12.41c1.73 4.39 6 7.5 11 7.5a10.9 10.9 0 0 0 4.91-1.15"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M1 12s4-7.5 11-7.5S23 12 23 12s-4 7.5-11 7.5S1 12 1 12z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle
            cx="12"
            cy="12"
            r="3"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
          />
        </svg>
      </button>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  props: ["label", "value", "modelValue", "type", "autofocus", "maxlength"],
  emits: ["update:modelValue", "input", "enter"],
  data() {
    return {
      showPassword: false,
    };
  },
  methods: {
    onInput(event: Event) {
      const target = event.target as HTMLInputElement;
      this.$emit("update:modelValue", target.value);
      this.$emit("input", target.value);
    },
  },
  mounted() {
    if (!this.autofocus) {
      return;
    }
    const textInput = this.$refs.textInput;
    if (textInput instanceof HTMLInputElement) {
      textInput.focus();
    }
  },
});
</script>
