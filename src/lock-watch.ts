import { EntryStorage } from "./models/storage";

// Reload this extension page when the cached passphrase is cleared while a
// master password is still set, so an already-open import page cannot retain
// decrypted secrets or keys after manual lock or autolock.
export function reloadOnLock() {
  if (!chrome.storage?.session?.onChanged) {
    return;
  }
  chrome.storage.session.onChanged.addListener((changes) => {
    if (!("cachedPassphrase" in changes) || changes.cachedPassphrase.newValue) {
      return;
    }
    EntryStorage.hasEncryptionKey()
      .then((hasKey) => {
        if (hasKey) {
          location.reload();
        }
      })
      .catch((error) => console.error(error));
  });
}
