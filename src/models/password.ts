import { BrowserStorage, isOldKey } from "./storage";

const ARGON_TIMEOUT_MS = 30000;
let argonWorker: Worker | null = null;

function getArgonWorker(): Worker {
  if (!argonWorker) {
    const workerUrl =
      typeof chrome !== "undefined" && chrome.runtime?.getURL
        ? chrome.runtime.getURL("dist/argon-worker.js")
        : "../dist/argon-worker.js";
    argonWorker = new Worker(workerUrl);
  }
  return argonWorker;
}

function sendArgonRequest<T>(payload: Record<string, unknown>): Promise<T> {
  const worker = getArgonWorker();
  const requestId = crypto.randomUUID();

  return new Promise<T>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      worker.removeEventListener("message", onMessage);
      worker.terminate();
      if (argonWorker === worker) {
        argonWorker = null;
      }
      reject(new Error("Argon2 worker request timed out"));
    }, ARGON_TIMEOUT_MS);

    function onMessage(event: MessageEvent) {
      if (!event.data || event.data.requestId !== requestId) {
        return;
      }

      window.clearTimeout(timeoutId);
      worker.removeEventListener("message", onMessage);
      resolve(event.data.response as T);
    }

    worker.addEventListener("message", onMessage);
    worker.postMessage({ ...payload, requestId });
  });
}

export async function argonHash(
  value: string,
  salt: string,
  memKiB?: number,
  time?: number
): Promise<string | undefined> {
  return sendArgonRequest<string | undefined>({
    action: "hash",
    value,
    salt,
    memKiB,
    time,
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
