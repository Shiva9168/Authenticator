const textDecoder = new TextDecoder("utf-8");

function base64ToUint8Array(base64: string): Uint8Array | null {
  try {
    const normalized = base64
      .trim()
      .replace(/\s+/g, "+")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function bytesToBase32(bytes: Uint8Array): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const len = bytes.length;
  let result = "";
  let high = 0;
  let low = 0;
  let sh = 0;
  let hasDataInLow = false;

  for (let i = 0; i < len; i += 5) {
    hasDataInLow = true;
    high = 0xf8 & bytes[i];
    result += chars.charAt(high >> 3);
    low = 0x07 & bytes[i];
    sh = 2;

    if (i + 1 < len) {
      high = 0xc0 & bytes[i + 1];
      result += chars.charAt((low << 2) + (high >> 6));
      result += chars.charAt((0x3e & bytes[i + 1]) >> 1);
      low = bytes[i + 1] & 0x01;
      sh = 4;
    }

    if (i + 2 < len) {
      high = 0xf0 & bytes[i + 2];
      result += chars.charAt((low << 4) + (high >> 4));
      low = 0x0f & bytes[i + 2];
      sh = 1;
    }

    if (i + 3 < len) {
      high = 0x80 & bytes[i + 3];
      result += chars.charAt((low << 1) + (high >> 7));
      result += chars.charAt((0x7c & bytes[i + 3]) >> 2);
      low = 0x03 & bytes[i + 3];
      sh = 3;
    }

    if (i + 4 < len) {
      hasDataInLow = false;
      high = 0xe0 & bytes[i + 4];
      result += chars.charAt((low << 3) + (high >> 5));
      result += chars.charAt(0x1f & bytes[i + 4]);
      low = 0;
      sh = 0;
    }
  }

  if (hasDataInLow) {
    result += chars.charAt(low << sh);
  }

  const padlen = 8 - (result.length % 8);
  return result + (padlen < 8 ? "=".repeat(padlen) : "");
}

function readVarint(
  bytes: Uint8Array,
  start: number,
  end: number
): { value: number; next: number } | null {
  let result = 0;
  let multiplier = 1;
  let pos = start;

  for (let i = 0; i < 10; i++) {
    if (pos >= end) {
      return null;
    }
    const byte = bytes[pos++];
    result += (byte & 0x7f) * multiplier;
    if ((byte & 0x80) === 0) {
      if (!Number.isSafeInteger(result)) {
        return null;
      }
      return { value: result, next: pos };
    }
    multiplier *= 128;
  }

  return null;
}

function skipField(
  bytes: Uint8Array,
  start: number,
  end: number,
  wireType: number
): number | null {
  switch (wireType) {
    case 0: {
      const varint = readVarint(bytes, start, end);
      return varint ? varint.next : null;
    }
    case 1:
      return start + 8 <= end ? start + 8 : null;
    case 2: {
      const len = readVarint(bytes, start, end);
      if (!len || len.next + len.value > end) {
        return null;
      }
      return len.next + len.value;
    }
    case 5:
      return start + 4 <= end ? start + 4 : null;
    default:
      return null;
  }
}

function parseOtpParameters(
  bytes: Uint8Array,
  start: number,
  end: number
): string | null {
  let secretBytes: Uint8Array | null = null;
  let account = "";
  let issuer = "";
  let algorithmCode = 0;
  let digitsCode = 0;
  let typeCode = 0;
  let counter = 0;

  let pos = start;
  while (pos < end) {
    const tag = readVarint(bytes, pos, end);
    if (!tag) {
      return null;
    }
    pos = tag.next;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 0x07;

    if (
      wireType === 2 &&
      (fieldNumber === 1 || fieldNumber === 2 || fieldNumber === 3)
    ) {
      const len = readVarint(bytes, pos, end);
      if (!len || len.next + len.value > end) {
        return null;
      }
      const slice = bytes.subarray(len.next, len.next + len.value);
      pos = len.next + len.value;

      if (fieldNumber === 1) {
        secretBytes = slice;
      } else if (fieldNumber === 2) {
        account = textDecoder.decode(slice);
      } else if (fieldNumber === 3) {
        issuer = textDecoder.decode(slice);
      }
    } else if (
      wireType === 0 &&
      (fieldNumber === 4 ||
        fieldNumber === 5 ||
        fieldNumber === 6 ||
        fieldNumber === 7)
    ) {
      const val = readVarint(bytes, pos, end);
      if (!val) {
        return null;
      }
      pos = val.next;

      if (fieldNumber === 4) {
        algorithmCode = val.value;
      } else if (fieldNumber === 5) {
        digitsCode = val.value;
      } else if (fieldNumber === 6) {
        typeCode = val.value;
      } else if (fieldNumber === 7) {
        counter = val.value;
      }
    } else {
      const next = skipField(bytes, pos, end, wireType);
      if (next === null) {
        return null;
      }
      pos = next;
    }
  }

  if (!secretBytes || secretBytes.length === 0) {
    return null;
  }

  const secret = bytesToBase32(secretBytes);
  const algorithm =
    ["SHA1", "SHA1", "SHA256", "SHA512", "MD5"][algorithmCode] || "SHA1";
  const digits = [6, 6, 8][digitsCode] || 6;
  const type = ["totp", "hotp", "totp"][typeCode] || "totp";

  let line = `otpauth://${type}/${encodeURIComponent(
    account
  )}?secret=${secret}&issuer=${encodeURIComponent(
    issuer
  )}&algorithm=${algorithm}&digits=${digits}`;

  if (type === "hotp") {
    line += `&counter=${counter}`;
  }

  return line;
}

export function getOTPAuthPerLineFromOPTAuthMigration(migrationUri: string) {
  if (!migrationUri.startsWith("otpauth-migration:")) {
    return [];
  }

  let base64Data: string | null = null;
  try {
    const parsedUrl = new URL(migrationUri);
    base64Data = parsedUrl.searchParams.get("data");
  } catch {
    return [];
  }

  if (!base64Data) {
    return [];
  }

  const byteData = base64ToUint8Array(base64Data);
  if (!byteData) {
    return [];
  }

  const lines: string[] = [];
  let pos = 0;

  while (pos < byteData.length) {
    const tag = readVarint(byteData, pos, byteData.length);
    if (!tag) {
      break;
    }
    pos = tag.next;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 0x07;

    if (fieldNumber === 1 && wireType === 2) {
      const len = readVarint(byteData, pos, byteData.length);
      if (!len || len.value <= 0 || len.next + len.value > byteData.length) {
        break;
      }
      const lineEnd = len.next + len.value;
      const line = parseOtpParameters(byteData, len.next, lineEnd);
      if (!line) {
        break;
      }
      lines.push(line);
      pos = lineEnd;
    } else {
      const next = skipField(byteData, pos, byteData.length, wireType);
      if (next === null) {
        break;
      }
      pos = next;
    }
  }

  return lines;
}
