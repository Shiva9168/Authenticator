import { createApp } from "vue";
import OptionsView from "./components/Options.vue";
import { loadI18nMessages } from "./store/i18n";

async function init() {
  const i18n = await loadI18nMessages();
  const app = createApp(OptionsView);
  app.config.globalProperties.i18n = i18n;
  app.mount("#options");
}

if (typeof document !== "undefined" && document.getElementById("options")) {
  void init();
}
