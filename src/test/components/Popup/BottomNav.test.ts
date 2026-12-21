import "mocha";
import * as chai from "chai";
import { expect } from "chai";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import BottomNav from "../../../components/Popup/BottomNav.vue";
import { useCurrentViewStore } from "../../../store/CurrentView";
import { loadI18nMessages } from "../../../store/i18n";

chai.should();
mocha.setup("bdd");

describe("BottomNav", () => {
  let i18n: { [key: string]: string };
  let pinia: ReturnType<typeof createPinia>;

  before(async () => {
    i18n = await loadI18nMessages();
  });

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
  });

  const mountNav = () =>
    mount(BottomNav, {
      global: {
        plugins: [pinia],
        mocks: { i18n },
      },
    });

  it("renders 3 navigation tabs without status badge dots", () => {
    const wrapper = mountNav();
    const items = wrapper.findAll(".nav-item");
    expect(items).to.have.lengthOf(3);
    expect(wrapper.findAll(".nav-badge")).to.have.lengthOf(0);
    expect(items[0].classes()).to.include("active");
  });

  it("switches active tab when clicking backup or settings", async () => {
    const wrapper = mountNav();
    const items = wrapper.findAll(".nav-item");

    await items[1].trigger("click");
    expect(useCurrentViewStore().activeTab).to.equal("backup");
    expect(items[1].classes()).to.include("active");

    await items[2].trigger("click");
    expect(useCurrentViewStore().activeTab).to.equal("settings");
    expect(items[2].classes()).to.include("active");
  });
});
