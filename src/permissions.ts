import { createApp } from "vue";
import { createPinia } from "pinia";

import PermissionsView from "./components/Permissions.vue";
import CommonComponents from "./components/common/index";

import { loadI18nMessages } from "./store/i18n";
import { useMenuStore } from "./store/Menu";
import { usePermissionsStore } from "./store/Permissions";
import { applyDocumentTheme } from "./utils";

async function init() {
  const i18n = await loadI18nMessages();
  const pinia = createPinia();

  const app = createApp(PermissionsView);
  app.use(pinia);
  app.config.globalProperties.i18n = i18n;

  for (const component of CommonComponents) {
    app.component(component.name, component.component);
  }

  const menuStore = useMenuStore(pinia);
  await menuStore.init();
  applyDocumentTheme(menuStore.theme);

  const permissionsStore = usePermissionsStore(pinia);
  await permissionsStore.init();

  app.mount("#app");

  try {
    document.title = i18n.extShortName;
  } catch (e) {
    console.error(e);
  }
}

if (typeof document !== "undefined" && document.getElementById("app")) {
  void init();
}
