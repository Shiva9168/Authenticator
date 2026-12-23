<template>
  <a-callout :type="calloutType" :title="insight.levelText" class="insight">
    <p>{{ insight.description }}</p>
    <div class="link">
      <a v-if="insight.link" href="#" v-on:click="openLink(insight.link)">{{
        i18n.learn_more
      }}</a>
      <a href="#" v-on:click="dismiss(insight)">{{ i18n.dismiss }}</a>
    </div>
  </a-callout>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { AdvisorInsight } from "../../models/advisor";
import { useAdvisorStore } from "../../store/Advisor";

export default defineComponent({
  props: {
    insight: {
      type: AdvisorInsight,
      required: true,
    },
  },
  computed: {
    calloutType(): "info" | "warning" | "danger" {
      if (this.insight.level === "danger") {
        return "danger";
      }
      if (this.insight.level === "warning") {
        return "warning";
      }
      return "info";
    },
  },
  methods: {
    dismiss(insight: AdvisorInsight) {
      useAdvisorStore().dismissInsight(insight.id);
    },
    openLink(url: string) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    },
  },
});
</script>
