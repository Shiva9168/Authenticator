<template>
  <div>
    <!-- MESSAGE -->
    <div class="message-box" v-show="message.length && messageIdle">
      <div>{{ message.length ? message[0] : "" }}</div>
      <a-button type="small" class="button-primary" @click="closeAlert()">{{
        i18n.ok
      }}</a-button>
    </div>

    <!-- CONFIRM -->
    <div class="message-box" v-show="confirmMessage !== ''">
      <div>{{ confirmMessage }}</div>
      <div class="buttons">
        <a-button type="small" class="button-primary" @click="confirmOK()">{{
          i18n.yes
        }}</a-button>
        <a-button type="small" @click="confirmCancel()">
          {{ i18n.no }}
        </a-button>
      </div>
    </div>

    <!-- UNDO DELETE / UNGROUP TOAST -->
    <Transition name="undo-slide">
      <div
        v-if="pendingDelete"
        :key="`del-${pendingDelete.entry.hash}`"
        class="undo-toast"
        :class="{ 'is-popout': isPopup }"
        role="status"
      >
        <span class="undo-toast-text">
          {{ i18n.deleted_entry || "Removed" }}
          {{ pendingDelete.entry.issuer || pendingDelete.entry.account }}
        </span>
        <button type="button" class="undo-toast-btn" @click="undoDelete()">
          {{ i18n.undo || "Undo" }}
        </button>
        <span class="undo-toast-bar" aria-hidden="true"></span>
      </div>
      <div
        v-else-if="pendingUngroup"
        :key="`ungroup-${pendingUngroup.groupName}`"
        class="undo-toast"
        :class="{ 'is-popout': isPopup }"
        role="status"
      >
        <span class="undo-toast-text">
          {{ i18n.ungrouped_notice || "Ungrouped" }}
          "{{ pendingUngroup.groupName }}" ({{
            pendingUngroup.entryHashes.length
          }})
        </span>
        <button type="button" class="undo-toast-btn" @click="undoUngroup()">
          {{ i18n.undo || "Undo" }}
        </button>
        <span class="undo-toast-bar" aria-hidden="true"></span>
      </div>
    </Transition>

    <!-- OVERLAY -->
    <div
      id="overlay"
      v-show="(message.length && messageIdle) || confirmMessage !== ''"
      @click="onOverlayClick()"
    ></div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { mapState } from "pinia";
import { useNotificationStore } from "../../store/Notification";
import { useAccountsStore } from "../../store/Accounts";

export default defineComponent({
  computed: {
    ...mapState(useNotificationStore, [
      "message",
      "messageIdle",
      "confirmMessage",
    ]),
    ...mapState(useAccountsStore, ["pendingDelete", "pendingUngroup"]),
    isPopup(): boolean {
      const params = new URLSearchParams(document.location.search.substring(1));
      return params.get("popup") !== null;
    },
  },
  methods: {
    undoDelete() {
      useAccountsStore().undoDelete();
    },
    undoUngroup() {
      useAccountsStore().undoUngroup();
    },
    closeAlert() {
      useNotificationStore().closeAlert();
    },
    onOverlayClick() {
      if (this.confirmMessage !== "") {
        this.confirmCancel();
        return;
      }
      if (this.message.length && this.messageIdle) {
        useNotificationStore().dismissAlert();
      }
    },
    confirmOK() {
      const confirmEvent = new CustomEvent("confirm", { detail: true });
      window.dispatchEvent(confirmEvent);
      return;
    },
    confirmCancel() {
      const confirmEvent = new CustomEvent("confirm", { detail: false });
      window.dispatchEvent(confirmEvent);
      return;
    },
  },
});
</script>
