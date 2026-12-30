import { nextTick } from "vue";
import { defineStore } from "pinia";
import { UserSettings } from "../models/settings";
import { ManagedStorage } from "../models/storage";
import { resolveTheme } from "../utils";

function normalizePopupWidth(rawWidth?: number): number {
  const num = Number(rawWidth);
  if (num === 420 || num === 500) {
    return num;
  }
  return 360;
}

function resizePopup(zoom: number, popupWidth = 360) {
  const width = normalizePopupWidth(popupWidth);
  const scale = zoom > 0 ? zoom / 100 : 1;
  document.documentElement.style.setProperty("--bw-popup-width", `${width}px`);
  document.documentElement.style.setProperty("--bw-popup-scale", `${scale}`);
  // Clear any legacy body margin/transform hacks for Firefox/Edge compatibility
  document.body.style.marginBottom = "";
  document.body.style.marginRight = "";
  document.body.style.transform = "";
}

function normalizeTheme(rawTheme?: string): string {
  if (rawTheme === "auto") {
    return "auto";
  }
  return resolveTheme(rawTheme);
}

function normalizeAvatarStyle(raw?: string): "monochrome" | "colored" {
  return raw === "colored" ? "colored" : "monochrome";
}

function normalizeTimerStyle(raw?: string): "ring" | "bar" {
  return raw === "bar" ? "bar" : "ring";
}

export const useMenuStore = defineStore("menu", {
  state: () => ({
    version: chrome.runtime.getManifest()?.version || "0.0.0",
    zoom: 100,
    popupWidth: 360,
    useAutofill: false,
    smartFilter: false,
    enableContextMenu: false,
    hideCodes: false,
    compactMode: false,
    theme: "dark",
    avatarStyle: "monochrome" as "monochrome" | "colored",
    timerStyle: "ring" as "ring" | "bar",
    autolock: 30,
    clipboardClearSeconds: 0,
    backupDisabled: false,
    exportDisabled: false,
    enforcePassword: false,
    enforceAutolock: false as boolean | number,
    storageArea: undefined as "sync" | "local" | undefined,
    feedbackURL: undefined as string | undefined,
    passwordPolicy: undefined as string | undefined,
    passwordPolicyHint: undefined as string | undefined,
  }),
  actions: {
    async init() {
      await UserSettings.updateItems();

      this.version = chrome.runtime.getManifest()?.version || "0.0.0";
      this.zoom = Number(UserSettings.items.zoom) || 100;
      this.popupWidth = normalizePopupWidth(UserSettings.items.popupWidth);
      this.useAutofill = UserSettings.items.autofill === true;
      this.smartFilter = UserSettings.items.smartFilter === true;
      this.enableContextMenu = UserSettings.items.enableContextMenu === true;
      this.hideCodes = UserSettings.items.hideCodes === true;
      this.compactMode =
        UserSettings.items.compactMode === true ||
        UserSettings.items.theme === "compact";
      this.theme = normalizeTheme(UserSettings.items.theme);
      this.avatarStyle = normalizeAvatarStyle(UserSettings.items.avatarStyle);
      this.timerStyle = normalizeTimerStyle(UserSettings.items.timerStyle);
      this.autolock = Number(UserSettings.items.autolock) || 30;
      this.clipboardClearSeconds =
        Number(UserSettings.items.clipboardClearSeconds) || 0;
      this.backupDisabled = await ManagedStorage.get("disableBackup", false);
      this.exportDisabled = await ManagedStorage.get("disableExport", false);
      this.enforcePassword = await ManagedStorage.get("enforcePassword", false);
      this.enforceAutolock = await ManagedStorage.get("enforceAutolock", false);
      this.storageArea = await ManagedStorage.get<"sync" | "local">(
        "storageArea"
      );
      this.feedbackURL = await ManagedStorage.get<string>("feedbackURL");
      this.passwordPolicy = await ManagedStorage.get<string>("passwordPolicy");
      this.passwordPolicyHint = await ManagedStorage.get<string>(
        "passwordPolicyHint"
      );

      resizePopup(this.zoom, this.popupWidth);
    },
    setZoom(zoom: number) {
      this.zoom = zoom;
      UserSettings.items.zoom = zoom;
      UserSettings.commitItems();
      resizePopup(zoom, this.popupWidth);
    },
    setPopupWidth(width: number) {
      const normalized = normalizePopupWidth(width);
      this.popupWidth = normalized;
      UserSettings.items.popupWidth = normalized;
      UserSettings.commitItems();
      resizePopup(this.zoom, normalized);
    },
    setAutofill(useAutofill: boolean) {
      this.useAutofill = useAutofill;
      UserSettings.items.autofill = useAutofill;
      UserSettings.commitItems();
    },
    setSmartFilter(smartFilter: boolean) {
      this.smartFilter = smartFilter;
      UserSettings.items.smartFilter = smartFilter;
      UserSettings.commitItems();
    },
    setEnableContextMenu(enableContextMenu: boolean) {
      this.enableContextMenu = enableContextMenu;
      UserSettings.items.enableContextMenu = enableContextMenu;
      UserSettings.commitItems();
    },
    setHideCodes(hideCodes: boolean) {
      this.hideCodes = hideCodes;
      UserSettings.items.hideCodes = hideCodes;
      UserSettings.commitItems();
    },
    setCompactMode(compactMode: boolean) {
      this.compactMode = compactMode;
      UserSettings.items.compactMode = compactMode;
      UserSettings.commitItems();
    },
    setAvatarStyle(style: string) {
      const next = normalizeAvatarStyle(style);
      this.avatarStyle = next;
      UserSettings.items.avatarStyle = next;
      UserSettings.commitItems();
    },
    setTimerStyle(style: string) {
      const next = normalizeTimerStyle(style);
      this.timerStyle = next;
      UserSettings.items.timerStyle = next;
      UserSettings.commitItems();
    },
    setTheme(theme: string, origin?: { x: number; y: number }) {
      const nextTheme = normalizeTheme(theme);
      const apply = () => {
        this.theme = nextTheme;
        UserSettings.items.theme = nextTheme;
        UserSettings.commitItems();
      };

      const doc = document as Document & {
        startViewTransition?: (
          cb: () => void | Promise<void>
        ) => {
          ready: Promise<void>;
        };
      };

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!doc.startViewTransition || prefersReducedMotion) {
        apply();
        return;
      }

      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      document.documentElement.style.setProperty("--wipe-x", `${x}px`);
      document.documentElement.style.setProperty("--wipe-y", `${y}px`);
      document.documentElement.style.setProperty("--wipe-r", `${maxRadius}px`);

      doc.startViewTransition(async () => {
        apply();
        await nextTick();
      });
    },
    setAutolock(autolock: number) {
      this.autolock = autolock;
      UserSettings.items.autolock = autolock;
      UserSettings.commitItems();
    },
    setClipboardClearSeconds(seconds: number) {
      this.clipboardClearSeconds = seconds;
      UserSettings.items.clipboardClearSeconds = seconds;
      UserSettings.commitItems();
    },
  },
});
