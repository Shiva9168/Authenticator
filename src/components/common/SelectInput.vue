<template>
  <div class="control-group">
    <label class="combo-label" style="margin: 20px 10px">{{ label }}</label>
    <select
      style="margin: 20px 10px"
      :value="modelValue !== undefined ? modelValue : value"
      :disabled="disabled"
      @change="onChange"
    >
      <slot></slot>
    </select>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  props: ["label", "value", "modelValue", "disabled"],
  emits: ["update:modelValue", "input", "change"],
  methods: {
    onChange(event: Event) {
      const target = event.target as HTMLSelectElement;
      this.$emit("update:modelValue", target.value);
      this.$emit("input", target.value);
      this.$emit("change");
    },
  },
});
</script>
