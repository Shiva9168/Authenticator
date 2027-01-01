// Compatibility shim to decrypt upstream Authenticator (crypto-js) AES-CBC
// ciphertext WITHOUT adding crypto-js as a dependency:
//   "Salted__" (8 bytes) + salt (8 bytes) + AES-256-CBC ciphertext (PKCS7)
// Key/IV derived via EVP_BytesToKey(MD5, iterations=1).
// Used strictly for reading imported upstream backups; entries are always
// re-encrypted with AuthCycle V4 (HKDF + AES-256-GCM) when saved.
import { md5 } from "@noble/hashes/legacy.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

const SALTED_MAGIC = [0x53, 0x61, 0x6c, 0x74, 0x65, 0x64, 0x5f, 0x5f];
const KEY_SIZE = 32; // AES-256
const IV_SIZE = 16; // AES block size
const SALT_SIZE = 8; // OpenSSL salt length

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function evpBytesToKey(
  password: Uint8Array,
  salt: Uint8Array
): { key: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer> } {
  const target = KEY_SIZE + IV_SIZE;
  let derived: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  let block: Uint8Array = new Uint8Array(0);
  while (derived.length < target) {
    block = md5(concat(concat(block, password), salt));
    derived = concat(derived, block);
  }
  return {
    key: derived.slice(0, KEY_SIZE),
    iv: derived.slice(KEY_SIZE, KEY_SIZE + IV_SIZE),
  };
}

export async function legacyDecrypt(
  data: string,
  password: string
): Promise<string | null> {
  try {
    const raw = base64ToBytes(data);
    if (raw.length < SALTED_MAGIC.length + SALT_SIZE) {
      return null;
    }
    for (let i = 0; i < SALTED_MAGIC.length; i++) {
      if (raw[i] !== SALTED_MAGIC[i]) {
        return null;
      }
    }
    const salt = raw.slice(
      SALTED_MAGIC.length,
      SALTED_MAGIC.length + SALT_SIZE
    );
    const ciphertext = raw.slice(SALTED_MAGIC.length + SALT_SIZE);

    const { key, iv } = evpBytesToKey(utf8ToBytes(password), salt);
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      key,
      "AES-CBC",
      false,
      ["decrypt"]
    );
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-CBC", iv },
      cryptoKey,
      ciphertext
    );
    return new TextDecoder("utf-8", { fatal: true }).decode(
      new Uint8Array(plaintext)
    );
  } catch {
    return null;
  }
}
