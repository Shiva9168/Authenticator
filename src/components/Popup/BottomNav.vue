<template>
  <nav
    class="bottom-nav"
    aria-label="Main navigation"
    :style="{ '--active-index': activeIndex }"
  >
    <div class="nav-glide-pill" aria-hidden="true"></div>
    <button
      type="button"
      class="nav-item"
      :class="{ active: activeTab === 'vault' }"
      @click="selectTab('vault')"
    >
      <span class="nav-icon"><IconKey /></span>
      <span class="nav-label">{{ i18n.vault }}</span>
    </button>
    <button
      type="button"
      class="nav-item"
      :class="{ active: activeTab === 'backup' }"
      @click="selectTab('backup')"
    >
      <span class="nav-icon"><IconExchange /></span>
      <span class="nav-label">{{ i18n.backup }}</span>
    </button>
    <button
      type="button"
      class="nav-item"
      :class="{ active: activeTab === 'settings' }"
      @click="selectTab('settings')"
    >
      <span class="nav-icon"><IconCog /></span>
      <span class="nav-label">{{ i18n.settings }}</span>
    </button>
  </nav>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import { NavTab, useCurrentViewStore } from "../../store/CurrentView";
import { useStyleStore } from "../../store/Style";

import IconKey from "../../../svg/key-solid.svg";
import IconExchange from "../../../svg/exchange.svg";
import IconCog from "../../../svg/cog.svg";

export default defineComponent({
  computed: {
    ...mapState(useCurrentViewStore, ["activeTab"]),
    activeIndex(): number {
      if (this.activeTab === "backup") {
        return 1;
      }
      if (this.activeTab === "settings") {
        return 2;
      }
      return 0;
    },
  },
  methods: {
    selectTab(tab: NavTab) {
      const styleStore = useStyleStore();
      if (styleStore.style.isEditing && tab !== "vault") {
        styleStore.toggleEdit();
      }
      useCurrentViewStore().setTab(tab);
    },
  },
  components: {
    IconKey,
    IconExchange,
    IconCog,
  },
});
</script>
