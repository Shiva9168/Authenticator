<template>
  <div class="bw-callout" :class="`callout-${type}`" role="note">
    <div v-if="title" class="callout-title">{{ title }}</div>
    <slot></slot>
  </div>
</template>
<script lang="ts">
import { defineComponent, PropType } from "vue";

export default defineComponent({
  name: "Callout",
  props: {
    type: {
      type: String as PropType<"info" | "success" | "warning" | "danger">,
      default: "info",
    },
    title: {
      type: String,
      default: "",
    },
  },
});
</script>
