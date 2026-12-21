import { defineStore } from "pinia";
import { useStyleStore } from "./Style";

function isCustomEvent(event: Event): event is CustomEvent {
  return "detail" in event;
}

export const useNotificationStore = defineStore("notification", {
  state: () => ({
    message: [] as string[], // Message content for alert with ok button
    messageDismissCallbacks: [] as Array<(() => void) | undefined>,
    confirmMessage: "", // Message content for alert with yes / no
    messageIdle: true, // Should show alert box?
    notification: "", // Ephermal message text
  }),
  actions: {
    alert(message: string, onDismiss?: () => void) {
      this.message.unshift(message);
      this.messageDismissCallbacks.unshift(onDismiss);
    },
    closeAlert() {
      this.messageIdle = false;
      this.message.shift();
      this.messageDismissCallbacks.shift();
      setTimeout(() => {
        this.messageIdle = true;
      }, 200);
    },
    dismissAlert() {
      const onDismiss = this.messageDismissCallbacks[0];
      this.closeAlert();
      onDismiss?.();
    },
    setConfirm(message: string) {
      this.confirmMessage = message;
    },
    setNotification(message: string) {
      this.notification = message;
    },
    async confirm(message: string): Promise<boolean> {
      return new Promise((resolve) => {
        this.setConfirm(message);
        const onConfirm = (event: Event) => {
          window.removeEventListener("confirm", onConfirm);
          this.setConfirm("");
          if (!isCustomEvent(event)) {
            resolve(false);
            return;
          }
          resolve(Boolean(event.detail));
        };
        window.addEventListener("confirm", onConfirm);
      });
    },
    ephermalMessage(message: string) {
      this.setNotification(message);
      useStyleStore().showNotification();
    },
  },
});
