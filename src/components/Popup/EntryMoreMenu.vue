<template>
  <div class="entry-more-wrap">
    <button
      ref="moreBtn"
      type="button"
      class="entry-quick-btn entry-more-btn"
      :class="{ active: isOpen }"
      :title="i18n.more_actions || 'More actions'"
      :aria-label="i18n.more_actions || 'More actions'"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      v-on:click.stop="toggle()"
    >
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <circle cx="5" cy="12" r="2" fill="currentColor" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <circle cx="19" cy="12" r="2" fill="currentColor" />
      </svg>
    </button>
    <Transition name="entry-menu-pop">
      <div
        v-if="isOpen"
        class="entry-more-menu"
        :class="{ 'open-up': menuUp }"
        role="menu"
        v-on:click.stop
      >
        <button
          type="button"
          class="entry-more-item"
          role="menuitem"
          v-on:click="onEdit($event)"
        >
          {{ i18n.edit || "Edit" }}
        </button>
        <button
          v-if="entry.account"
          type="button"
          class="entry-more-item"
          role="menuitem"
          v-on:click="onCopyAccount()"
        >
          {{ i18n.copy_account || "Copy account" }}
        </button>
        <button
          type="button"
          class="entry-more-item entry-more-subtoggle"
          role="menuitem"
          :aria-expanded="moveMenuExpanded"
          v-on:click="moveMenuExpanded = !moveMenuExpanded"
        >
          <span>{{ i18n.move_to_group || "Move to group" }}</span>
          <span
            class="subtoggle-caret"
            :class="{ expanded: moveMenuExpanded }"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" width="11" height="11">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </span>
        </button>
        <div
          class="entry-group-collapse"
          :class="{ expanded: moveMenuExpanded }"
        >
          <div class="entry-group-collapse-inner">
            <div class="entry-group-picker">
              <button
                type="button"
                class="entry-more-item is-nested"
                :class="{ selected: !entry.group }"
                v-on:click="onAssignGroup('')"
              >
                <span>{{ i18n.no_group || "No group" }}</span>
                <span v-if="!entry.group" class="check-mark">✓</span>
              </button>
              <button
                v-for="g in availableGroups"
                :key="g"
                type="button"
                class="entry-more-item is-nested"
                :class="{ selected: entry.group === g }"
                v-on:click="onAssignGroup(g)"
              >
                <span class="group-option-label">{{ g }}</span>
                <span v-if="entry.group === g" class="check-mark">✓</span>
              </button>
              <form
                class="entry-group-new"
                v-on:submit.prevent="onAssignCustomGroup()"
              >
                <input
                  type="text"
                  v-model="customGroupName"
                  :placeholder="i18n.group || 'Group'"
                  maxlength="40"
                  v-on:click.stop
                />
                <button type="submit" aria-label="Add">+</button>
              </form>
            </div>
          </div>
        </div>
        <button
          type="button"
          class="entry-more-item is-danger"
          role="menuitem"
          v-on:click="onDelete()"
        >
          {{ i18n.delete || "Delete" }}
        </button>
      </div>
    </Transition>
  </div>
</template>

<script lang="ts">
import { defineComponent, PropType } from "vue";
import { OTPEntry } from "../../models/otp";

export default defineComponent({
  name: "EntryMoreMenu",
  props: {
    entry: {
      type: OTPEntry,
      required: true,
    },
    availableGroups: {
      type: Array as PropType<string[]>,
      required: true,
    },
  },
  emits: ["edit", "copy-account", "assign-group", "delete", "toggle"],
  data() {
    return {
      isOpen: false,
      menuUp: false,
      moveMenuExpanded: false,
      customGroupName: "",
    };
  },
  mounted() {
    document.addEventListener("click", this.close);
    document.addEventListener("keydown", this.onKeydown);
    document.addEventListener("scroll", this.onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener(
      "authcycle:close-entry-menus",
      this.onOtherMenuOpen
    );
  },
  beforeUnmount() {
    document.removeEventListener("click", this.close);
    document.removeEventListener("keydown", this.onKeydown);
    document.removeEventListener("scroll", this.onScroll, { capture: true });
    window.removeEventListener(
      "authcycle:close-entry-menus",
      this.onOtherMenuOpen
    );
  },
  methods: {
    setOpen(open: boolean) {
      if (this.isOpen !== open) {
        this.isOpen = open;
        this.$emit("toggle", open);
      }
      if (!open) {
        this.moveMenuExpanded = false;
        this.customGroupName = "";
      }
    },
    toggle() {
      const opening = !this.isOpen;
      if (opening) {
        window.dispatchEvent(
          new CustomEvent("authcycle:close-entry-menus", {
            detail: this.entry.hash,
          })
        );
        const btn = this.$refs.moreBtn as HTMLElement | undefined;
        if (btn) {
          const rect = btn.getBoundingClientRect();
          const spaceBelow = window.innerHeight - rect.bottom - 56;
          this.menuUp = spaceBelow < 180;
        } else {
          this.menuUp = false;
        }
      }
      this.setOpen(opening);
    },
    onOtherMenuOpen(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== this.entry.hash) {
        this.setOpen(false);
      }
    },
    close() {
      this.setOpen(false);
    },
    onScroll() {
      if (this.isOpen) {
        this.setOpen(false);
      }
    },
    onKeydown(event: KeyboardEvent) {
      if (event.key === "Escape" && this.isOpen) {
        this.setOpen(false);
      }
    },
    onEdit(event: MouseEvent) {
      this.setOpen(false);
      this.$emit("edit", event);
    },
    onCopyAccount() {
      this.setOpen(false);
      this.$emit("copy-account");
    },
    onAssignGroup(group: string) {
      this.setOpen(false);
      this.$emit("assign-group", group);
    },
    onAssignCustomGroup() {
      const name = this.customGroupName.trim();
      if (!name) {
        return;
      }
      this.onAssignGroup(name);
    },
    onDelete() {
      this.setOpen(false);
      this.$emit("delete");
    },
  },
});
</script>
