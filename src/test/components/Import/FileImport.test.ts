import "mocha";
import { expect } from "chai";
import type { Component } from "vue";
import { mount } from "@vue/test-utils";
import CommonComponents from "../../../components/common/index";
import FileImport from "../../../components/Import/FileImport.vue";
import { Encryption } from "../../../models/encryption";
import { loadI18nMessages } from "../../../store/i18n";

mocha.setup("bdd");

describe("FileImport", () => {
  let i18n: { [key: string]: string };

  const commonComponentsMap: Record<string, Component> = {};
  for (const component of CommonComponents) {
    commonComponentsMap[component.name] = component.component;
  }

  before(async () => {
    i18n = await loadI18nMessages();
  });

  const mountImport = () =>
    mount(FileImport, {
      global: {
        components: commonComponentsMap,
        mocks: {
          i18n,
          $encryption: new Encryption("", ""),
        },
      },
    });

  it("prompts for passphrase via Promise resolver and cancels cleanly", async () => {
    const wrapper = mountImport();
    const vm = (wrapper.vm as unknown) as {
      getOldPassphrase: () => Promise<string | null>;
      getFilePassphrase: boolean;
      importFilePassphrase: string;
    };

    const passphrasePromise = vm.getOldPassphrase();
    await wrapper.vm.$nextTick();

    expect(vm.getFilePassphrase).to.equal(true);
    expect(wrapper.find(".import_file_passphrase").exists()).to.equal(true);

    await wrapper
      .find(".import_file_passphrase .import-status-close")
      .trigger("click");
    const result = await passphrasePromise;
    expect(result).to.equal(null);
    expect(vm.getFilePassphrase).to.equal(false);
    expect(vm.importFilePassphrase).to.equal("");
  });

  it("resolves entered passphrase when OK is clicked", async () => {
    const wrapper = mountImport();
    const vm = (wrapper.vm as unknown) as {
      getOldPassphrase: () => Promise<string | null>;
    };

    const passphrasePromise = vm.getOldPassphrase();
    await wrapper.vm.$nextTick();

    await wrapper
      .find(".import_file_passphrase input")
      .setValue("my-vault-pass");
    await wrapper
      .find(".import_file_passphrase button.button-primary")
      .trigger("click");

    const result = await passphrasePromise;
    expect(result).to.equal("my-vault-pass");
  });
});
