<template>
  <div class="loading-skeleton-page" role="status" :aria-label="i18n.loading">
    <div
      v-if="previousInfo === 'SetPasswordPage'"
      class="loading-skeleton-security"
      aria-hidden="true"
    >
      <div class="loading-skeleton-bar callout-bar"></div>
      <div class="loading-skeleton-row" v-for="n in 3" :key="n">
        <div class="loading-skeleton-bar label"></div>
        <div class="loading-skeleton-bar input-bar"></div>
      </div>
      <div class="loading-skeleton-bar button-bar"></div>
      <div class="loading-skeleton-bar button-bar"></div>
    </div>

    <div
      v-else-if="previousInfo === 'PreferencesPage'"
      class="loading-skeleton-prefs"
      aria-hidden="true"
    >
      <div class="loading-skeleton-pref-row" v-for="n in 6" :key="n">
        <div class="loading-skeleton-bar label"></div>
        <div class="loading-skeleton-bar pill-bar"></div>
      </div>
    </div>

    <div v-else class="loading-skeleton-card" aria-hidden="true">
      <div class="loading-skeleton-bar title"></div>
      <div class="loading-skeleton-row">
        <div class="loading-skeleton-bar label"></div>
        <div class="loading-skeleton-bar input-bar"></div>
      </div>
      <div class="loading-skeleton-row">
        <div class="loading-skeleton-bar label"></div>
        <div class="loading-skeleton-bar input-bar"></div>
      </div>
      <div class="loading-skeleton-bar button-bar"></div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import { useCurrentViewStore } from "../../store/CurrentView";

export default defineComponent({
  computed: {
    ...mapState(useCurrentViewStore, ["previousInfo"]),
  },
});
</script>
