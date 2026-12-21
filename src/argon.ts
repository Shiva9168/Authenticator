import argon2 from "argon2-browser";

window.addEventListener("message", (event) => {
  const message = event.data;
  const source = event.source as Window | null;

  if (!source || !message || typeof message !== "object") {
    return;
  }

  const requestId = message.requestId;

  switch (message.action) {
    case "hash":
      Argon.hash(message.value, message.salt)
        .then((hash) => {
          source.postMessage({ requestId, response: hash }, event.origin);
        })
        .catch((error) => {
          console.error("Argon hash failed", error);
          source.postMessage({ requestId, response: undefined }, event.origin);
        });
      break;

    case "verify":
      Argon.compareHash(message.hash, message.value)
        .then((result) => {
          source.postMessage({ requestId, response: result }, event.origin);
        })
        .catch((error) => {
          console.error("Argon verify failed", error);
          source.postMessage({ requestId, response: false }, event.origin);
        });
      break;

    default:
      break;
  }
  return;
});

class Argon {
  static async hash(value: string, salt: string | Uint8Array) {
    const hash = await argon2.hash({
      pass: value,
      salt: salt,
      time: 2,
      mem: 1024 * 19,
      parallelism: 1,
      hashLen: 32,
      type: argon2.ArgonType.Argon2id,
    });

    return hash.encoded;
  }

  static compareHash(hash: string, value: string) {
    return new Promise((resolve: (value: boolean) => void) => {
      argon2
        .verify({
          pass: value,
          encoded: hash,
        })
        .then(() => resolve(true))
        .catch((e: { message?: string; code?: number }) => {
          if (e?.code !== -35) {
            console.warn("Argon2 verify error:", e?.message || e);
          }
          resolve(false);
        });
    });
  }
}
