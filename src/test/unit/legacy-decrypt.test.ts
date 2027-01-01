import { expect } from "chai";
import { md5 } from "@noble/hashes/legacy.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { legacyDecrypt } from "../../models/legacy-decrypt";

function concat(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function evpBytesToKey(password: Uint8Array, salt: Uint8Array) {
  let derived: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  let block: Uint8Array = new Uint8Array(0);
  while (derived.length < 48) {
    block = md5(concat(concat(block, password), salt));
    derived = concat(derived, block);
  }
  return { key: derived.slice(0, 32), iv: derived.slice(32, 48) };
}

async function encryptOpenSslAesCbc(
  plaintext: string,
  password: string
): Promise<string> {
  const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const { key, iv } = evpBytesToKey(utf8ToBytes(password), salt);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    "AES-CBC",
    false,
    ["encrypt"]
  );
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-CBC", iv },
      cryptoKey,
      utf8ToBytes(plaintext)
    )
  );
  const magic = utf8ToBytes("Salted__");
  const full = concat(concat(magic, salt), ct);
  let bin = "";
  for (let i = 0; i < full.length; i++) {
    bin += String.fromCharCode(full[i]);
  }
  return btoa(bin);
}

describe("legacyDecrypt (upstream Authenticator AES-CBC compatibility)", () => {
  it("decrypts OpenSSL Salted__ AES-256-CBC payloads", async () => {
    const sample = JSON.stringify({
      issuer: "GitHub",
      account: "dev@example.com",
      secret: "JBSWY3DPEHPK3PXP",
    });
    const encoded = await encryptOpenSslAesCbc(sample, "test-pass-key");
    const decrypted = await legacyDecrypt(encoded, "test-pass-key");
    expect(decrypted).to.equal(sample);
  });

  it("returns null on wrong password", async () => {
    const encoded = await encryptOpenSslAesCbc("hello world", "correct-key");
    const decrypted = await legacyDecrypt(encoded, "wrong-key");
    expect(decrypted).to.equal(null);
  });

  it("returns null on missing Salted__ header or invalid base64", async () => {
    expect(await legacyDecrypt("not-base64!!!", "pw")).to.equal(null);
    expect(await legacyDecrypt(btoa("plain-bytes-only"), "pw")).to.equal(null);
  });
});
