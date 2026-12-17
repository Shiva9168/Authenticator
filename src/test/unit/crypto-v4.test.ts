import { expect } from "chai";
import {
  decryptV4,
  deriveAesGcmKey,
  encryptV4,
  isV4Envelope,
} from "../../models/crypto-v4";
import { Encryption } from "../../models/encryption";

describe("crypto-v4 & Encryption", () => {
  it("derives an AES-256-GCM key and round-trips plaintext", async () => {
    const key = await deriveAesGcmKey("my-argon2-hash", "key-uuid-1");
    const plaintext = JSON.stringify({
      hash: "entry-1",
      secret: "JBSWY3DPEHPK3PXP",
      account: "user@example.com",
    });

    const encrypted = await encryptV4(plaintext, key);
    expect(isV4Envelope(encrypted)).to.equal(true);

    const decrypted = await decryptV4(encrypted, key);
    expect(decrypted).to.equal(plaintext);
  });

  it("rejects decryption with a wrong key or tampered ciphertext", async () => {
    const key1 = await deriveAesGcmKey("hash-one", "key-uuid-1");
    const key2 = await deriveAesGcmKey("hash-two", "key-uuid-1");

    const encrypted = await encryptV4("secret-payload", key1);
    expect(await decryptV4(encrypted, key2)).to.equal(null);

    const parsed = JSON.parse(encrypted);
    parsed.ct = "AAAA" + parsed.ct.slice(4);
    expect(await decryptV4(JSON.stringify(parsed), key1)).to.equal(null);
  });

  it("encrypts and decrypts v4 entries via Encryption", async () => {
    const enc = new Encryption("test-passphrase-hash", "key-123");
    const payload: RawOTPStorage = {
      dataType: "OTPStorage",
      encrypted: false,
      hash: "abc-123",
      index: 0,
      secret: "JBSWY3DPEHPK3PXP",
      type: "totp",
      account: "alice@example.com",
      issuer: "Example",
    };

    const v4Ciphertext = await enc.getEncryptedString(JSON.stringify(payload));
    expect(isV4Envelope(v4Ciphertext)).to.equal(true);

    const fakeEntryV4 = ({
      encData: v4Ciphertext,
      hash: "abc-123",
    } as unknown) as OTPEntryInterface;
    const decryptedV4 = await enc.decryptEncSecret(fakeEntryV4);
    expect(decryptedV4).to.deep.equal(payload);
  });
});
