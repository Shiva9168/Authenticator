import "mocha";
import { expect } from "chai";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import MainBody from "../../../components/Popup/MainBody.vue";
import { useAccountsStore } from "../../../store/Accounts";
import { loadI18nMessages } from "../../../store/i18n";
import { OTPEntry, OTPType } from "../../../models/otp";

mocha.setup("bdd");

describe("MainBody", () => {
  let i18n: { [key: string]: string };
  let pinia: ReturnType<typeof createPinia>;

  before(async () => {
    i18n = await loadI18nMessages();
  });

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    const accountsStore = useAccountsStore();
    accountsStore.initComplete = true;
    accountsStore.entries = [
      new OTPEntry({
        type: OTPType.totp,
        index: 0,
        issuer: "GitHub",
        account: "alice@example.com",
        encrypted: false,
        secret: "JBSWY3DPEHPK3PXP",
        hash: "hash-github",
      }),
      new OTPEntry({
        type: OTPType.totp,
        index: 1,
        issuer: "AWS",
        account: "ops@example.com",
        encrypted: false,
        secret: "JBSWY3DPEHPK3PXP",
        hash: "hash-aws",
      }),
    ];
  });

  const mountBody = (isScrolled = false) =>
    mount(MainBody, {
      props: { isScrolled },
      global: {
        plugins: [pinia],
        mocks: { i18n },
      },
    });

  it("toggles sticky subheader scrolled class from isScrolled prop", async () => {
    const wrapper = mountBody(false);
    expect(wrapper.find(".sticky-subheader").classes()).to.not.include(
      "scrolled"
    );

    await wrapper.setProps({ isScrolled: true });
    expect(wrapper.find(".sticky-subheader").classes()).to.include("scrolled");
  });

  it("filters entries via search input and clears on Escape", async () => {
    const wrapper = mountBody();
    const input = wrapper.find("#searchInput");
    await input.setValue("github");

    const entries = wrapper.findAll(".entry");
    expect(entries).to.have.lengthOf(2);
    expect(entries[0].classes()).to.not.include("is-not-searched");
    expect(entries[1].classes()).to.include("is-not-searched");

    await input.trigger("keydown.escape");
    expect((input.element as HTMLInputElement).value).to.equal("");
    expect(wrapper.findAll(".entry")[1].classes()).to.not.include(
      "is-not-searched"
    );
  });
});
