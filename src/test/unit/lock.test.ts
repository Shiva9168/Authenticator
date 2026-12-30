import { expect } from "chai";
import { createPinia, setActivePinia } from "pinia";
import { Encryption } from "../../models/encryption";
import { OTPEntry, OTPType } from "../../models/otp";
import { useAccountsStore } from "../../store/Accounts";
import {
  getMatchedEntriesHash,
  getSiteNameFromTab,
  matchesSearchQuery,
} from "../../utils";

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

  it("sorts pinned entries first and supports manual, az, and za modes without mutating entries", () => {
    const store = useAccountsStore();
    store.entries = [
      {
        hash: "1",
        issuer: "Zebra",
        account: "z",
        pinned: false,
      } as OTPEntryInterface,
      {
        hash: "2",
        issuer: "GitHub",
        account: "b",
        pinned: true,
      } as OTPEntryInterface,
      {
        hash: "3",
        issuer: "AWS",
        account: "a",
        pinned: false,
      } as OTPEntryInterface,
      {
        hash: "4",
        issuer: "Cloudflare",
        account: "c",
        pinned: true,
      } as OTPEntryInterface,
    ];

    expect(store.sortedEntries.map((e) => e.hash)).to.deep.equal([
      "2",
      "4",
      "1",
      "3",
    ]);

    store.sortMode = "az";
    expect(store.sortedEntries.map((e) => e.hash)).to.deep.equal([
      "4",
      "2",
      "3",
      "1",
    ]);

    store.sortMode = "za";
    expect(store.sortedEntries.map((e) => e.hash)).to.deep.equal([
      "2",
      "4",
      "1",
      "3",
    ]);

    store.sortMode = "manual";
    expect(store.entries.map((e) => e.hash)).to.deep.equal([
      "1",
      "2",
      "3",
      "4",
    ]);
  });

  it("hides queued delete entry immediately and restores it on undoDelete()", async () => {
    const store = useAccountsStore();
    const entry = {
      hash: "del-1",
      issuer: "Demo",
      account: "user",
      pinned: false,
      delete: async () => undefined,
    } as OTPEntryInterface;
    store.entries = [entry];

    await store.queueDelete(entry);
    expect(store.sortedEntries).to.have.lengthOf(0);
    expect(store.pendingDelete?.entry.hash).to.equal("del-1");

    store.undoDelete();
    expect(store.pendingDelete).to.equal(null);
    expect(store.sortedEntries).to.have.lengthOf(1);
    expect(store.sortedEntries[0].hash).to.equal("del-1");
  });

  it("matches multi-word search queries across issuer, account, group, and note", () => {
    const entry = {
      issuer: "AWS",
      account: "prod@company.com",
      group: "Infrastructure",
      note: "Root console break-glass",
    };
    expect(matchesSearchQuery(entry, "")).to.equal(true);
    expect(matchesSearchQuery(entry, "aws prod")).to.equal(true);
    expect(matchesSearchQuery(entry, "COMPANY aws")).to.equal(true);
    expect(matchesSearchQuery(entry, "infra break-glass")).to.equal(true);
    expect(matchesSearchQuery(entry, "aws dev")).to.equal(false);
  });

  it("tracks availableGroups, ungrouped entries, and resets groupFilter when last entry leaves a group", async () => {
    const store = useAccountsStore();
    const e1 = {
      hash: "g1",
      issuer: "GitHub",
      account: "dev",
      group: "Work",
      pinned: false,
    } as OTPEntryInterface;
    const e2 = {
      hash: "g2",
      issuer: "Bank",
      account: "me",
      group: "Finance",
      pinned: false,
    } as OTPEntryInterface;
    const e3 = {
      hash: "g3",
      issuer: "Steam",
      account: "player",
      pinned: false,
    } as OTPEntryInterface;
    store.entries = [e1, e2, e3];

    expect(store.availableGroups).to.deep.equal(["Finance", "Work"]);
    expect(store.hasUngroupedEntries).to.equal(true);

    store.setGroupFilter("Work");
    expect(store.groupFilter).to.equal("Work");

    // Simulate moving the only Work entry to Finance
    store.refreshExports = async () => undefined;
    await store.setEntryGroup(e1, "Finance");
    expect(e1.group).to.equal("Finance");
    expect(store.availableGroups).to.deep.equal(["Finance"]);
    expect(store.groupFilter).to.equal("");
  });

  it("preserves optional trimmed group, note, and icon on OTPEntry", () => {
    const entry = new OTPEntry({
      type: OTPType.totp,
      index: 0,
      issuer: "GitHub",
      account: "dev",
      encrypted: false,
      secret: "JBSWY3DPEHPK3PXP",
      group: "  Work  ",
      note: "  Primary dev account  ",
      icon: "code",
    });
    expect(entry.group).to.equal("Work");
    expect(entry.note).to.equal("Primary dev account");
    expect(entry.icon).to.equal("code");

    const blank = new OTPEntry({
      type: OTPType.totp,
      index: 1,
      issuer: "Demo",
      encrypted: false,
      secret: "JBSWY3DPEHPK3PXP",
      group: "   ",
      note: "",
      icon: "   ",
    });
    expect(blank.group).to.equal(undefined);
    expect(blank.note).to.equal(undefined);
    expect(blank.icon).to.equal(undefined);
  });

  it("reorders entries within a group via moveEntryInGroup and updates contiguous indices", () => {
    const store = useAccountsStore();
    const w1 = {
      hash: "w1",
      issuer: "Slack",
      group: "Work",
      pinned: false,
      index: 0,
    } as OTPEntryInterface;
    const p1 = {
      hash: "p1",
      issuer: "Steam",
      group: "Personal",
      pinned: false,
      index: 1,
    } as OTPEntryInterface;
    const w2 = {
      hash: "w2",
      issuer: "GitHub",
      group: "Work",
      pinned: false,
      index: 2,
    } as OTPEntryInterface;
    store.entries = [w1, p1, w2];

    store.moveEntryInGroup({ groupKey: "Work", from: 1, to: 0 });
    expect(store.entries.map((e) => e.hash)).to.deep.equal(["w2", "p1", "w1"]);
    expect(store.entries.map((e) => e.index)).to.deep.equal([0, 1, 2]);
  });

  it("moves entries across groups and supports renameGroup / deleteGroup", () => {
    const store = useAccountsStore();
    const a = {
      hash: "a",
      issuer: "GitHub",
      group: "Work",
      pinned: false,
      index: 0,
    } as OTPEntryInterface;
    const b = {
      hash: "b",
      issuer: "Slack",
      group: "Work",
      pinned: false,
      index: 1,
    } as OTPEntryInterface;
    const c = {
      hash: "c",
      issuer: "Steam",
      pinned: false,
      index: 2,
    } as OTPEntryInterface;
    store.entries = [a, b, c];
    store.collapsedGroups = ["Work"];
    store.groupFilter = "Work";

    expect(store.renameGroup("Work", "Job")).to.equal(true);
    expect(a.group).to.equal("Job");
    expect(b.group).to.equal("Job");
    expect(store.collapsedGroups).to.deep.equal(["Job"]);
    expect(store.groupFilter).to.equal("Job");

    store.moveEntryBetweenGroups({
      entryHash: "c",
      targetGroupKey: "Job",
      toIndex: 0,
    });
    expect(c.group).to.equal("Job");
    expect(store.entries.map((e) => e.index)).to.deep.equal([0, 1, 2]);

    expect(store.deleteGroup("Job")).to.equal(true);
    expect(store.availableGroups).to.deep.equal([]);
    expect(store.collapsedGroups).to.deep.equal([]);
    expect(store.groupFilter).to.equal("");
  });

  it("orders groups independently via groupOrder and restores group state on undoUngroup", async () => {
    const store = useAccountsStore();
    const w = {
      hash: "w1",
      issuer: "GitHub",
      group: "Work",
      pinned: false,
    } as OTPEntryInterface;
    const f = {
      hash: "f1",
      issuer: "Bank",
      group: "Finance",
      pinned: false,
    } as OTPEntryInterface;
    const p = {
      hash: "p1",
      issuer: "Mail",
      group: "Personal",
      pinned: false,
    } as OTPEntryInterface;
    store.entries = [w, f, p];

    // Default alphabetical when groupOrder is empty
    expect(store.availableGroups).to.deep.equal([
      "Finance",
      "Personal",
      "Work",
    ]);

    // Move Work up twice while entry sortMode is az
    store.sortMode = "az";
    expect(store.moveGroupOrder("Work", "up")).to.equal(true);
    expect(store.moveGroupOrder("Work", "up")).to.equal(true);
    expect(store.moveGroupOrder("Work", "up")).to.equal(false);
    expect(store.availableGroups).to.deep.equal([
      "Work",
      "Finance",
      "Personal",
    ]);
    expect(store.sortMode).to.equal("az");

    // Rename keeps position in groupOrder
    expect(store.renameGroup("Work", "Job")).to.equal(true);
    expect(store.availableGroups).to.deep.equal(["Job", "Finance", "Personal"]);

    // Queue ungroup moves entries safely to ungrouped and undo restores everything
    store.collapsedGroups = ["Job"];
    await store.queueUngroup("Job");
    expect(w.group).to.equal(undefined);
    expect(store.availableGroups).to.deep.equal(["Finance", "Personal"]);
    expect(store.pendingUngroup?.groupName).to.equal("Job");

    store.undoUngroup();
    expect(w.group).to.equal("Job");
    expect(store.availableGroups).to.deep.equal(["Job", "Finance", "Personal"]);
    expect(store.collapsedGroups).to.deep.equal(["Job"]);
    expect(store.pendingUngroup).to.equal(null);
  });

  it("matches autofill host strictly using getSiteNameFromTab and getMatchedEntriesHash", () => {
    const githubEntry = {
      hash: "gh-1",
      issuer: "GitHub",
      account: "dev@example.com",
    } as OTPEntryInterface;
    const githubTab = {
      title: "Sign in to GitHub",
      url: "https://github.com/login",
    } as chrome.tabs.Tab;
    const phishingTab = {
      title: "Free Gift Cards",
      url: "https://evil-example.test/claim",
    } as chrome.tabs.Tab;

    const ghMatches = getMatchedEntriesHash(getSiteNameFromTab(githubTab), [
      githubEntry,
    ]);
    const badMatches = getMatchedEntriesHash(getSiteNameFromTab(phishingTab), [
      githubEntry,
    ]);
    expect(ghMatches).to.deep.equal(["gh-1"]);
    expect(badMatches).to.deep.equal([]);
  });
});
