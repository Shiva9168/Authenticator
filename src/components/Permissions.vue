<template>
  <div id="permissions">
    <div class="perm-card">
      <header class="perm-head">
        <div class="perm-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path
              d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              d="m9 12 2 2 4-4"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </div>
        <h1>{{ i18n.permissions }}</h1>
      </header>
      <div class="permissions-toggle">
        <input
          type="checkbox"
          id="showRequiredPermission"
          v-model="showAllPermissions"
        />
        <label for="showRequiredPermission">{{
          i18n.permission_show_required_permissions
        }}</label>
      </div>
      <div class="permissions-list">
        <div
          class="permission-card"
          v-for="permission in permissions"
          :key="permission.id"
        >
          <div class="permission-text">
            <div class="permission-header">
              <h2>{{ permission.id }}</h2>
            </div>
            <p>{{ permission.description }}</p>
          </div>
          <div class="permission-action">
            <span v-if="!permission.revocable" class="permission-badge">
              {{ i18n.permission_required }}
            </span>
            <button type="button" v-else v-on:click="revoke(permission.id)">
              {{ i18n.permission_revoke }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent } from "vue";
import { Permission } from "../models/permission";
import { usePermissionsStore } from "../store/Permissions";

export default defineComponent({
  computed: {
    permissions: function () {
      const store = usePermissionsStore();
      return store.permissions.filter((permission: Permission) => {
        return this.showAllPermissions || permission.revocable;
      });
    },
  },
  data: function () {
    return {
      showAllPermissions: false,
    };
  },
  methods: {
    revoke(permissionId: string) {
      usePermissionsStore().revokePermission(permissionId);
    },
  },
});
</script>
