<template>
  <div class="control-group">
    <label class="combo-label" :for="inputId">{{ label }}</label>
    <input
      :id="inputId"
      class="checkbox"
      type="checkbox"
      :disabled="disabled"
      :checked="modelValue !== undefined ? modelValue : checked"
      @change="onChange"
    />
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";

let nextToggleId = 0;

export default defineComponent({
  props: {
    label: String,
    checked: Boolean,
    disabled: Boolean,
    modelValue: {
      type: Boolean,
      default: undefined,
    },
  },
  emits: ["update:modelValue", "change"],
  data() {
    nextToggleId += 1;
    return {
      inputId: `toggle-input-${nextToggleId}`,
    };
  },
  methods: {
    onChange(event: Event) {
      const target = event.target as HTMLInputElement;
      this.$emit("update:modelValue", target.checked);
      this.$emit("change", target.checked);
    },
  },
});
</script>
