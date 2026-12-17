import { createApp } from "vue";
import { createPinia } from "pinia";

import PermissionsView from "./components/Permissions.vue";
import CommonComponents from "./components/common/index";

import { loadI18nMessages } from "./store/i18n";
import { usePermissionsStore } from "./store/Permissions";

async function init() {
  const i18n = await loadI18nMessages();
  const pinia = createPinia();

  const app = createApp(PermissionsView);
  app.use(pinia);
  app.config.globalProperties.i18n = i18n;

  for (const component of CommonComponents) {
    app.component(component.name, component.component);
  }

  const permissionsStore = usePermissionsStore(pinia);
  await permissionsStore.init();

  app.mount("#permissions");

  try {
    document.title = i18n.extName;
  } catch (e) {
    console.error(e);
  }
}

init();
