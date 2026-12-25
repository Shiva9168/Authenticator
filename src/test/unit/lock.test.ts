import { expect } from "chai";
import { createPinia, setActivePinia } from "pinia";
import { Encryption } from "../../models/encryption";
import { useAccountsStore } from "../../store/Accounts";

describe("Vault Lock Security Boundary", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("reports locked when passphrase is required and no key is active, and clears all secrets on lockVault()", () => {
    const store = useAccountsStore();
    store.shouldShowPassphrase = true;
    store.defaultEncryption = "";
    expect(store.isLocked).to.equal(true);

    // Simulate unlocked state with cached key and entries
    store.defaultEncryption = "key-1";
    store.shouldShowPassphrase = false;
    store.encryption.set("key-1", new Encryption("hash-1", "key-1"));
    store.entries = [
      { hash: "e1", secret: "JBSWY3DPEHPK3PXP" } as OTPEntryInterface,
    ];
    store.exportData = { e1: { secret: "JBSWY3DPEHPK3PXP" } };
    store.exportEncData = { e1: {} as OTPStorage };
    expect(store.isLocked).to.equal(false);

    // Lock the vault
    store.lockVault();
    expect(store.isLocked).to.equal(true);
    expect(store.entries).to.have.lengthOf(0);
    expect(store.encryption.size).to.equal(0);
    expect(store.defaultEncryption).to.equal("");
    expect(store.exportData).to.deep.equal({});
    expect(store.exportEncData).to.deep.equal({});
  });

  it("pins by entry hash regardless of stale index and reorders within pinned/unpinned groups", () => {
    const store = useAccountsStore();
    const a = { hash: "a", index: 5, pinned: true } as OTPEntryInterface;
    const b = { hash: "b", index: 9, pinned: false } as OTPEntryInterface;
    const c = { hash: "c", index: 12, pinned: false } as OTPEntryInterface;
    store.entries = [b, a, c];

    // sortedEntries is [a (pinned), b (unpinned), c (unpinned)]
    store.moveSortedEntry({ from: 2, to: 1 });
    expect(store.entries.map((e) => e.hash)).to.deep.equal(["a", "c", "b"]);
    expect(store.entries.map((e) => e.index)).to.deep.equal([0, 1, 2]);

    // Cross-group drag between pinned (0) and unpinned (1) is ignored
    store.moveSortedEntry({ from: 1, to: 0 });
    expect(store.entries.map((e) => e.hash)).to.deep.equal(["a", "c", "b"]);

    // pinEntry matches by hash even when entry.index doesn't match array index
    b.index = 99;
    store.pinEntry(b);
    expect(b.pinned).to.equal(true);
  });
});
