export type OtpAuthParseFailureReason =
  | "invalid_uri"
  | "missing_secret"
  | "invalid_secret";

export type OtpAuthParseResult =
  | { ok: true; entry: RawOTPStorage }
  | { ok: false; reason: OtpAuthParseFailureReason; secret?: string };

const SUPPORTED_TYPES = new Set(["totp", "hotp"]);

export function isValidBase32OrHexSecret(secret: string): boolean {
  return /^[0-9a-f]+$/i.test(secret) || /^[2-7a-z]+=*$/i.test(secret);
}

export function parseOtpAuthUri(rawUri: string): OtpAuthParseResult {
  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith("otpauth://")) {
    return { ok: false, reason: "invalid_uri" };
  }

  const body = trimmed.slice("otpauth://".length);
  const slashIndex = body.indexOf("/");
  if (slashIndex <= 0) {
    return { ok: false, reason: "invalid_uri" };
  }

  let type = body.slice(0, slashIndex).toLowerCase();
  if (!SUPPORTED_TYPES.has(type)) {
    return { ok: false, reason: "invalid_uri" };
  }

  const rest = body.slice(slashIndex + 1);
  const queryIndex = rest.indexOf("?");
  if (queryIndex === -1) {
    return { ok: false, reason: "invalid_uri" };
  }

  let label = rest.slice(0, queryIndex);
  const parameterPart = rest.slice(queryIndex + 1);
  if (!parameterPart) {
    return { ok: false, reason: "invalid_uri" };
  }

  try {
    label = decodeURIComponent(label);
  } catch {
    // Keep raw label if malformed percent-encoding is present
  }

  let issuer: string | undefined;
  let account: string | undefined;
  const colonIndex = label.indexOf(":");
  if (colonIndex !== -1) {
    issuer = label.slice(0, colonIndex);
    account = label.slice(colonIndex + 1);
  } else {
    account = label;
  }

  let secret = "";
  let algorithm: string | undefined;
  let period: number | undefined;
  let digits: number | undefined;
  let counter = 0;

  const params = new URLSearchParams(parameterPart);
  params.forEach((rawValue, rawKey) => {
    const key = rawKey.toLowerCase();
    if (key === "secret") {
      secret = rawValue.replace(/\s+/g, "");
    } else if (key === "issuer") {
      issuer = rawValue;
    } else if (key === "counter") {
      const parsedCounter = Number(rawValue);
      if (Number.isFinite(parsedCounter) && parsedCounter >= 0) {
        counter = Math.floor(parsedCounter);
      }
    } else if (key === "period") {
      const parsedPeriod = Number(rawValue);
      if (Number.isFinite(parsedPeriod) && parsedPeriod > 0) {
        period = Math.floor(parsedPeriod);
      }
    } else if (key === "digits") {
      const parsedDigits = Number(rawValue);
      digits =
        Number.isFinite(parsedDigits) && parsedDigits >= 1 && parsedDigits <= 10
          ? Math.floor(parsedDigits)
          : 6;
    } else if (key === "algorithm") {
      algorithm = rawValue.toUpperCase();
    }
  });

  if (!secret) {
    return { ok: false, reason: "missing_secret" };
  }

  if (!isValidBase32OrHexSecret(secret)) {
    return { ok: false, reason: "invalid_secret", secret };
  }

  const isPureBase32 = /^[2-7a-z]+=*$/i.test(secret);
  const isHex = /^[0-9a-f]+$/i.test(secret);
  if (!isPureBase32 && isHex) {
    type = type === "hotp" ? "hhex" : "hex";
  }

  const hash = crypto.randomUUID();
  const entry: RawOTPStorage = {
    account,
    hash,
    issuer,
    secret,
    type,
    encrypted: false,
    index: 0,
    counter,
    pinned: false,
  };

  if (period) {
    entry.period = period;
  }
  if (digits) {
    entry.digits = digits;
  }
  if (algorithm) {
    entry.algorithm = algorithm;
  }

  return { ok: true, entry };
}
