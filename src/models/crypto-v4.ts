const V4_INFO = new TextEncoder().encode("authenticator-v4-aes-gcm");
const IV_BYTES = 12;

export interface V4Envelope {
  v: 4;
  iv: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isV4Envelope(value: string): boolean {
  return value.startsWith('{"v":4,');
}

export async function deriveAesGcmKey(
  password: string,
  keyId: string
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "HKDF",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: encoder.encode(keyId || "authenticator"),
      info: V4_INFO,
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptV4(
  plaintext: string,
  key: CryptoKey
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded)
  );

  const envelope: V4Envelope = {
    v: 4,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(ciphertext),
  };

  return JSON.stringify(envelope);
}

export async function decryptV4(
  payload: string,
  key: CryptoKey
): Promise<string | null> {
  try {
    const parsed = JSON.parse(payload) as Partial<V4Envelope>;
    if (
      parsed.v !== 4 ||
      typeof parsed.iv !== "string" ||
      typeof parsed.ct !== "string"
    ) {
      return null;
    }

    const iv = base64ToBytes(parsed.iv);
    const ct = base64ToBytes(parsed.ct);

    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      ct as BufferSource
    );

    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}
