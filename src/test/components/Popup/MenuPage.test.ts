import "mocha";
import * as chai from "chai";
import { assert } from "chai";
import * as sinonChai from "sinon-chai";
import { mount, VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import { APP_LINKS } from "../../../config/links";
import { loadI18nMessages } from "../../../store/i18n";
import MenuPage from "../../../components/Popup/MenuPage.vue";
import { useMenuStore } from "../../../store/Menu";

import chrome from "sinon-chrome";

chai.should();
chai.use(sinonChai);
mocha.setup("bdd");

describe("MenuPage", () => {
  let i18n: { [key: string]: string };
  let pinia: ReturnType<typeof createPinia>;
  let wrapper: VueWrapper;

  before(async () => {
    i18n = await loadI18nMessages();
    global.chrome.tabs.create = chrome.tabs.create;
    global.chrome.storage.managed.get = chrome.storage.managed.get;
  });

  const mountMenu = () =>
    mount(MenuPage, {
      global: {
        plugins: [pinia],
        mocks: { i18n },
      },
    });

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    useMenuStore().version = "1.2.3";
    wrapper = mountMenu();
  });

  const clickMenuPageButtonByTitle = async (
    menuWrapper: VueWrapper,
    title: string
  ) => menuWrapper.find(`*[title='${title}']`).trigger("click");

  describe("feedback button", () => {
    it("should open the configured issues URL when the feedback button is clicked", async () => {
      await clickMenuPageButtonByTitle(wrapper, "Feedback");
      assert.ok(
        chrome.tabs.create.withArgs({ url: APP_LINKS.issues }).calledOnce,
        "Tab create should be called with APP_LINKS.issues"
      );
    });

    describe("feedbackURL is set", () => {
      beforeEach(async () => {
        chrome.storage.managed.get.yieldsAsync({
          feedbackURL: "https://authenticator.cc",
        });

        await useMenuStore().init();
        wrapper = mountMenu();
      });

      it("should open a new tab to the page specified in ManagedStorage", async () => {
        await clickMenuPageButtonByTitle(wrapper, "Feedback");
        assert.ok(
          chrome.tabs.create.withArgs({ url: "https://authenticator.cc" })
            .called,
          "Tab create should be called with the feedback URL"
        );
      });
    });
  });

  describe("extension version", () => {
    it("should be displayed", () => {
      assert.equal(wrapper.find("#version").text(), "Version 1.2.3");
    });
  });

  describe("keyboard accessibility", () => {
    it("renders action rows as native button elements", () => {
      const buttons = wrapper.findAll("button.menu-row");
      assert.isAtLeast(buttons.length, 6);
      assert.equal(buttons[0].attributes("type"), "button");
    });
  });
});
