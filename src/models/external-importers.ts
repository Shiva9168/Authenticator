import { scryptAsync } from "@noble/hashes/scrypt.js";
import { parseOtpAuthUri } from "./otpauth";

export type ExternalBackupFormat = "aegis" | "twofas" | "bitwarden" | "ente";

export interface DetectedExternalBackup {
  format: ExternalBackupFormat;
  encrypted: boolean;
}

const MAX_NOTE_LENGTH = 120;
const TWOFAS_PBKDF2_ITERATIONS = 10000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const normalized = base64.replace(/\s+/g, "");
  const pad =
    normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(clean)) {
    throw new Error("Invalid hex encoding");
  }
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return bytes;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function clampNote(note: unknown): string | undefined {
  if (typeof note !== "string") {
    return undefined;
  }
  const trimmed = note.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, MAX_NOTE_LENGTH);
}

function normalizeAlgorithm(raw: unknown): string {
  const upper = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (upper === "SHA256" || upper === "SHA-256") {
    return "SHA256";
  }
  if (upper === "SHA512" || upper === "SHA-512") {
    return "SHA512";
  }
  return "SHA1";
}

function normalizeType(raw: unknown): string {
  const lower = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (lower === "hotp") {
    return "hotp";
  }
  if (lower === "steam") {
    return "steam";
  }
  return "totp";
}

async function deterministicUuidV4(seed: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", textEncoder.encode(seed))
  );
  // Set RFC 4122 version 4 and variant bits
  digest[6] = (digest[6] & 0x0f) | 0x40;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = Array.from(digest.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
    12,
    16
  )}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function appendEntry(
  out: { [hash: string]: RawOTPStorage },
  format: ExternalBackupFormat,
  entry: Omit<RawOTPStorage, "hash" | "index" | "encrypted">,
  index: number
): Promise<void> {
  const secret = entry.secret.replace(/\s+/g, "").toUpperCase();
  if (!secret) {
    return;
  }
  const issuer = entry.issuer?.trim() || "";
  const account = entry.account?.trim() || "";
  const hash = await deterministicUuidV4(
    `${format}|${secret}|${issuer}|${account}`
  );
  out[hash] = {
    ...entry,
    issuer,
    account,
    secret,
    hash,
    index,
    encrypted: false,
  };
}

/**
 * Detects whether a parsed JSON backup matches a supported third-party app.
 * Returns null for AuthCycle / upstream Authenticator backups or unknown JSON.
 */
export function detectExternalBackupFormat(
  parsed: unknown
): DetectedExternalBackup | null {
  if (!isRecord(parsed)) {
    return null;
  }

  // Aegis vault JSON (v1)
  if (parsed.version === 1 && isRecord(parsed.header) && "db" in parsed) {
    const encrypted =
      typeof parsed.db === "string" || Array.isArray(parsed.header.slots);
    return { format: "aegis", encrypted };
  }

  // 2FAS (.2fas) JSON
  if (typeof parsed.servicesEncrypted === "string") {
    return { format: "twofas", encrypted: true };
  }
  if (Array.isArray(parsed.services) && "schemaVersion" in parsed) {
    return { format: "twofas", encrypted: false };
  }
  if (
    Array.isArray(parsed.services) &&
    parsed.services.every((s) => isRecord(s) && ("otp" in s || "secret" in s))
  ) {
    return { format: "twofas", encrypted: false };
  }

  // Ente Auth encrypted JSON
  if (
    isRecord(parsed.kdfParams) &&
    typeof parsed.encryptedData === "string" &&
    typeof parsed.encryptionNonce === "string"
  ) {
    return { format: "ente", encrypted: true };
  }

  // Bitwarden JSON (plaintext has items[]; password-protected has passwordProtected / encKeyValidation_DO_NOT_EDIT)
  if (
    typeof parsed.encrypted === "boolean" &&
    (Array.isArray(parsed.items) ||
      parsed.passwordProtected === true ||
      typeof parsed.encKeyValidation_DO_NOT_EDIT === "string")
  ) {
    return { format: "bitwarden", encrypted: parsed.encrypted };
  }

  return null;
}

async function parseAegisDb(
  db: unknown
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (!isRecord(db) || !Array.isArray(db.entries)) {
    return {};
  }

  const groupNames = new Map<string, string>();
  if (Array.isArray(db.groups)) {
    for (const g of db.groups) {
      if (
        isRecord(g) &&
        typeof g.uuid === "string" &&
        typeof g.name === "string" &&
        g.name.trim()
      ) {
        groupNames.set(g.uuid, g.name.trim());
      }
    }
  }

  const out: { [hash: string]: RawOTPStorage } = {};
  let index = 0;
  for (const raw of db.entries) {
    if (!isRecord(raw) || !isRecord(raw.info)) {
      continue;
    }
    const secret =
      typeof raw.info.secret === "string" ? raw.info.secret.trim() : "";
    if (!secret) {
      continue;
    }
    const type = normalizeType(raw.type);
    const digits =
      typeof raw.info.digits === "number" &&
      raw.info.digits >= 1 &&
      raw.info.digits <= 10
        ? Math.floor(raw.info.digits)
        : type === "steam"
        ? 5
        : 6;
    const period =
      typeof raw.info.period === "number" && raw.info.period > 0
        ? Math.floor(raw.info.period)
        : 30;
    const counter =
      typeof raw.info.counter === "number" && raw.info.counter >= 0
        ? Math.floor(raw.info.counter)
        : 0;

    let group: string | undefined;
    if (Array.isArray(raw.groups)) {
      for (const gid of raw.groups) {
        if (typeof gid === "string" && groupNames.has(gid)) {
          group = groupNames.get(gid);
          break;
        }
      }
    }

    await appendEntry(
      out,
      "aegis",
      {
        issuer: typeof raw.issuer === "string" ? raw.issuer : "",
        account: typeof raw.name === "string" ? raw.name : "",
        secret,
        type,
        algorithm: normalizeAlgorithm(raw.info.algo),
        digits,
        period,
        counter,
        pinned: Boolean(raw.favorite),
        group,
        note: clampNote(raw.note),
      },
      index++
    );
  }
  return out;
}

export async function parseAegisPlaintext(
  data: unknown
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (!isRecord(data) || !("db" in data)) {
    return {};
  }
  return parseAegisDb(data.db);
}

export async function decryptAegisVault(
  data: unknown,
  password: string
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (
    !isRecord(data) ||
    !isRecord(data.header) ||
    typeof data.db !== "string"
  ) {
    throw new Error("Invalid Aegis encrypted vault");
  }
  const params = data.header.params;
  const slots = data.header.slots;
  if (!isRecord(params) || !Array.isArray(slots)) {
    throw new Error("Missing Aegis header parameters");
  }
  if (typeof params.nonce !== "string" || typeof params.tag !== "string") {
    throw new Error("Missing Aegis db nonce or tag");
  }

  let masterKeyBytes: Uint8Array<ArrayBuffer> | null = null;
  for (const slot of slots) {
    if (!isRecord(slot) || slot.type !== 1) {
      continue;
    }
    if (
      typeof slot.salt !== "string" ||
      typeof slot.key !== "string" ||
      !isRecord(slot.key_params) ||
      typeof slot.key_params.nonce !== "string" ||
      typeof slot.key_params.tag !== "string" ||
      typeof slot.n !== "number" ||
      typeof slot.r !== "number" ||
      typeof slot.p !== "number"
    ) {
      continue;
    }
    // Guard against maliciously huge scrypt parameters
    if (slot.n > 1048576 || slot.r > 32 || slot.p > 16 || slot.n < 2) {
      continue;
    }

    try {
      const salt = hexToBytes(slot.salt);
      const kekBytes = await scryptAsync(textEncoder.encode(password), salt, {
        N: slot.n,
        r: slot.r,
        p: slot.p,
        dkLen: 32,
      });
      const kek = await crypto.subtle.importKey(
        "raw",
        kekBytes as BufferSource,
        { name: "AES-GCM" },
        false,
        ["decrypt"]
      );
      const wrapped = concatBytes(
        hexToBytes(slot.key),
        hexToBytes(slot.key_params.tag)
      );
      const unwrapped = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: hexToBytes(slot.key_params.nonce) },
        kek,
        wrapped
      );
      masterKeyBytes = new Uint8Array(unwrapped);
      break;
    } catch {
      // Try next password slot if present
    }
  }

  if (!masterKeyBytes) {
    throw new Error("Incorrect password");
  }

  const masterKey = await crypto.subtle.importKey(
    "raw",
    masterKeyBytes as BufferSource,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );
  const dbCiphertext = concatBytes(
    base64ToBytes(data.db),
    hexToBytes(params.tag)
  );
  const decryptedDb = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: hexToBytes(params.nonce) },
    masterKey,
    dbCiphertext
  );
  const dbJson = JSON.parse(textDecoder.decode(decryptedDb));
  return parseAegisDb(dbJson);
}

function build2FasGroupMap(groups: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(groups)) {
    return map;
  }
  for (const g of groups) {
    if (
      isRecord(g) &&
      typeof g.id === "string" &&
      typeof g.name === "string" &&
      g.name.trim()
    ) {
      map.set(g.id, g.name.trim());
    }
  }
  return map;
}

async function parse2FasServices(
  services: unknown,
  groups: unknown
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (!Array.isArray(services)) {
    return {};
  }
  const groupMap = build2FasGroupMap(groups);
  const out: { [hash: string]: RawOTPStorage } = {};
  let index = 0;

  for (const raw of services) {
    if (!isRecord(raw)) {
      continue;
    }
    const secret = typeof raw.secret === "string" ? raw.secret.trim() : "";
    if (!secret) {
      continue;
    }
    const otp = isRecord(raw.otp) ? raw.otp : {};
    const type = normalizeType(otp.tokenType);
    const digits =
      typeof otp.digits === "number" && otp.digits >= 1 && otp.digits <= 10
        ? Math.floor(otp.digits)
        : type === "steam"
        ? 5
        : 6;
    const period =
      typeof otp.period === "number" && otp.period > 0
        ? Math.floor(otp.period)
        : 30;
    const counter =
      typeof otp.counter === "number" && otp.counter >= 0
        ? Math.floor(otp.counter)
        : 0;
    const issuer =
      typeof otp.issuer === "string" && otp.issuer.trim()
        ? otp.issuer.trim()
        : typeof raw.name === "string"
        ? raw.name.trim()
        : "";
    const account = typeof otp.account === "string" ? otp.account.trim() : "";
    const group =
      typeof raw.groupId === "string" && groupMap.has(raw.groupId)
        ? groupMap.get(raw.groupId)
        : undefined;

    await appendEntry(
      out,
      "twofas",
      {
        issuer,
        account,
        secret,
        type,
        algorithm: normalizeAlgorithm(otp.algorithm),
        digits,
        period,
        counter,
        pinned: false,
        group,
      },
      index++
    );
  }
  return out;
}

export async function parse2FasPlaintext(
  data: unknown
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (!isRecord(data)) {
    return {};
  }
  return parse2FasServices(data.services, data.groups);
}

export async function decrypt2FasBackup(
  data: unknown,
  password: string
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (!isRecord(data) || typeof data.servicesEncrypted !== "string") {
    throw new Error("Invalid 2FAS encrypted backup");
  }
  const parts = data.servicesEncrypted.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed 2FAS encrypted payload");
  }
  const [ciphertextB64, saltB64, ivB64] = parts;
  const ciphertext = base64ToBytes(ciphertextB64);
  const salt = base64ToBytes(saltB64);
  const iv = base64ToBytes(ivB64);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: TWOFAS_PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  let decrypted: ArrayBuffer;
  try {
    decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      ciphertext
    );
  } catch {
    throw new Error("Incorrect password");
  }
  const services = JSON.parse(textDecoder.decode(decrypted));
  return parse2FasServices(services, data.groups);
}

export async function parseBitwardenJson(
  data: unknown
): Promise<{ [hash: string]: RawOTPStorage }> {
  if (!isRecord(data) || !Array.isArray(data.items)) {
    return {};
  }
  if (data.encrypted === true) {
    throw new Error(
      "Bitwarden encrypted exports are not supported. Export as unencrypted JSON instead."
    );
  }

  const folderMap = new Map<string, string>();
  if (Array.isArray(data.folders)) {
    for (const f of data.folders) {
      if (
        isRecord(f) &&
        typeof f.id === "string" &&
        typeof f.name === "string" &&
        f.name.trim()
      ) {
        folderMap.set(f.id, f.name.trim());
      }
    }
  }

  const out: { [hash: string]: RawOTPStorage } = {};
  let index = 0;

  for (const item of data.items) {
    if (!isRecord(item) || item.type !== 1 || !isRecord(item.login)) {
      continue;
    }
    const rawTotp =
      typeof item.login.totp === "string" ? item.login.totp.trim() : "";
    if (!rawTotp) {
      continue;
    }

    const group =
      typeof item.folderId === "string" && folderMap.has(item.folderId)
        ? folderMap.get(item.folderId)
        : undefined;
    const note = clampNote(item.notes);
    const itemName = typeof item.name === "string" ? item.name.trim() : "";
    const username =
      typeof item.login.username === "string" ? item.login.username.trim() : "";

    if (rawTotp.toLowerCase().startsWith("otpauth://")) {
      const parsed = parseOtpAuthUri(rawTotp);
      if (!parsed.ok) {
        continue;
      }
      await appendEntry(
        out,
        "bitwarden",
        {
          ...parsed.entry,
          issuer: parsed.entry.issuer || itemName,
          account: parsed.entry.account || username,
          group,
          note,
        },
        index++
      );
    } else {
      const secret = rawTotp.replace(/\s+/g, "");
      if (!/^[2-7a-z]+=*$/i.test(secret)) {
        continue;
      }
      await appendEntry(
        out,
        "bitwarden",
        {
          issuer: itemName,
          account: username,
          secret,
          type: "totp",
          algorithm: "SHA1",
          digits: 6,
          period: 30,
          counter: 0,
          pinned: Boolean(item.favorite),
          group,
          note,
        },
        index++
      );
    }
  }
  return out;
}
