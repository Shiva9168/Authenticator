import { createApp } from "vue";
import OptionsView from "./components/Options.vue";
import { UserSettings } from "./models/settings";
import { loadI18nMessages } from "./store/i18n";
import { applyDocumentTheme } from "./utils";

async function init() {
  const i18n = await loadI18nMessages();
  await UserSettings.updateItems();
  applyDocumentTheme(UserSettings.items.theme);

  const app = createApp(OptionsView);
  app.config.globalProperties.i18n = i18n;
  app.mount("#options");

  try {
    document.title = i18n.extShortName;
  } catch (e) {
    console.error(e);
  }
}

if (typeof document !== "undefined" && document.getElementById("options")) {
  void init();
}
