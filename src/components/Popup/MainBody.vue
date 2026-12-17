<template>
  <div
    id="codes"
    v-bind:class="{ filter: shouldFilter && filter, search: showSearch }"
  >
    <!-- Filter -->
    <div class="under-header" id="filter" v-on:click="clearFilter()">
      {{ i18n.show_all_entries }}
    </div>
    <!-- Search -->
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
        v-bind:aria-label="i18n.clear_search || 'Clear search'"
        v-on:click="clearSearch()"
      >
        &times;
      </button>
      <div id="searchHint" v-if="searchText === ''">
        <div></div>
        <div id="searchHintBorder">/</div>
        <div></div>
      </div>
    </div>
    <!-- Entries -->
    <div
      ref="entriesContainer"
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
      <div class="no-entry" v-if="entries.length === 0 && initComplete">
        <IconKey />
        <p>
          {{ i18n.no_entires }}
          <a href="#" v-on:click="openLink('https://otp.ee/quickstart')">{{
            i18n.learn_more
          }}</a>
        </p>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import Sortable from "sortablejs";
import { OTPEntry } from "../../models/otp";
import { EntryStorage } from "../../models/storage";
import { useAccountsStore } from "../../store/Accounts";
import { useStyleStore } from "../../store/Style";

import EntryComponent from "./EntryComponent.vue";

import IconKey from "../../../svg/key-solid.svg";

export default defineComponent({
  data: function () {
    return {
      searchText: "",
      sortable: null as Sortable | null,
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
  },
  methods: {
    openLink(url: string) {
      window.open(url, "_blank");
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
  },
  mounted() {
    const container = this.$refs.entriesContainer as HTMLElement | undefined;
    if (container) {
      this.sortable = Sortable.create(container, {
        handle: ".movehandle",
        animation: 150,
        onStart: (evt) => {
          if (!useStyleStore().style.isEditing) {
            evt.preventDefault();
          }
        },
        onEnd: async (evt) => {
          if (
            evt.oldIndex !== undefined &&
            evt.newIndex !== undefined &&
            evt.oldIndex !== evt.newIndex
          ) {
            const accountsStore = useAccountsStore();
            accountsStore.moveCode({
              from: evt.oldIndex,
              to: evt.newIndex,
            });
            await EntryStorage.set(accountsStore.entries as OTPEntry[]);
          }
        },
      });
    }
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
