import "mocha";
import * as chai from "chai";
import { expect } from "chai";
import * as sinon from "sinon";
import * as sinonChai from "sinon-chai";

import type { Component } from "vue";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import CommonComponents from "../../../components/common/index";

import EnterPasswordPage from "../../../components/Popup/EnterPasswordPage.vue";
import { useAccountsStore } from "../../../store/Accounts";
import { loadI18nMessages } from "../../../store/i18n";

chai.should();
chai.use(sinonChai);
mocha.setup("bdd");

describe("EnterPasswordPage", () => {
  let i18n: { [key: string]: string };
  let pinia: ReturnType<typeof createPinia>;
  let applyPassphraseStub: sinon.SinonSpy;

  const commonComponentsMap: Record<string, Component> = {};
  for (const component of CommonComponents) {
    commonComponentsMap[component.name] = component.component;
  }

  before(async () => {
    i18n = await loadI18nMessages();
  });

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    const accountsStore = useAccountsStore();
    applyPassphraseStub = sinon
      .stub(accountsStore, "applyPassphrase")
      .resolves();
  });

  const mountPage = (attachTo?: HTMLElement) =>
    mount(EnterPasswordPage, {
      attachTo,
      global: {
        plugins: [pinia],
        components: commonComponentsMap,
        mocks: { i18n },
      },
    });

  it("should apply password when button is clicked", async () => {
    const wrapper = mountPage();
    const passwordInput = wrapper.find("input");
    const passwordButton = wrapper.find("button.button-primary");

    await passwordInput.setValue("somePassword");
    await passwordButton.trigger("click");
    applyPassphraseStub.should.have.been.calledWith("somePassword");
  });

  it("should apply password when enter is pressed", async () => {
    const wrapper = mountPage();
    const passwordInput = wrapper.find("input");

    await passwordInput.setValue("anotherPassword");
    await passwordInput.trigger("keyup.enter");
    applyPassphraseStub.should.have.been.calledWith("anotherPassword");
  });

  it("should autofocus password input", () => {
    const wrapper = mountPage(document.body);
    const passwordInput = wrapper.find("input");

    passwordInput.element.should.eq(document.activeElement);
    wrapper.unmount();
  });

  it("should not show incorrect password message", () => {
    const wrapper = mountPage(document.body);
    const errorText = wrapper.find("label.warning");

    errorText.isVisible().should.be.false;
    wrapper.unmount();
  });

  it("should toggle password visibility via eye button", async () => {
    const wrapper = mountPage();
    const passwordInput = wrapper.find("input");
    const toggleBtn = wrapper.find("button.password-toggle-btn");

    expect(passwordInput.attributes("type")).to.equal("password");
    await toggleBtn.trigger("click");
    expect(passwordInput.attributes("type")).to.equal("text");
    await toggleBtn.trigger("click");
    expect(passwordInput.attributes("type")).to.equal("password");
  });

  context("Incorrect password was entered", () => {
    it("should show incorrect password message", () => {
      useAccountsStore().wrongPassword = true;
      const wrapper = mountPage(document.body);
      const errorText = wrapper.find("label.warning");

      errorText.isVisible().should.be.true;
      wrapper.unmount();
    });
  });
});
