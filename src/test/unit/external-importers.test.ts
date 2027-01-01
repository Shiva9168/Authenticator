import { expect } from "chai";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import {
  decrypt2FasBackup,
  decryptAegisVault,
  detectExternalBackupFormat,
  parse2FasPlaintext,
  parseAegisPlaintext,
  parseBitwardenJson,
} from "../../models/external-importers";

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

async function buildEncryptedAegisVault(
  dbObject: unknown,
  password: string
): Promise<Record<string, unknown>> {
  const masterKeyBytes = crypto.getRandomValues(new Uint8Array(32));
  const masterKey = await crypto.subtle.importKey(
    "raw",
    masterKeyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const dbNonce = crypto.getRandomValues(new Uint8Array(12));
  const dbEncrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: dbNonce },
      masterKey,
      encoder.encode(JSON.stringify(dbObject))
    )
  );
  const dbCt = dbEncrypted.slice(0, dbEncrypted.length - 16);
  const dbTag = dbEncrypted.slice(dbEncrypted.length - 16);

  const salt = crypto.getRandomValues(new Uint8Array(32));
  const n = 1024;
  const r = 8;
  const p = 1;
  const kekBytes = await scryptAsync(encoder.encode(password), salt, {
    N: n,
    r,
    p,
    dkLen: 32,
  });
  const kek = await crypto.subtle.importKey(
    "raw",
    kekBytes as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const keyNonce = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: keyNonce },
      kek,
      masterKeyBytes
    )
  );
  const keyCt = wrapped.slice(0, wrapped.length - 16);
  const keyTag = wrapped.slice(wrapped.length - 16);

  return {
    version: 1,
    header: {
      slots: [
        {
          type: 1,
          uuid: "slot-1",
          key: toHex(keyCt),
          key_params: { nonce: toHex(keyNonce), tag: toHex(keyTag) },
          n,
          r,
          p,
          salt: toHex(salt),
        },
      ],
      params: { nonce: toHex(dbNonce), tag: toHex(dbTag) },
    },
    db: toBase64(dbCt),
  };
}

async function buildEncrypted2Fas(
  services: unknown[],
  groups: unknown[],
  password: string,
  saltLength: number
): Promise<Record<string, unknown>> {
  const salt = crypto.getRandomValues(new Uint8Array(saltLength));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 10000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      aesKey,
      encoder.encode(JSON.stringify(services))
    )
  );
  return {
    schemaVersion: 4,
    groups,
    servicesEncrypted: `${toBase64(ct)}:${toBase64(salt)}:${toBase64(iv)}`,
  };
}

describe("external-importers", () => {
  describe("detectExternalBackupFormat", () => {
    it("detects Aegis plain and encrypted vaults", () => {
      expect(
        detectExternalBackupFormat({
          version: 1,
          header: { slots: null, params: null },
          db: { entries: [] },
        })
      ).to.deep.equal({ format: "aegis", encrypted: false });

      expect(
        detectExternalBackupFormat({
          version: 1,
          header: { slots: [], params: {} },
          db: "base64==",
        })
      ).to.deep.equal({ format: "aegis", encrypted: true });
    });

    it("detects 2FAS plain and encrypted backups", () => {
      expect(
        detectExternalBackupFormat({
          schemaVersion: 4,
          services: [],
        })
      ).to.deep.equal({ format: "twofas", encrypted: false });

      expect(
        detectExternalBackupFormat({
          servicesEncrypted: "a:b:c",
        })
      ).to.deep.equal({ format: "twofas", encrypted: true });
    });

    it("detects Bitwarden plain and encrypted JSON (with or without items)", () => {
      expect(
        detectExternalBackupFormat({ encrypted: false, items: [] })
      ).to.deep.equal({ format: "bitwarden", encrypted: false });

      expect(
        detectExternalBackupFormat({ encrypted: true, items: [] })
      ).to.deep.equal({ format: "bitwarden", encrypted: true });

      expect(
        detectExternalBackupFormat({
          encrypted: true,
          passwordProtected: true,
          encKeyValidation_DO_NOT_EDIT: "2.abc|def|ghi",
          data: "2.payload",
        })
      ).to.deep.equal({ format: "bitwarden", encrypted: true });
    });

    it("detects Ente Auth encrypted JSON", () => {
      expect(
        detectExternalBackupFormat({
          version: 1,
          kdfParams: { memLimit: 65536, opsLimit: 1, salt: "AAAA" },
          encryptedData: "AAAA",
          encryptionNonce: "BBBB",
        })
      ).to.deep.equal({ format: "ente", encrypted: true });
    });

    it("returns null for AuthCycle backups", () => {
      expect(
        detectExternalBackupFormat({
          "uuid-1": {
            dataType: "OTPStorage",
            secret: "JBSWY3DPEHPK3PXP",
          },
        })
      ).to.equal(null);
    });
  });

  describe("Aegis", () => {
    const sampleDb = {
      groups: [{ uuid: "g1", name: "Work" }],
      entries: [
        {
          type: "totp",
          name: "alice@example.com",
          issuer: "GitHub",
          note: "x".repeat(150),
          favorite: true,
          groups: ["g1"],
          info: {
            secret: "JBSWY3DPEHPK3PXP",
            algo: "SHA256",
            digits: 6,
            period: 30,
          },
        },
      ],
    };

    it("parses plaintext vault with group mapping and 120-char note cap", async () => {
      const result = await parseAegisPlaintext({
        version: 1,
        header: { slots: null, params: null },
        db: sampleDb,
      });
      const entries = Object.values(result);
      expect(entries).to.have.lengthOf(1);
      expect(entries[0].issuer).to.equal("GitHub");
      expect(entries[0].account).to.equal("alice@example.com");
      expect(entries[0].algorithm).to.equal("SHA256");
      expect(entries[0].group).to.equal("Work");
      expect(entries[0].pinned).to.equal(true);
      expect(entries[0].note).to.have.lengthOf(120);
    });

    it("decrypts encrypted vault and rejects wrong password", async () => {
      const vault = await buildEncryptedAegisVault(sampleDb, "correct-horse");
      const result = await decryptAegisVault(vault, "correct-horse");
      const entries = Object.values(result);
      expect(entries).to.have.lengthOf(1);
      expect(entries[0].secret).to.equal("JBSWY3DPEHPK3PXP");

      let threw = false;
      try {
        await decryptAegisVault(vault, "wrong-password");
      } catch {
        threw = true;
      }
      expect(threw).to.equal(true);
    });
  });

  describe("2FAS", () => {
    const groups = [{ id: "grp-1", name: "Personal" }];
    const services = [
      {
        name: "Discord",
        secret: "JBSWY3DPEHPK3PXP",
        groupId: "grp-1",
        otp: {
          account: "player@example.com",
          issuer: "Discord",
          digits: 6,
          tokenType: "TOTP",
          algorithm: "SHA1",
          period: 30,
        },
      },
    ];

    it("parses plaintext backup and maps groupId", async () => {
      const result = await parse2FasPlaintext({
        schemaVersion: 4,
        groups,
        services,
      });
      const entries = Object.values(result);
      expect(entries).to.have.lengthOf(1);
      expect(entries[0].issuer).to.equal("Discord");
      expect(entries[0].account).to.equal("player@example.com");
      expect(entries[0].group).to.equal("Personal");
    });

    it("decrypts 32-byte (iOS) and 256-byte (Android) salt payloads", async () => {
      for (const saltLen of [32, 256]) {
        const backup = await buildEncrypted2Fas(
          services,
          groups,
          "twofas-pass",
          saltLen
        );
        const result = await decrypt2FasBackup(backup, "twofas-pass");
        const entries = Object.values(result);
        expect(entries).to.have.lengthOf(1);
        expect(entries[0].group).to.equal("Personal");
      }

      const backup = await buildEncrypted2Fas(services, groups, "real", 32);
      let threw = false;
      try {
        await decrypt2FasBackup(backup, "fake");
      } catch {
        threw = true;
      }
      expect(threw).to.equal(true);
    });
  });

  describe("Bitwarden", () => {
    it("parses otpauth URI and bare Base32 TOTP items with folder mapping", async () => {
      const result = await parseBitwardenJson({
        encrypted: false,
        folders: [{ id: "f1", name: "Cloud" }],
        items: [
          {
            type: 1,
            name: "AWS",
            folderId: "f1",
            notes: "n".repeat(140),
            login: {
              username: "ops@example.com",
              totp: "JBSWY3DPEHPK3PXP",
            },
          },
          {
            type: 1,
            name: "FallbackName",
            login: {
              username: "user@example.com",
              totp:
                "otpauth://totp/GitLab:user@example.com?secret=NB2W45DFOIZA&issuer=GitLab&algorithm=SHA512&digits=8",
            },
          },
          {
            type: 2, // secure note, ignored
            name: "Note",
            notes: "not a login",
          },
        ],
      });
      const entries = Object.values(result);
      expect(entries).to.have.lengthOf(2);
      const aws = entries.find((e) => e.issuer === "AWS")!;
      expect(aws.group).to.equal("Cloud");
      expect(aws.note).to.have.lengthOf(120);
      const gitlab = entries.find((e) => e.issuer === "GitLab")!;
      expect(gitlab.algorithm).to.equal("SHA512");
      expect(gitlab.digits).to.equal(8);
    });

    it("rejects encrypted Bitwarden JSON exports", async () => {
      let threw = false;
      try {
        await parseBitwardenJson({ encrypted: true, items: [] });
      } catch {
        threw = true;
      }
      expect(threw).to.equal(true);
    });
  });
});
