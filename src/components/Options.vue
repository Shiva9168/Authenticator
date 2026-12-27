<template>
  <main class="options-card">
    <Transition name="options-swap" mode="out-in">
      <section v-if="!deleteComplete" key="form" class="options-view">
        <h2>{{ i18n.delete_all }}</h2>
        <p class="options-warning">{{ i18n.delete_all_warning }}</p>
        <label class="options-confirm" for="checkbox">
          <input
            type="checkbox"
            id="checkbox"
            v-model="deleteConfirm"
            @change="onConfirmChange"
          />
          <span>{{ i18n.confirm_delete_all }}</span>
        </label>
        <button
          type="button"
          class="options-danger-btn"
          :class="{ 'is-holding': isHolding || isCompleting }"
          :disabled="!deleteConfirm || isDeleting || isCompleting"
          :aria-busy="isHolding || isDeleting"
          @pointerdown="startHold"
          @pointerup="cancelHold"
          @pointerleave="cancelHold"
          @pointercancel="cancelHold"
          @keydown.space.prevent="onKeyDown"
          @keydown.enter.prevent="onKeyDown"
          @keyup.space="cancelHold"
          @keyup.enter="cancelHold"
          @blur="cancelHold"
          @contextmenu.prevent
        >
          <span
            class="options-hold-fill"
            :style="{ transform: `scaleX(${holdProgress})` }"
            aria-hidden="true"
          ></span>
          <span class="options-btn-label">{{ i18n.delete_all }}</span>
        </button>
      </section>

      <section v-else key="done" class="options-done-view" role="status">
        <div class="options-done-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24">
            <path
              d="M5 13l4 4L19 7"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </div>
        <p class="options-done-text">{{ i18n.updateSuccess }}</p>
        <button type="button" class="options-secondary-btn" @click="resetView">
          {{ i18n.ok }}
        </button>
      </section>
    </Transition>
  </main>
</template>
<script lang="ts">
import { defineComponent } from "vue";

const HOLD_DURATION_MS = 3000;

export default defineComponent({
  data: function () {
    return {
      deleteConfirm: false,
      deleteComplete: false,
      isHolding: false,
      isDeleting: false,
      isCompleting: false,
      holdProgress: 0,
      holdStartTime: 0,
      rafId: null as number | null,
    };
  },
  beforeUnmount() {
    this.stopRaf();
  },
  methods: {
    onConfirmChange() {
      if (!this.deleteConfirm) {
        this.cancelHold();
      }
    },
    onKeyDown(event: KeyboardEvent) {
      if (event.repeat) {
        return;
      }
      this.startHold();
    },
    startHold(event?: PointerEvent) {
      if (
        !this.deleteConfirm ||
        this.isDeleting ||
        this.isHolding ||
        this.isCompleting
      ) {
        return;
      }
      if (event && event.button !== 0) {
        return;
      }
      this.isHolding = true;
      this.holdProgress = 0;
      this.holdStartTime = performance.now();

      const tick = (now: number) => {
        if (!this.isHolding) {
          return;
        }
        const elapsed = now - this.holdStartTime;
        if (elapsed >= HOLD_DURATION_MS) {
          this.stopRaf();
          this.holdProgress = 1;
          this.isHolding = false;
          this.isCompleting = true;
          void this.deleteEverything();
          return;
        }
        this.holdProgress = elapsed / HOLD_DURATION_MS;
        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    },
    cancelHold() {
      if (this.isCompleting || this.isDeleting) {
        return;
      }
      this.stopRaf();
      if (this.isHolding || this.holdProgress !== 0) {
        this.isHolding = false;
        this.holdProgress = 0;
      }
    },
    stopRaf() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },
    async deleteEverything() {
      this.isDeleting = true;
      try {
        await chrome.storage.sync.clear();
        await chrome.storage.local.clear();
        localStorage.clear();
        chrome.runtime.sendMessage({ action: "lock" });
        this.deleteComplete = true;
      } finally {
        this.isDeleting = false;
      }
    },
    resetView() {
      this.deleteConfirm = false;
      this.isHolding = false;
      this.isCompleting = false;
      this.holdProgress = 0;
      this.deleteComplete = false;
    },
  },
});
</script>
