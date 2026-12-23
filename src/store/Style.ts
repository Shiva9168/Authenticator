import { defineStore } from "pinia";

let notificationTimer: ReturnType<typeof setTimeout> | null = null;
let notificationFadeTimer: ReturnType<typeof setTimeout> | null = null;
let infoFadeTimer: ReturnType<typeof setTimeout> | null = null;

export const useStyleStore = defineStore("style", {
  state: () => ({
    style: {
      timeout: false,
      isEditing: false,
      slidein: false, // menu
      slideout: false, // menu
      fadein: false, // info
      fadeout: false, // info
      show: false, // info
      qrfadein: false,
      qrfadeout: false,
      notificationFadein: false,
      notificationFadeout: false,
      hotpDisabled: false,
      originX: "50%",
      originY: "50%",
    },
  }),
  getters: {
    // Returns true if menu or info screen shown
    isMenuShown(state): boolean {
      return state.style.fadein || state.style.show || state.style.slidein;
    },
  },
  actions: {
    showMenu() {
      this.style.slidein = true;
      this.style.slideout = false;
    },
    hideMenu() {
      this.style.slidein = false;
      this.style.slideout = true;
      setTimeout(() => {
        this.style.slideout = false;
      }, 200);
    },
    setInfoOrigin(event?: MouseEvent) {
      if (event && typeof window !== "undefined") {
        const target = event.currentTarget as HTMLElement | null;
        if (target && target.getBoundingClientRect) {
          const rect = target.getBoundingClientRect();
          this.style.originX = `${Math.round(rect.left + rect.width / 2)}px`;
          this.style.originY = `${Math.round(rect.top + rect.height / 2)}px`;
          return;
        }
        if (event.clientX || event.clientY) {
          this.style.originX = `${event.clientX}px`;
          this.style.originY = `${event.clientY}px`;
          return;
        }
      }
      this.style.originX = "50%";
      this.style.originY = "50%";
    },
    showInfo(noAnimate?: boolean, event?: MouseEvent) {
      if (infoFadeTimer) {
        clearTimeout(infoFadeTimer);
        infoFadeTimer = null;
      }
      this.setInfoOrigin(event);
      if (noAnimate) {
        this.style.show = true;
      } else {
        this.style.fadein = true;
        this.style.fadeout = false;
      }
    },
    hideInfo(noAnimate?: boolean) {
      if (infoFadeTimer) {
        clearTimeout(infoFadeTimer);
      }
      if (noAnimate) {
        this.style.show = false;
      } else {
        this.style.fadein = false;
        this.style.fadeout = true;
      }
      infoFadeTimer = setTimeout(() => {
        this.style.fadeout = false;
        infoFadeTimer = null;
      }, 200);
    },
    showQr() {
      this.style.qrfadein = true;
      this.style.qrfadeout = false;
    },
    hideQr() {
      this.style.qrfadein = false;
      this.style.qrfadeout = true;
      setTimeout(() => {
        this.style.qrfadeout = false;
      }, 200);
    },
    showNotification() {
      if (notificationTimer) {
        clearTimeout(notificationTimer);
      }
      if (notificationFadeTimer) {
        clearTimeout(notificationFadeTimer);
      }
      this.style.notificationFadein = true;
      this.style.notificationFadeout = false;
      notificationTimer = setTimeout(() => {
        this.style.notificationFadein = false;
        this.style.notificationFadeout = true;
        notificationFadeTimer = setTimeout(() => {
          this.style.notificationFadeout = false;
        }, 220);
      }, 2200);
    },
    toggleEdit() {
      this.style.isEditing = !this.style.isEditing;
    },
    toggleHotpDisabled() {
      this.style.hotpDisabled = !this.style.hotpDisabled;
    },
  },
});
