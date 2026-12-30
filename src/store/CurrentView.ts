import { defineStore } from "pinia";

export type NavTab = "vault" | "backup" | "settings";

export const useCurrentViewStore = defineStore("currentView", {
  state: () => ({
    activeTab: "vault" as NavTab,
    info: "",
    previousInfo: "",
    editingEntryHash: "",
  }),
  actions: {
    setTab(tab: NavTab) {
      this.activeTab = tab;
    },
    setEditingEntryHash(hash: string) {
      this.editingEntryHash = hash;
    },
    changeView(viewName: string) {
      if (viewName !== "AddAccountPage") {
        this.editingEntryHash = "";
      }
      if (
        viewName === "LoadingPage" &&
        this.info &&
        this.info !== "LoadingPage"
      ) {
        this.previousInfo = this.info;
      } else if (viewName !== "LoadingPage") {
        this.previousInfo = "";
      }
      this.info = viewName;
    },
  },
});
