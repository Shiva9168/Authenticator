<template>
  <div
    id="codes"
    v-bind:class="{ filter: shouldFilter && filter, search: true }"
  >
    <!-- Sticky Search & Filter -->
    <div class="sticky-subheader" :class="{ scrolled: isScrolled }">
      <div class="search-bar-row">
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
          <div class="search-controls">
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
            <button
              type="button"
              class="sort-pill"
              :class="{ active: sortMode !== 'manual' }"
              :title="sortTitle"
              :aria-label="sortTitle"
              v-on:click="cycleSortMode()"
            >
              {{ sortLabel }}
            </button>
          </div>
        </div>
        <div
          v-if="availableGroups.length > 0"
          class="group-filter-row"
          :class="{ 'is-open': groupFilterOpen }"
        >
          <div class="group-filter-wrap">
            <button
              type="button"
              class="group-filter-trigger"
              :aria-expanded="groupFilterOpen"
              aria-haspopup="listbox"
              v-on:click.stop="toggleGroupFilterMenu()"
            >
              <span class="group-filter-label">{{ activeGroupLabel }}</span>
              <span
                class="group-filter-chevron"
                :class="{ open: groupFilterOpen }"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" width="13" height="13">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </button>
            <Transition name="entry-menu-pop">
              <div
                v-if="groupFilterOpen"
                class="group-filter-menu"
                role="listbox"
                v-on:click.stop
              >
                <button
                  type="button"
                  class="entry-more-item is-nested"
                  :class="{ selected: groupFilter === '' }"
                  role="option"
                  :aria-selected="groupFilter === ''"
                  v-on:click="selectGroupFilter('')"
                >
                  <span>{{ i18n.all_groups || "All" }}</span>
                  <span v-if="groupFilter === ''" class="check-mark">✓</span>
                </button>
                <button
                  v-for="g in availableGroups"
                  :key="g"
                  type="button"
                  class="entry-more-item is-nested"
                  :class="{ selected: groupFilter === g }"
                  role="option"
                  :aria-selected="groupFilter === g"
                  v-on:click="selectGroupFilter(g)"
                >
                  <span class="group-option-label">{{ g }}</span>
                  <span v-if="groupFilter === g" class="check-mark">✓</span>
                </button>
                <button
                  v-if="hasUngroupedEntries"
                  type="button"
                  class="entry-more-item is-nested"
                  :class="{ selected: groupFilter === '__ungrouped__' }"
                  role="option"
                  :aria-selected="groupFilter === '__ungrouped__'"
                  v-on:click="selectGroupFilter('__ungrouped__')"
                >
                  <span>{{ i18n.ungrouped || "Ungrouped" }}</span>
                  <span
                    v-if="groupFilter === '__ungrouped__'"
                    class="check-mark"
                    >✓</span
                  >
                </button>
              </div>
            </Transition>
          </div>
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
        <TransitionGroup
          v-if="isGroupedView"
          name="group-section"
          tag="div"
          class="grouped-entries"
        >
          <div
            v-for="(section, sIdx) in groupedSections"
            :key="section.key"
            class="entry-group-section"
            :class="{ 'group-menu-open': openGroupMenuKey === section.key }"
          >
            <div
              class="entry-group-header"
              :class="{ 'is-renaming': renamingGroupKey === section.key }"
            >
              <form
                v-if="renamingGroupKey === section.key"
                class="group-rename-form"
                v-on:submit.prevent="commitRenameGroup(section.key)"
              >
                <input
                  :ref="setRenameInputRef"
                  type="text"
                  class="group-rename-input"
                  v-model="renamingGroupDraft"
                  maxlength="40"
                  v-on:keydown.escape="cancelRenameGroup()"
                  v-on:blur="commitRenameGroup(section.key)"
                />
              </form>
              <template v-else>
                <button
                  type="button"
                  class="entry-group-toggle"
                  :aria-expanded="!isGroupCollapsed(section.key)"
                  v-on:click="toggleGroup(section.key)"
                >
                  <span
                    class="group-caret"
                    :class="{ collapsed: isGroupCollapsed(section.key) }"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" width="12" height="12">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </span>
                  <span class="group-title">{{ section.label }}</span>
                </button>
                <span class="group-count">{{ section.entries.length }}</span>
                <div
                  v-if="isEditing && section.key !== '__ungrouped__'"
                  class="group-more-wrap"
                >
                  <button
                    type="button"
                    class="group-more-btn"
                    :class="{ active: openGroupMenuKey === section.key }"
                    :title="i18n.more_actions || 'More actions'"
                    :aria-label="i18n.more_actions || 'More actions'"
                    aria-haspopup="menu"
                    :aria-expanded="openGroupMenuKey === section.key"
                    v-on:click.stop="toggleGroupMenu(section.key)"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      aria-hidden="true"
                    >
                      <circle cx="5" cy="12" r="2" fill="currentColor" />
                      <circle cx="12" cy="12" r="2" fill="currentColor" />
                      <circle cx="19" cy="12" r="2" fill="currentColor" />
                    </svg>
                  </button>
                  <Transition name="entry-menu-pop">
                    <div
                      v-if="openGroupMenuKey === section.key"
                      class="entry-more-menu group-more-menu"
                      role="menu"
                      v-on:click.stop
                    >
                      <button
                        type="button"
                        class="entry-more-item"
                        role="menuitem"
                        v-on:click="startRenameGroup(section.key)"
                      >
                        {{ i18n.rename_group || "Rename group" }}
                      </button>
                      <button
                        v-if="availableGroups.length > 1"
                        type="button"
                        class="entry-more-item"
                        role="menuitem"
                        :disabled="sIdx === 0"
                        v-on:click="onMoveGroup(section.key, 'up')"
                      >
                        {{ i18n.move_up || "Move up" }}
                      </button>
                      <button
                        v-if="availableGroups.length > 1"
                        type="button"
                        class="entry-more-item"
                        role="menuitem"
                        :disabled="sIdx >= availableGroups.length - 1"
                        v-on:click="onMoveGroup(section.key, 'down')"
                      >
                        {{ i18n.move_down || "Move down" }}
                      </button>
                      <button
                        type="button"
                        class="entry-more-item is-danger"
                        role="menuitem"
                        v-on:click="onUngroup(section.key)"
                      >
                        {{ i18n.ungroup || "Ungroup" }}
                      </button>
                    </div>
                  </Transition>
                </div>
              </template>
            </div>
            <div
              class="group-collapse"
              :class="{ collapsed: isGroupCollapsed(section.key) }"
            >
              <div class="group-collapse-inner">
                <TransitionGroup
                  name="entry-list"
                  tag="div"
                  class="entries-list"
                  :data-group-key="section.key"
                >
                  <EntryComponent
                    v-for="(entry, idx) in section.entries"
                    :key="entry.hash"
                    :style="{ '--stack-idx': Math.min(idx, 5) }"
                    v-bind:filtered="!entry.pinned && !isMatchedEntry(entry)"
                    v-bind:notSearched="!isSearchedEntry(entry)"
                    v-bind:entry="entry"
                    v-bind:tabindex="getTabindex(entry)"
                  />
                </TransitionGroup>
              </div>
            </div>
          </div>
        </TransitionGroup>
        <TransitionGroup
          v-else
          name="entry-list"
          tag="div"
          class="entries-list"
        >
          <EntryComponent
            v-for="entry in visibleEntries"
            :key="entry.hash"
            v-bind:filtered="!entry.pinned && !isMatchedEntry(entry)"
            v-bind:notSearched="!isSearchedEntry(entry)"
            v-bind:entry="entry"
            v-bind:tabindex="getTabindex(entry)"
          />
        </TransitionGroup>
        <div v-if="showNoSearchResults" class="search-empty-state">
          <div class="search-empty-title">
            {{ noResultsText }}
          </div>
          <div class="search-empty-actions">
            <button
              v-if="searchText.trim()"
              type="button"
              class="search-empty-btn"
              v-on:click="clearSearch()"
            >
              {{ i18n.clear_search || "Clear search" }}
            </button>
            <button
              v-if="groupFilter"
              type="button"
              class="search-empty-btn"
              v-on:click="resetGroupFilter()"
            >
              {{ i18n.show_all_groups || "Show all groups" }}
            </button>
          </div>
        </div>
        <Transition name="onboarding-reveal">
          <Onboarding v-if="entries.length === 0" />
        </Transition>
      </div>
    </Transition>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import Sortable from "sortablejs";
import { OTPEntry } from "../../models/otp";
import { UserSettings } from "../../models/settings";
import { EntryStorage } from "../../models/storage";
import { matchesSearchQuery } from "../../utils";
import { useAccountsStore } from "../../store/Accounts";
import { useAdvisorStore } from "../../store/Advisor";
import { useCurrentViewStore } from "../../store/CurrentView";
import { useStyleStore } from "../../store/Style";

import EntryComponent from "./EntryComponent.vue";
import Onboarding from "./Onboarding.vue";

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
      sortables: [] as Sortable[],
      renamingGroupKey: "",
      renamingGroupDraft: "",
      renameInputEl: null as HTMLInputElement | null,
      openGroupMenuKey: "",
      groupFilterOpen: false,
    };
  },
  computed: {
    ...mapState(useAccountsStore, [
      "filter",
      "showSearch",
      "initComplete",
      "shouldFilter",
      "sortMode",
      "groupFilter",
      "availableGroups",
      "hasUngroupedEntries",
      "collapsedGroups",
    ]),
    sortLabel(): string {
      if (this.sortMode === "az") {
        return "A–Z";
      }
      if (this.sortMode === "za") {
        return "Z–A";
      }
      return "↕";
    },
    sortTitle(): string {
      if (this.sortMode === "az") {
        return this.i18n.sort_az || "A–Z";
      }
      if (this.sortMode === "za") {
        return this.i18n.sort_za || "Z–A";
      }
      return this.i18n.sort_manual || "Manual order";
    },
    entries(): OTPEntry[] {
      return useAccountsStore().sortedEntries as OTPEntry[];
    },
    activeGroupLabel(): string {
      if (!this.groupFilter) {
        return this.i18n.all_groups || "All";
      }
      if (this.groupFilter === "__ungrouped__") {
        return this.i18n.ungrouped || "Ungrouped";
      }
      return this.groupFilter;
    },
    showNoSearchResults(): boolean {
      if (this.entries.length === 0) {
        return false;
      }
      const list = this.isGroupedView ? this.entries : this.visibleEntries;
      return !list.some((e) => this.isSearchedEntry(e));
    },
    noResultsText(): string {
      const q = this.searchText.trim();
      const prefix = this.i18n.no_search_results || "No accounts match";
      return q ? `${prefix} "${q}"` : prefix;
    },
    visibleEntries(): OTPEntry[] {
      if (!this.groupFilter) {
        return this.entries;
      }
      if (this.groupFilter === "__ungrouped__") {
        return this.entries.filter((e) => !e.group?.trim());
      }
      return this.entries.filter((e) => e.group?.trim() === this.groupFilter);
    },
    isGroupedView(): boolean {
      return this.availableGroups.length > 0 && !this.groupFilter;
    },
    groupedSections(): Array<{
      key: string;
      label: string;
      entries: OTPEntry[];
    }> {
      if (!this.isGroupedView) {
        return [];
      }
      const sections: Array<{
        key: string;
        label: string;
        entries: OTPEntry[];
      }> = [];
      for (const groupName of this.availableGroups) {
        const items = this.entries.filter((e) => e.group?.trim() === groupName);
        if (items.length > 0) {
          sections.push({
            key: groupName,
            label: groupName,
            entries: items,
          });
        }
      }
      const ungrouped = this.entries.filter((e) => !e.group?.trim());
      if (ungrouped.length > 0) {
        sections.push({
          key: "__ungrouped__",
          label: this.i18n.ungrouped || "Ungrouped",
          entries: ungrouped,
        });
      }
      return sections;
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
    cycleSortMode() {
      const next =
        this.sortMode === "manual"
          ? "az"
          : this.sortMode === "az"
          ? "za"
          : "manual";
      void useAccountsStore().setSortMode(next);
    },
    isSearchedEntry(entry: OTPEntry) {
      return matchesSearchQuery(entry, this.searchText);
    },
    clearFilter() {
      useAccountsStore().clearFilter();
    },
    clearSearch() {
      this.searchText = "";
      document.getElementById("searchInput")?.focus();
    },
    resetGroupFilter() {
      useAccountsStore().setGroupFilter("");
    },
    toggleGroupFilterMenu() {
      const opening = !this.groupFilterOpen;
      if (opening) {
        window.dispatchEvent(
          new CustomEvent("authcycle:close-entry-menus", {
            detail: "filter:group",
          })
        );
      }
      this.groupFilterOpen = opening;
    },
    selectGroupFilter(val: string) {
      this.groupFilterOpen = false;
      useAccountsStore().setGroupFilter(val);
    },
    isGroupCollapsed(groupKey: string): boolean {
      return this.collapsedGroups.includes(groupKey);
    },
    toggleGroup(groupKey: string) {
      void useAccountsStore().toggleGroupCollapsed(groupKey);
    },
    setRenameInputRef(el: unknown) {
      if (el instanceof HTMLInputElement) {
        if (this.renameInputEl !== el) {
          this.renameInputEl = el;
          el.focus();
          el.select();
        }
      } else {
        this.renameInputEl = null;
      }
    },
    toggleGroupMenu(groupKey: string) {
      const next = this.openGroupMenuKey === groupKey ? "" : groupKey;
      if (next) {
        window.dispatchEvent(
          new CustomEvent("authcycle:close-entry-menus", {
            detail: `group:${groupKey}`,
          })
        );
      }
      this.openGroupMenuKey = next;
    },
    closeGroupMenu() {
      this.openGroupMenuKey = "";
      this.groupFilterOpen = false;
    },
    onOtherMenuOpen(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (!detail || !detail.startsWith("group:")) {
        this.openGroupMenuKey = "";
      } else if (detail !== `group:${this.openGroupMenuKey}`) {
        this.openGroupMenuKey = "";
      }
      if (detail !== "filter:group") {
        this.groupFilterOpen = false;
      }
    },
    onGroupMenuKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        this.openGroupMenuKey = "";
        this.groupFilterOpen = false;
      }
    },
    startRenameGroup(groupKey: string) {
      this.openGroupMenuKey = "";
      this.renamingGroupKey = groupKey;
      this.renamingGroupDraft = groupKey;
    },
    cancelRenameGroup() {
      this.renamingGroupKey = "";
      this.renamingGroupDraft = "";
    },
    async onMoveGroup(groupKey: string, direction: "up" | "down") {
      this.openGroupMenuKey = "";
      const accountsStore = useAccountsStore();
      if (!accountsStore.moveGroupOrder(groupKey, direction)) {
        return;
      }
      await UserSettings.updateItems();
      UserSettings.items.groupOrder = [...accountsStore.groupOrder];
      await UserSettings.commitItems();
    },
    async commitRenameGroup(groupKey: string) {
      if (this.renamingGroupKey !== groupKey) {
        return;
      }
      const nextName = this.renamingGroupDraft.trim();
      this.renamingGroupKey = "";
      this.renamingGroupDraft = "";
      const accountsStore = useAccountsStore();
      if (!accountsStore.renameGroup(groupKey, nextName)) {
        return;
      }
      await UserSettings.updateItems();
      UserSettings.items.collapsedGroups = [...accountsStore.collapsedGroups];
      UserSettings.items.groupOrder = [...accountsStore.groupOrder];
      await UserSettings.commitItems();
      await EntryStorage.set(accountsStore.entries as OTPEntry[]);
      await accountsStore.refreshExports();
    },
    async onUngroup(groupKey: string) {
      this.openGroupMenuKey = "";
      await useAccountsStore().queueUngroup(groupKey);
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
    onQuickCopyKeydown(event: KeyboardEvent) {
      if (
        this.isEditing ||
        !this.initComplete ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!/^[1-9]$/.test(event.key)) {
        return;
      }
      const container = this.$refs.entriesContainer as HTMLElement | undefined;
      if (!container) {
        return;
      }
      const visibleEntries = Array.from(
        container.querySelectorAll<HTMLElement>('[data-x-role="entry"]')
      ).filter((el) => {
        if (el.closest(".group-collapse.collapsed")) {
          return false;
        }
        return el.offsetParent !== null;
      });
      const entryEl = visibleEntries[Number(event.key) - 1];
      if (!entryEl) {
        return;
      }
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur?.();
      entryEl.click();
    },
    destroySortables() {
      for (const s of this.sortables) {
        s.destroy();
      }
      this.sortables = [];
    },
    initSortable() {
      this.destroySortables();
      const root = this.$refs.entriesContainer as HTMLElement | undefined;
      if (!root) {
        return;
      }
      const containers = Array.from(
        root.querySelectorAll<HTMLElement>(".entries-list")
      );
      for (const container of containers) {
        const groupKey = container.dataset.groupKey;
        const instance = Sortable.create(container, {
          group: groupKey ? "authcycle-entries" : undefined,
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
            if (evt.from === evt.to) {
              return (
                evt.dragged.classList.contains("pinnedEntry") ===
                evt.related.classList.contains("pinnedEntry")
              );
            }
            return true;
          },
          onEnd: async (evt) => {
            const fromGroupKey = (evt.from as HTMLElement).dataset.groupKey;
            const toGroupKey = (evt.to as HTMLElement).dataset.groupKey;
            const accountsStore = useAccountsStore();
            if (
              fromGroupKey &&
              toGroupKey &&
              fromGroupKey !== toGroupKey &&
              evt.newIndex !== undefined
            ) {
              const entryHash = evt.item.getAttribute("data-entry-hash") || "";
              if (!entryHash) {
                return;
              }
              accountsStore.moveEntryBetweenGroups({
                entryHash,
                targetGroupKey: toGroupKey,
                toIndex: evt.newIndex,
              });
              if (accountsStore.sortMode !== "manual") {
                await accountsStore.setSortMode("manual");
              }
              await EntryStorage.set(accountsStore.entries as OTPEntry[]);
              await accountsStore.refreshExports();
              return;
            }
            if (
              evt.oldIndex !== undefined &&
              evt.newIndex !== undefined &&
              evt.oldIndex !== evt.newIndex
            ) {
              if (groupKey) {
                accountsStore.moveEntryInGroup({
                  groupKey,
                  from: evt.oldIndex,
                  to: evt.newIndex,
                });
              } else {
                accountsStore.moveSortedEntry({
                  from: evt.oldIndex,
                  to: evt.newIndex,
                });
              }
              if (accountsStore.sortMode !== "manual") {
                await accountsStore.setSortMode("manual");
              }
              await EntryStorage.set(accountsStore.entries as OTPEntry[]);
            }
          },
        });
        this.sortables.push(instance);
      }
    },
  },
  watch: {
    initComplete(val: boolean) {
      if (val) {
        this.$nextTick(() => this.initSortable());
      }
    },
    isEditing(val: boolean) {
      if (!val) {
        this.openGroupMenuKey = "";
        this.cancelRenameGroup();
      }
      if (val && this.sortables.length === 0) {
        this.$nextTick(() => this.initSortable());
      }
    },
    isGroupedView() {
      this.$nextTick(() => this.initSortable());
    },
    availableGroups() {
      this.$nextTick(() => this.initSortable());
    },
    groupFilter() {
      this.$nextTick(() => this.initSortable());
    },
  },
  mounted() {
    this.initSortable();
    document.addEventListener("click", this.closeGroupMenu);
    document.addEventListener("keydown", this.onGroupMenuKeydown);
    document.addEventListener("keydown", this.onQuickCopyKeydown);
    window.addEventListener(
      "authcycle:close-entry-menus",
      this.onOtherMenuOpen
    );
  },
  beforeUnmount() {
    this.destroySortables();
    document.removeEventListener("click", this.closeGroupMenu);
    document.removeEventListener("keydown", this.onGroupMenuKeydown);
    document.removeEventListener("keydown", this.onQuickCopyKeydown);
    window.removeEventListener(
      "authcycle:close-entry-menus",
      this.onOtherMenuOpen
    );
  },
  components: {
    EntryComponent,
    Onboarding,
  },
});
</script>
