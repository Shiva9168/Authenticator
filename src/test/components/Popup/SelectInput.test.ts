import "mocha";
import { expect } from "chai";
import { mount } from "@vue/test-utils";
import { h } from "vue";

import SelectInput from "../../../components/common/SelectInput.vue";

mocha.setup("bdd");

describe("SelectInput", () => {
  const mountSelect = (modelValue = "dark") =>
    mount(SelectInput, {
      attachTo: document.body,
      props: {
        label: "Theme",
        modelValue,
      },
      slots: {
        default: [
          h("option", { value: "dark" }, "Dark"),
          h("option", { value: "normal" }, "Light"),
          h("option", { value: "auto" }, "System"),
        ],
      },
    });

  it("associates label for attribute with trigger button id", () => {
    const wrapper = mountSelect();
    const label = wrapper.find("label");
    const trigger = wrapper.find(".bw-select-trigger");
    expect(label.attributes("for")).to.equal(trigger.attributes("id"));
    wrapper.unmount();
  });

  it("supports ArrowDown/ArrowUp keyboard navigation and Escape to close", async () => {
    const wrapper = mountSelect("dark");
    const trigger = wrapper.find(".bw-select-trigger");

    await trigger.trigger("keydown", { key: "ArrowDown" });
    await wrapper.vm.$nextTick();

    const options = wrapper.findAll(".bw-select-option");
    expect(options).to.have.lengthOf(3);
    expect(options[0].classes()).to.include("active");

    await wrapper.find(".bw-select-menu").trigger("keydown", {
      key: "ArrowDown",
    });
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll(".bw-select-option")[1].classes()).to.include(
      "active"
    );

    await wrapper.find(".bw-select-menu").trigger("keydown", {
      key: "ArrowUp",
    });
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll(".bw-select-option")[0].classes()).to.include(
      "active"
    );

    await wrapper.find(".bw-select-menu").trigger("keydown", {
      key: "Escape",
    });
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".bw-select-menu").exists()).to.be.false;
    wrapper.unmount();
  });

  it("emits update:modelValue when selecting an option", async () => {
    const wrapper = mountSelect("dark");
    await wrapper.find(".bw-select-trigger").trigger("click");
    await wrapper.findAll(".bw-select-option")[1].trigger("click");

    expect(wrapper.emitted("update:modelValue")?.[0]).to.deep.equal(["normal"]);
    expect(wrapper.emitted("change")).to.have.lengthOf(1);
    wrapper.unmount();
  });

  it("emits numeric values when modelModifiers.number is true", async () => {
    const wrapper = mount(SelectInput, {
      attachTo: document.body,
      props: {
        label: "Algorithm",
        modelValue: 1,
        modelModifiers: { number: true },
      },
      slots: {
        default: [
          h("option", { value: 1 }, "SHA-1"),
          h("option", { value: 2 }, "SHA-256"),
          h("option", { value: 3 }, "SHA-512"),
        ],
      },
    });

    await wrapper.find(".bw-select-trigger").trigger("click");
    await wrapper.findAll(".bw-select-option")[2].trigger("click");

    expect(wrapper.emitted("update:modelValue")?.[0]).to.deep.equal([3]);
    expect(typeof wrapper.emitted("update:modelValue")?.[0][0]).to.equal(
      "number"
    );
    wrapper.unmount();
  });
});
