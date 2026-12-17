import { BrowserStorage, isOldKey } from "./storage";

const ARGON_TIMEOUT_MS = 30000;

function sendArgonRequest<T>(payload: Record<string, unknown>): Promise<T> {
  const iframe = document.getElementById(
    "argon-sandbox"
  ) as HTMLIFrameElement | null;

  if (!iframe || !iframe.contentWindow) {
    throw new Error("argon-sandbox missing!");
  }

  const targetWindow = iframe.contentWindow;
  const requestId = crypto.randomUUID();

  return new Promise<T>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error("Argon2 sandbox request timed out"));
    }, ARGON_TIMEOUT_MS);

    function onMessage(event: MessageEvent) {
      if (
        event.source !== targetWindow ||
        !event.data ||
        event.data.requestId !== requestId
      ) {
        return;
      }

      window.clearTimeout(timeoutId);
      window.removeEventListener("message", onMessage);
      resolve(event.data.response as T);
    }

    window.addEventListener("message", onMessage);
    targetWindow.postMessage({ ...payload, requestId }, "*");
  });
}

export async function argonHash(
  value: string,
  salt: string
): Promise<string | undefined> {
  return sendArgonRequest<string | undefined>({
    action: "hash",
    value,
    salt,
  });
}

export async function argonVerify(
  value: string,
  hash: string
): Promise<boolean> {
  return sendArgonRequest<boolean>({
    action: "verify",
    value,
    hash,
  });
}

// Verify a password using keys in BrowserStorage
export async function verifyPasswordUsingKeyID(
  keyId: string,
  password: string
): Promise<boolean> {
  // Get key for current encryption
  const keys = await BrowserStorage.getKeys();
  if (isOldKey(keys)) {
    throw new Error(
      "v3 encryption not being used with verifyPassword. This should never happen!"
    );
  }

  const key = keys.find((key) => key.id === keyId);
  if (!key) {
    throw new Error(`Key ${keyId} not in BrowserStorage`);
  }

  return verifyPasswordUsingKey(key, password);
}

export async function verifyPasswordUsingKey(
  key: Key,
  password: string
): Promise<boolean> {
  // Hash password with argon
  const rawHash = await argonHash(password, key.salt);
  if (!rawHash) {
    throw new Error("argon2 did not return a hash!");
  }
  // https://passlib.readthedocs.io/en/stable/lib/passlib.hash.argon2.html#format-algorithm
  const possibleHash = rawHash.split("$")[5];

  // verify user password by comparing their password hash with the
  // hash of their password's hash
  return await argonVerify(possibleHash, key.hash);
}
