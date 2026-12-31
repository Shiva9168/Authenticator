<template>
  <div
    id="info"
    ref="infoContainer"
    role="dialog"
    aria-modal="true"
    :aria-label="pageTitle"
    v-bind:style="{
      '--origin-x': originX,
      '--origin-y': originY,
    }"
  >
    <div
      class="subpage-header"
      v-if="
        info !== 'EnterPasswordPage' &&
        (info !== 'LoadingPage' || !!previousInfo)
      "
    >
      <button
        type="button"
        id="infoClose"
        class="back-btn"
        :disabled="info === 'LoadingPage'"
        :aria-label="i18n.back"
        v-on:click="hideInfo()"
      >
        <IconArrowLeft />
        <span>{{ pageTitle }}</span>
      </button>
    </div>
    <div id="infoContent" ref="infoContent">
      <div class="info-content-inner" data-elastic-target>
        <component v-if="info" v-bind:is="info"></component>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";

import IconArrowLeft from "../../../svg/arrow-left.svg";

import AddAccountPage from "./AddAccountPage.vue";
import AddMethodPage from "./AddMethodPage.vue";
import SetPasswordPage from "./SetPasswordPage.vue";
import EnterPasswordPage from "./EnterPasswordPage.vue";
import BackupPage from "./BackupPage.vue";
import DropboxPage from "./DropboxPage.vue";
import DrivePage from "./DrivePage.vue";
import OneDrivePage from "./OneDrivePage.vue";
import PreferencesPage from "./PreferencesPage.vue";
import AdvisorPage from "./AdvisorPage.vue";
import LoadingPage from "./LoadingPage.vue";

import { useCurrentViewStore } from "../../store/CurrentView";
import { useStyleStore } from "../../store/Style";
import { attachElasticScroll } from "../../utils";
import {
  FocusTrapController,
  useFocusTrap,
} from "../../composables/useFocusTrap";

export default defineComponent({
  data() {
    return {
      detachElasticScroll: null as (() => void) | null,
      focusTrap: null as FocusTrapController | null,
    };
  },
  computed: {
    info(): string {
      return useCurrentViewStore().info;
    },
    previousInfo(): string {
      return useCurrentViewStore().previousInfo;
    },
    originX(): string {
      return useStyleStore().style.originX;
    },
    originY(): string {
      return useStyleStore().style.originY;
    },
    isOpen(): boolean {
      const style = useStyleStore().style;
      return Boolean(style.fadein || style.show);
    },
    pageTitle(): string {
      const target =
        this.info === "LoadingPage" && this.previousInfo
          ? this.previousInfo
          : this.info;
      switch (target) {
        case "AddMethodPage":
          return this.i18n.add_code;
        case "AddAccountPage":
          return useCurrentViewStore().editingEntryHash
            ? this.i18n.edit || "Edit"
            : this.i18n.add_code;
        case "SetPasswordPage":
          return this.i18n.security;
        case "PreferencesPage":
          return this.i18n.resize_popup_page;
        case "AdvisorPage":
          return this.i18n.advisor;
        case "BackupPage":
          return this.i18n.backup;
        case "DrivePage":
          return "Google Drive";
        case "DropboxPage":
          return "Dropbox";
        case "OneDrivePage":
          return "OneDrive";
        default:
          return this.i18n.back;
      }
    },
  },
  methods: {
    hideInfo() {
      useCurrentViewStore().setEditingEntryHash("");
      useStyleStore().hideInfo();
    },
    bindElastic() {
      this.detachElasticScroll?.();
      this.detachElasticScroll = null;
      const el = document.getElementById("infoContent");
      if (el) {
        this.detachElasticScroll = attachElasticScroll(el);
      }
    },
  },
  watch: {
    info() {
      this.$nextTick(() => this.bindElastic());
    },
    isOpen(open: boolean) {
      if (open) {
        this.$nextTick(() => {
          const el = this.$refs.infoContainer as HTMLElement | undefined;
          if (el) {
            this.focusTrap?.activate(el);
          }
        });
      } else {
        this.focusTrap?.deactivate();
      }
    },
  },
  mounted() {
    this.focusTrap = useFocusTrap(() => {
      if (this.info !== "EnterPasswordPage" && this.info !== "LoadingPage") {
        this.hideInfo();
      }
    });
    this.bindElastic();
    if (this.isOpen) {
      const el = this.$refs.infoContainer as HTMLElement | undefined;
      if (el) {
        this.focusTrap.activate(el);
      }
    }
  },
  beforeUnmount() {
    this.focusTrap?.deactivate();
    this.detachElasticScroll?.();
  },
  components: {
    IconArrowLeft,
    AddAccountPage,
    AddMethodPage,
    SetPasswordPage,
    EnterPasswordPage,
    BackupPage,
    DropboxPage,
    DrivePage,
    OneDrivePage,
    PreferencesPage,
    AdvisorPage,
    LoadingPage,
  },
});
</script>
