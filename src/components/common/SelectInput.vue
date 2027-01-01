<template>
  <div
    class="control-group bw-select-group"
    :class="{ 'is-open': isOpen }"
    ref="root"
  >
    <label class="combo-label" :for="selectId">{{ label }}</label>
    <div class="bw-select" :class="{ open: isOpen, disabled }">
      <button
        :id="selectId"
        ref="trigger"
        type="button"
        class="bw-select-trigger"
        :disabled="disabled"
        aria-haspopup="listbox"
        :aria-expanded="isOpen"
        :aria-controls="listboxId"
        @click="toggleOpen"
        @keydown="onTriggerKeydown"
      >
        <span class="bw-select-value">{{ currentLabel }}</span>
        <svg class="bw-select-chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M2.5 4.5L6 8l3.5-3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
      <Transition name="bw-menu">
        <div
          v-if="isOpen"
          :id="listboxId"
          class="bw-select-menu"
          :class="{ 'drop-up': dropUp }"
          role="listbox"
          @keydown="onMenuKeydown"
        >
          <button
            v-for="(opt, idx) in options"
            :key="opt.value"
            :ref="setOptionRef"
            type="button"
            role="option"
            class="bw-select-option"
            :class="{
              selected: opt.value === String(currentValue),
              active: idx === activeIndex,
            }"
            :aria-selected="opt.value === String(currentValue)"
            @mouseenter="activeIndex = idx"
            @click="selectOption(opt.value)"
          >
            <span>{{ opt.label }}</span>
            <svg
              v-if="opt.value === String(currentValue)"
              class="bw-select-check"
              viewBox="0 0 12 12"
              aria-hidden="true"
            >
              <path
                d="M2.2 6.2L4.8 8.8L9.8 3.4"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
      </Transition>
      <select
        ref="hiddenSelect"
        class="bw-select-native"
        tabindex="-1"
        aria-hidden="true"
        :value="currentValue"
        :disabled="disabled"
      >
        <slot></slot>
      </select>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";

let selectUid = 0;

export default defineComponent({
  props: {
    label: { type: String },
    value: { type: [String, Number, Boolean] },
    modelValue: { type: [String, Number, Boolean] },
    disabled: { type: Boolean },
    modelModifiers: {
      type: Object,
      default: () => ({}),
    },
  },
  emits: ["update:modelValue", "input", "change"],
  data() {
    selectUid += 1;
    return {
      selectId: `bw-select-${selectUid}`,
      listboxId: `bw-select-list-${selectUid}`,
      isOpen: false,
      dropUp: false,
      activeIndex: -1,
      optionRefs: [] as HTMLButtonElement[],
      options: [] as Array<{ value: string; label: string }>,
    };
  },
  computed: {
    currentValue(): string | number | boolean {
      return this.modelValue !== undefined ? this.modelValue : this.value ?? "";
    },
    currentLabel(): string {
      const val = String(this.currentValue ?? "");
      const found = this.options.find((o) => o.value === val);
      return found ? found.label : val;
    },
  },
  methods: {
    setOptionRef(el: unknown) {
      if (el instanceof HTMLButtonElement) {
        this.optionRefs.push(el);
      }
    },
    syncOptions() {
      const sel = this.$refs.hiddenSelect as HTMLSelectElement | undefined;
      if (!sel) {
        return;
      }
      this.options = Array.from(sel.options).map((opt) => ({
        value: opt.value,
        label: opt.textContent?.trim() || opt.value,
      }));
    },
    openMenu(focusSelected = true) {
      if (this.disabled) {
        return;
      }
      this.syncOptions();
      const triggerEl = this.$refs.trigger as HTMLElement | undefined;
      if (triggerEl && typeof window !== "undefined") {
        const rect = triggerEl.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        this.dropUp = spaceBelow < 180 && rect.top > spaceBelow;
      } else {
        this.dropUp = false;
      }
      this.optionRefs = [];
      this.isOpen = true;
      const selectedIdx = this.options.findIndex(
        (o) => o.value === String(this.currentValue ?? "")
      );
      this.activeIndex = selectedIdx >= 0 ? selectedIdx : 0;
      if (focusSelected) {
        this.$nextTick(() => this.focusActiveOption());
      }
    },
    closeMenu(restoreFocus = false) {
      this.isOpen = false;
      this.activeIndex = -1;
      if (restoreFocus) {
        this.$nextTick(() => {
          (this.$refs.trigger as HTMLButtonElement | undefined)?.focus();
        });
      }
    },
    toggleOpen() {
      if (this.isOpen) {
        this.closeMenu();
      } else {
        this.openMenu(false);
      }
    },
    focusActiveOption() {
      const btn = this.optionRefs[this.activeIndex];
      btn?.focus();
    },
    moveActive(delta: number) {
      if (this.options.length === 0) {
        return;
      }
      const next =
        (this.activeIndex + delta + this.options.length) % this.options.length;
      this.activeIndex = next;
      this.$nextTick(() => this.focusActiveOption());
    },
    onTriggerKeydown(event: KeyboardEvent) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!this.isOpen) {
          this.openMenu(true);
        } else {
          this.moveActive(event.key === "ArrowDown" ? 1 : -1);
        }
      } else if (event.key === "Escape" && this.isOpen) {
        event.preventDefault();
        this.closeMenu(true);
      }
    },
    onMenuKeydown(event: KeyboardEvent) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        this.moveActive(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        this.moveActive(-1);
      } else if (event.key === "Home") {
        event.preventDefault();
        this.activeIndex = 0;
        this.$nextTick(() => this.focusActiveOption());
      } else if (event.key === "End") {
        event.preventDefault();
        this.activeIndex = Math.max(0, this.options.length - 1);
        this.$nextTick(() => this.focusActiveOption());
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closeMenu(true);
      }
    },
    selectOption(val: string) {
      this.closeMenu(true);
      let nextVal: string | number = val;
      if (this.modelModifiers?.number) {
        const parsed = Number(val);
        nextVal = Number.isNaN(parsed) ? val : parsed;
      }
      this.$emit("update:modelValue", nextVal);
      this.$emit("input", nextVal);
      this.$emit("change");
    },
    onOutsideClick(event: MouseEvent) {
      const root = this.$refs.root as HTMLElement | undefined;
      if (this.isOpen && root && !root.contains(event.target as Node)) {
        this.closeMenu();
      }
    },
  },
  beforeUpdate() {
    this.optionRefs = [];
  },
  mounted() {
    this.syncOptions();
    document.addEventListener("mousedown", this.onOutsideClick);
  },
  updated() {
    this.syncOptions();
  },
  beforeUnmount() {
    document.removeEventListener("mousedown", this.onOutsideClick);
  },
});
</script>
