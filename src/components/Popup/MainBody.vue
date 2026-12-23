<template>
  <div
    id="codes"
    v-bind:class="{ filter: shouldFilter && filter, search: true }"
  >
    <!-- Sticky Search & Filter -->
    <div class="sticky-subheader" :class="{ scrolled: isScrolled }">
      <div class="under-header" id="search">
        <input
          id="searchInput"
          v-model="searchText"
          v-bind:placeholder="i18n.search"
          v-bind:aria-label="i18n.search"
          type="text"
          tabindex="-1"
          v-on:keydown.escape="clearSearch()"
        />
        <button
          v-if="searchText !== ''"
          id="searchClear"
          type="button"
          v-bind:aria-label="i18n.clear_search"
          v-on:click="clearSearch()"
        >
          &times;
        </button>
        <div
          id="searchHint"
          v-if="searchText === ''"
          :title="i18n.search_shortcut_hint"
        >
          <div></div>
          <div id="searchHintBorder" aria-hidden="true">/</div>
          <div></div>
        </div>
      </div>
      <div class="under-header" id="filter" v-on:click="clearFilter()">
        {{ i18n.show_all_entries }}
      </div>
    </div>
    <!-- Dismissible Password Nudge -->
    <div
      v-if="initComplete && entries.length > 0 && showPasswordReminder"
      class="password-nudge bw-callout callout-warning"
    >
      <button
        type="button"
        class="password-nudge-action"
        v-on:click="openSecuritySettings($event)"
      >
        {{ i18n.advisor_insight_password_not_set }}
      </button>
      <button
        type="button"
        class="password-nudge-close"
        v-bind:aria-label="i18n.close"
        v-on:click="dismissPasswordReminder()"
      >
        &times;
      </button>
    </div>
    <!-- Entries / Skeleton Handoff -->
    <Transition name="fade-handoff" mode="out-in" @after-enter="initSortable">
      <div v-if="!initComplete" key="skeleton" class="skeleton-list">
        <div v-for="n in 4" :key="n" class="entry-skeleton">
          <div class="skeleton-avatar"></div>
          <div class="skeleton-lines">
            <div class="skeleton-line short"></div>
            <div class="skeleton-line long"></div>
          </div>
          <div class="skeleton-code"></div>
        </div>
      </div>
      <div
        v-else
        key="entries"
        ref="entriesContainer"
        data-elastic-target
        v-on:keydown.down="focusNextEntry()"
        v-on:keydown.right="focusNextEntry()"
        v-on:keydown.up="focusLastEntry()"
        v-on:keydown.left="focusLastEntry()"
      >
        <EntryComponent
          v-for="entry in entries"
          :key="entry.hash"
          v-bind:filtered="!entry.pinned && !isMatchedEntry(entry)"
          v-bind:notSearched="!isSearchedEntry(entry)"
          v-bind:entry="entry"
          v-bind:tabindex="getTabindex(entry)"
        />
        <div class="no-entry" v-if="entries.length === 0">
          <IconKey />
          <p>
            {{ i18n.no_entires }}
            <a href="#" v-on:click="openLink(quickstartUrl)">{{
              i18n.learn_more
            }}</a>
          </p>
        </div>
      </div>
    </Transition>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import Sortable from "sortablejs";
import { APP_LINKS } from "../../config/links";
import { OTPEntry } from "../../models/otp";
import { EntryStorage } from "../../models/storage";
import { useAccountsStore } from "../../store/Accounts";
import { useAdvisorStore } from "../../store/Advisor";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useStyleStore } from "../../store/Style";

import EntryComponent from "./EntryComponent.vue";

import IconKey from "../../../svg/key-solid.svg";

export default defineComponent({
  name: "MainBody",
  props: {
    isScrolled: {
      type: Boolean,
      default: false,
    },
  },
  data: function () {
    return {
      searchText: "",
      sortable: null as Sortable | null,
      quickstartUrl: APP_LINKS.quickstart,
    };
  },
  computed: {
    ...mapState(useAccountsStore, [
      "filter",
      "showSearch",
      "initComplete",
      "shouldFilter",
    ]),
    entries(): OTPEntry[] {
      return useAccountsStore().sortedEntries as OTPEntry[];
    },
    isEditing(): boolean {
      return useStyleStore().style.isEditing;
    },
    showPasswordReminder(): boolean {
      const accountsStore = useAccountsStore();
      if (accountsStore.defaultEncryption || accountsStore.currentlyEncrypted) {
        return false;
      }
      return useAdvisorStore().insights.some(
        (insight) => insight.id === "passwordNotSet"
      );
    },
  },
  methods: {
    openSecuritySettings(event?: MouseEvent) {
      useStyleStore().showInfo(false, event);
      useCurrentViewStore().changeView("SetPasswordPage");
    },
    dismissPasswordReminder() {
      useAdvisorStore().dismissInsight("passwordNotSet");
    },
    openLink(url: string) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    },
    isMatchedEntry(entry: OTPEntry) {
      const matched = useAccountsStore().matchedEntries;
      if (!matched) {
        return false;
      }
      return matched.includes(entry.hash);
    },
    isSearchedEntry(entry: OTPEntry) {
      if (this.searchText === "") {
        return true;
      }
      if (
        entry.issuer.toLowerCase().includes(this.searchText.toLowerCase()) ||
        entry.account.toLowerCase().includes(this.searchText.toLowerCase())
      ) {
        return true;
      } else {
        return false;
      }
    },
    clearFilter() {
      useAccountsStore().clearFilter();
    },
    clearSearch() {
      this.searchText = "";
      document.getElementById("searchInput")?.focus();
    },
    isEntryVisible(entry: OTPEntry) {
      return (
        this.isSearchedEntry(entry) &&
        (entry.pinned ||
          !this.shouldFilter ||
          !this.filter ||
          this.isMatchedEntry(entry))
      );
    },
    getTabindex(entry: OTPEntry) {
      const firstEntry = this.entries.find((entry) =>
        this.isEntryVisible(entry)
      );

      return entry === firstEntry ? 0 : -1;
    },
    findNextEntryIndex(reverse: boolean) {
      if (document.activeElement?.getAttribute("data-x-role") !== "entry") {
        return -1;
      }

      const activeIndex = Array.prototype.indexOf.call(
        document.querySelectorAll(".entry"),
        document.activeElement
      );
      if (activeIndex === -1) {
        return -1;
      }

      // reverse modify origin array, and use slice() to make a clone first
      const _entries = reverse ? this.entries.slice().reverse() : this.entries;

      let nextIndex = _entries.findIndex(
        (entry, index) =>
          index >
            (reverse ? this.entries.length - 1 - activeIndex : activeIndex) &&
          this.isEntryVisible(entry)
      );

      if (nextIndex === -1) {
        nextIndex = _entries.findIndex((entry) => this.isEntryVisible(entry));
      }

      return nextIndex;
    },
    focusNextEntry() {
      const nextIndex = this.findNextEntryIndex(false);
      document
        .querySelector<HTMLLinkElement>(`.entry:nth-child(${nextIndex + 1})`)
        ?.focus();
    },
    focusLastEntry() {
      const lastIndex = this.entries.length - 1 - this.findNextEntryIndex(true);
      document
        .querySelector<HTMLLinkElement>(`.entry:nth-child(${lastIndex + 1})`)
        ?.focus();
    },
    initSortable() {
      const container = this.$refs.entriesContainer as HTMLElement | undefined;
      if (!container || this.sortable) {
        return;
      }
      this.sortable = Sortable.create(container, {
        handle: ".movehandle",
        animation: 180,
        chosenClass: "entry-drag-lift",
        ghostClass: "entry-drag-ghost",
        dragClass: "entry-dragging",
        forceFallback: true,
        fallbackOnBody: true,
        onStart: (evt) => {
          if (!useStyleStore().style.isEditing) {
            evt.preventDefault();
          }
        },
        onMove: (evt) => {
          return (
            evt.dragged.classList.contains("pinnedEntry") ===
            evt.related.classList.contains("pinnedEntry")
          );
        },
        onEnd: async (evt) => {
          if (
            evt.oldIndex !== undefined &&
            evt.newIndex !== undefined &&
            evt.oldIndex !== evt.newIndex
          ) {
            const accountsStore = useAccountsStore();
            accountsStore.moveSortedEntry({
              from: evt.oldIndex,
              to: evt.newIndex,
            });
            await EntryStorage.set(accountsStore.entries as OTPEntry[]);
          }
        },
      });
    },
  },
  watch: {
    initComplete(val: boolean) {
      if (val) {
        this.$nextTick(() => this.initSortable());
      }
    },
    isEditing(val: boolean) {
      if (val && !this.sortable) {
        this.$nextTick(() => this.initSortable());
      }
    },
  },
  mounted() {
    this.initSortable();
  },
  beforeUnmount() {
    this.sortable?.destroy();
  },
  components: {
    EntryComponent,
    // IconPlus,
    IconKey,
  },
});
</script>
