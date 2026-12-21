import { defineStore } from "pinia";

export type NavTab = "vault" | "backup" | "settings";

export const useCurrentViewStore = defineStore("currentView", {
  state: () => ({
    activeTab: "vault" as NavTab,
    info: "",
    previousInfo: "",
  }),
  actions: {
    setTab(tab: NavTab) {
      this.activeTab = tab;
    },
    changeView(viewName: string) {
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
