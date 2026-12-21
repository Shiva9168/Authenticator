import { createApp } from "vue";
import { createPinia } from "pinia";

import PermissionsView from "./components/Permissions.vue";
import CommonComponents from "./components/common/index";

import { loadI18nMessages } from "./store/i18n";
import { useMenuStore } from "./store/Menu";
import { usePermissionsStore } from "./store/Permissions";

function applyDocumentTheme(theme: string) {
  const systemDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const resolved =
    theme === "auto"
      ? systemDark
        ? "dark"
        : "normal"
      : theme === "dark" ||
        theme === "graphite" ||
        theme === "normal" ||
        theme === "accessibility"
      ? theme
      : theme === "darknp"
      ? "graphite"
      : "dark";

  const root = document.documentElement;
  root.classList.remove(
    "theme-dark",
    "theme-graphite",
    "theme-normal",
    "theme-accessibility"
  );
  root.classList.add(`theme-${resolved}`);
}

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
    document.title = i18n.extName;
  } catch (e) {
    console.error(e);
  }
}

init();
