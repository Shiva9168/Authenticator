<template>
  <div id="permissions">
    <h1>{{ i18n.permissions }}</h1>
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
        <div class="permission-header">
          <h2>{{ permission.id }}</h2>
          <span v-if="!permission.revocable" class="permission-badge">
            {{ i18n.permission_required }}
          </span>
        </div>
        <p>{{ permission.description }}</p>
        <button
          type="button"
          :disabled="!permission.revocable"
          v-if="permission.revocable"
          v-on:click="revoke(permission.id)"
        >
          {{ i18n.permission_revoke }}
        </button>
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
