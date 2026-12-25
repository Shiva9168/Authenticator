import { expect } from "chai";
import { hashArgon2id, verifyArgon2id } from "../../argon-worker";
import { argon2idAsync } from "@noble/hashes/argon2.js";

describe("Argon2id Worker KDF & Parameter Pinning", function () {
  this.timeout(15000);
  it("hashes and verifies with current m=19456,t=2,p=1 parameters", async () => {
    const encoded = await hashArgon2id("correct-horse", "a1b2c3d4e5f6a7b8");
    expect(encoded).to.match(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verifyArgon2id(encoded, "correct-horse")).to.equal(true);
    expect(await verifyArgon2id(encoded, "wrong-password")).to.equal(false);
  });

  it("verifies legacy m=16384,t=1,p=1 Argon2id hashes", async () => {
    const salt = new TextEncoder().encode("legacy-salt-1234");
    const derived = await argon2idAsync("legacy-pass", salt, {
      t: 1,
      m: 16384,
      p: 1,
      dkLen: 32,
    });
    const toB64 = (b: Uint8Array) =>
      Buffer.from(b).toString("base64").replace(/=+$/, "");
    const legacyEncoded = `$argon2id$v=19$m=16384,t=1,p=1$${toB64(
      salt
    )}$${toB64(derived)}`;

    expect(await verifyArgon2id(legacyEncoded, "legacy-pass")).to.equal(true);
    expect(await verifyArgon2id(legacyEncoded, "wrong-pass")).to.equal(false);
  });

  it("rejects non-argon2id or unapproved cost parameters", async () => {
    expect(
      await verifyArgon2id("$argon2d$v=19$m=19456,t=2,p=1$abcd$abcd", "pw")
    ).to.equal(false);
    expect(
      await verifyArgon2id("$argon2id$v=19$m=8192,t=1,p=1$abcd$abcd", "pw")
    ).to.equal(false);
    expect(
      await verifyArgon2id("$argon2id$v=19$m=19456,t=1,p=1$abcd$abcd", "pw")
    ).to.equal(false);
  });
});
