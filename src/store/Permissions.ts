import { defineStore } from "pinia";
import { Permission } from "../models/permission";
import { UserSettings } from "../models/settings";

const permissionsList: Permission[] = [
  {
    id: "activeTab",
    description: chrome.i18n.getMessage("permission_active_tab"),
    revocable: false,
  },
  {
    id: "storage",
    description: chrome.i18n.getMessage("permission_storage"),
    revocable: false,
  },
  {
    id: "identity",
    description: chrome.i18n.getMessage("permission_identity"),
    revocable: false,
  },
  {
    id: "alarms",
    description: chrome.i18n.getMessage("permission_alarms"),
    revocable: false,
  },
  {
    id: "scripting",
    description: chrome.i18n.getMessage("permission_scripting"),
    revocable: false,
  },
  {
    id: "clipboardWrite",
    description: chrome.i18n.getMessage("permission_clipboard_write"),
    revocable: true,
  },
  {
    id: "contextMenus",
    description: chrome.i18n.getMessage("permission_context_menus"),
    revocable: true,
  },
  {
    id: "https://www.google.com/*",
    description: chrome.i18n.getMessage("permission_sync_clock"),
    revocable: true,
  },
  {
    id: "https://*.dropboxapi.com/*",
    description: chrome.i18n.getMessage("permission_dropbox"),
    revocable: true,
    validation: [
      async () => {
        await UserSettings.updateItems();
        if (UserSettings.items.dropboxToken !== undefined) {
          return {
            valid: false,
            message: chrome.i18n.getMessage("permission_dropbox_cannot_revoke"),
          };
        }
        return { valid: true };
      },
    ],
  },
  {
    id: "https://www.googleapis.com/*",
    description: chrome.i18n.getMessage("permission_drive"),
    revocable: true,
    validation: [
      async () => {
        await UserSettings.updateItems();
        if (UserSettings.items.driveToken !== undefined) {
          return {
            valid: false,
            message: chrome.i18n.getMessage("permission_drive_cannot_revoke"),
          };
        }
        return { valid: true };
      },
    ],
  },
  {
    id: "https://accounts.google.com/*",
    description: chrome.i18n.getMessage("permission_drive"),
    revocable: true,
    validation: [
      async () => {
        await UserSettings.updateItems();
        if (UserSettings.items.driveToken !== undefined) {
          return {
            valid: false,
            message: chrome.i18n.getMessage("permission_drive_cannot_revoke"),
          };
        }
        return { valid: true };
      },
    ],
  },
  {
    id: "https://graph.microsoft.com/*",
    description: chrome.i18n.getMessage("permission_onedrive"),
    revocable: true,
    validation: [
      async () => {
        await UserSettings.updateItems();
        if (UserSettings.items.oneDriveToken !== undefined) {
          return {
            valid: false,
            message: chrome.i18n.getMessage(
              "permission_onedrive_cannot_revoke"
            ),
          };
        }
        return { valid: true };
      },
    ],
  },
  {
    id: "https://login.microsoftonline.com/*",
    description: chrome.i18n.getMessage("permission_onedrive"),
    revocable: true,
    validation: [
      async () => {
        await UserSettings.updateItems();
        if (UserSettings.items.oneDriveToken !== undefined) {
          return {
            valid: false,
            message: chrome.i18n.getMessage(
              "permission_onedrive_cannot_revoke"
            ),
          };
        }
        return { valid: true };
      },
    ],
  },
];

function getPermissionById(permissionId: string): Permission {
  const permissionObject = permissionsList.find((p) => p.id === permissionId);
  if (permissionObject === undefined) {
    return new Permission({
      id: permissionId,
      description: chrome.i18n.getMessage("permission_unknown_permission"),
      revocable: true,
    });
  }
  return permissionObject;
}

async function fetchPermissions(): Promise<Permission[]> {
  return new Promise((resolve) => {
    chrome.permissions.getAll((perms: chrome.permissions.Permissions) => {
      const list: Permission[] = [];
      for (const permissionId of perms.permissions ?? []) {
        list.push(getPermissionById(permissionId));
      }
      for (const permissionId of perms.origins ?? []) {
        list.push(getPermissionById(permissionId));
      }
      list.sort((a, b) =>
        a.revocable !== b.revocable ? (a.revocable ? 1 : -1) : 0
      );
      resolve(list);
    });
  });
}

async function removePermission(permissionId: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.permissions.getAll((perms: chrome.permissions.Permissions) => {
      for (const _permissionId of perms.permissions ?? []) {
        if (_permissionId === permissionId) {
          chrome.permissions.remove({ permissions: [permissionId] }, () =>
            resolve()
          );
          return;
        }
      }
      for (const _permissionId of perms.origins ?? []) {
        if (_permissionId === permissionId) {
          chrome.permissions.remove({ origins: [permissionId] }, () =>
            resolve()
          );
          return;
        }
      }
    });
    setTimeout(resolve, 100);
  });
}

export const usePermissionsStore = defineStore("permissions", {
  state: () => ({
    permissions: [] as Permission[],
  }),
  actions: {
    async init() {
      this.permissions = await fetchPermissions();
    },
    async revokePermission(permissionId: string) {
      const permissionObject = getPermissionById(permissionId);
      const validators = permissionObject.validation ?? [];
      const validationResults = (
        await Promise.all(validators.map((validator) => validator()))
      ).filter((result) => !result.valid);

      if (validationResults.length > 0) {
        const messages = await Promise.all(
          validationResults.map(async (result) => "• " + (await result).message)
        );
        alert(messages.join("\n"));
        return;
      }

      await removePermission(permissionId);
      this.permissions = await fetchPermissions();
    },
  },
});
