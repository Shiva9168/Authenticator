import { argon2idAsync } from "@noble/hashes/argon2.js";

const ARGON_MEM_KIB = 1024 * 19;
const ARGON_TIME = 2;
const ARGON_PARALLELISM = 1;
const ARGON_HASH_LEN = 32;

const ALLOWED_ENCODED_RE = /^\$argon2id\$v=19\$m=(16384|19456),t=(1|2),p=1\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const encoder = new TextEncoder();

function toBase64NoPad(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/=+$/, "");
}

function fromBase64NoPad(b64: string): Uint8Array {
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashArgon2id(
  value: string,
  salt: string | Uint8Array,
  memKiB = ARGON_MEM_KIB,
  time = ARGON_TIME
): Promise<string> {
  const validParams =
    (memKiB === 16384 && time === 1) || (memKiB === 19456 && time === 2);
  if (!validParams) {
    throw new Error("Unapproved Argon2id cost parameters");
  }
  const saltBytes = typeof salt === "string" ? encoder.encode(salt) : salt;
  const derived = await argon2idAsync(value, saltBytes, {
    t: time,
    m: memKiB,
    p: ARGON_PARALLELISM,
    dkLen: ARGON_HASH_LEN,
  });
  return `$argon2id$v=19$m=${memKiB},t=${time},p=${ARGON_PARALLELISM}$${toBase64NoPad(
    saltBytes
  )}$${toBase64NoPad(derived)}`;
}

export async function verifyArgon2id(
  encoded: string,
  value: string
): Promise<boolean> {
  if (typeof encoded !== "string" || typeof value !== "string") {
    return false;
  }
  const match = ALLOWED_ENCODED_RE.exec(encoded);
  if (!match) {
    return false;
  }
  const m = Number(match[1]);
  const t = Number(match[2]);
  if (!((m === 16384 && t === 1) || (m === 19456 && t === 2))) {
    return false;
  }
  const saltBytes = fromBase64NoPad(match[3]);
  const expectedHash = fromBase64NoPad(match[4]);
  const derived = await argon2idAsync(value, saltBytes, {
    t,
    m,
    p: ARGON_PARALLELISM,
    dkLen: expectedHash.length,
  });
  return constantTimeEqual(derived, expectedHash);
}

if (
  typeof self !== "undefined" &&
  typeof self.addEventListener === "function"
) {
  const workerScope = (self as unknown) as {
    addEventListener: typeof self.addEventListener;
    postMessage(message: unknown): void;
  };

  workerScope.addEventListener("message", (event: MessageEvent) => {
    const message = event.data;
    if (!message || typeof message !== "object") {
      return;
    }

    const requestId = message.requestId;

    if (message.action === "hash") {
      hashArgon2id(message.value, message.salt, message.memKiB, message.time)
        .then((hash) => {
          workerScope.postMessage({ requestId, response: hash });
        })
        .catch((error) => {
          console.error("Argon hash failed", error);
          workerScope.postMessage({ requestId, response: undefined });
        });
    } else if (message.action === "verify") {
      verifyArgon2id(message.hash, message.value)
        .then((result) => {
          workerScope.postMessage({ requestId, response: result });
        })
        .catch((error) => {
          console.error("Argon verify failed", error);
          workerScope.postMessage({ requestId, response: false });
        });
    }
  });
}
