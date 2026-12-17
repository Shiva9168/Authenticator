<template>
  <div class="control-group">
    <label class="combo-label">{{ label }}</label>
    <input
      class="checkbox"
      type="checkbox"
      :checked="modelValue !== undefined ? modelValue : checked"
      @change="onChange"
    />
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  props: {
    label: String,
    checked: Boolean,
    modelValue: {
      type: Boolean,
      default: undefined,
    },
  },
  emits: ["update:modelValue", "change"],
  methods: {
    onChange(event: Event) {
      const target = event.target as HTMLInputElement;
      this.$emit("update:modelValue", target.checked);
      this.$emit("change", target.checked);
    },
  },
});
</script>
