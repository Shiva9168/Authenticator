import "mocha";
import { expect } from "chai";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";

import EntryComponent from "../../../components/Popup/EntryComponent.vue";
import { CodeState, OTPEntry, OTPType } from "../../../models/otp";
import { useAccountsStore } from "../../../store/Accounts";
import { useMenuStore } from "../../../store/Menu";
import { loadI18nMessages } from "../../../store/i18n";

mocha.setup("bdd");

describe("EntryComponent", () => {
  let i18n: { [key: string]: string };
  let pinia: ReturnType<typeof createPinia>;

  before(async () => {
    i18n = await loadI18nMessages();
  });

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
  });

  const mountEntry = (entry: OTPEntry, props: Record<string, unknown> = {}) =>
    mount(EntryComponent, {
      props: {
        entry,
        tabindex: 0,
        ...props,
      },
      global: {
        plugins: [pinia],
        mocks: { i18n },
      },
    });

  it("formats 6-digit and 8-digit codes with a space and highlights expiring entries", () => {
    const accountsStore = useAccountsStore();
    accountsStore.second = 26; // 4s remaining on 30s period

    const totp6 = new OTPEntry({
      type: OTPType.totp,
      index: 0,
      issuer: "GitHub::github.com",
      account: "alice@example.com",
      encrypted: false,
      secret: "JBSWY3DPEHPK3PXP",
      hash: "h1",
    });
    totp6.code = "123456";

    const wrapper6 = mountEntry(totp6);
    expect(wrapper6.find(".issuer span").text()).to.equal("GitHub");
    expect(wrapper6.find(".odometer-code").attributes("aria-label")).to.equal(
      "123456"
    );
    expect(wrapper6.find(".code").classes()).to.include("timeout");
    expect(wrapper6.findAll(".odometer-space")).to.have.lengthOf(1);

    const totp8 = new OTPEntry({
      type: OTPType.totp,
      index: 1,
      issuer: "AWS",
      account: "ops",
      encrypted: false,
      secret: "JBSWY3DPEHPK3PXP",
      digits: 8,
      hash: "h2",
    });
    totp8.code = "12345678";
    accountsStore.second = 10; // 20s remaining -> not expiring

    const wrapper8 = mountEntry(totp8);
    expect(wrapper8.find(".code").classes()).to.not.include("timeout");
    expect(wrapper8.findAll(".odometer-space")).to.have.lengthOf(1);
  });

  it("marks encrypted and invalid entries as non-copyable and hides QR when exportDisabled or Steam", async () => {
    const encEntry = new OTPEntry({
      encrypted: true,
      keyId: "k1",
      encData: "{}",
      hash: "enc-1",
      index: 0,
    });
    encEntry.code = CodeState.Encrypted;
    const encWrapper = mountEntry(encEntry);
    expect(encWrapper.classes()).to.include("no-copy");
    expect(encWrapper.find(".code").text()).to.equal(i18n.encrypted);

    const steamEntry = new OTPEntry({
      type: OTPType.steam,
      index: 1,
      issuer: "Steam",
      account: "gamer",
      encrypted: false,
      secret: "JBSWY3DPEHPK3PXP",
      hash: "steam-1",
    });
    const steamWrapper = mountEntry(steamEntry);
    expect(steamWrapper.find(".showqr").exists()).to.equal(false);

    const menuStore = useMenuStore();
    menuStore.exportDisabled = true;
    const totpEntry = new OTPEntry({
      type: OTPType.totp,
      index: 2,
      issuer: "Cloudflare",
      account: "admin",
      encrypted: false,
      secret: "JBSWY3DPEHPK3PXP",
      hash: "cf-1",
    });
    const disabledWrapper = mountEntry(totpEntry);
    expect(disabledWrapper.find(".showqr").exists()).to.equal(false);
  });
});
