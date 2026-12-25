import { expect } from "chai";
import { getOTPAuthPerLineFromOPTAuthMigration } from "../../models/migration";

describe("Google Authenticator Migration Parser", () => {
  it("parses a valid otpauth-migration URI", () => {
    // Construct a minimal valid protobuf entry:
    // field 1 (secret): tag 0x0a, len 5, "hello" (5 bytes)
    // field 2 (name): tag 0x12, len 5, "alice"
    // field 3 (issuer): tag 0x1a, len 4, "Acme"
    // field 4 (algorithm=SHA1=1): tag 0x20, val 1
    // field 5 (digits=6=1): tag 0x28, val 1
    // field 6 (type=TOTP=2): tag 0x30, val 2
    const entryBytes = [
      0x0a,
      0x05,
      0x68,
      0x65,
      0x6c,
      0x6c,
      0x6f,
      0x12,
      0x05,
      0x61,
      0x6c,
      0x69,
      0x63,
      0x65,
      0x1a,
      0x04,
      0x41,
      0x63,
      0x6d,
      0x65,
      0x20,
      0x01,
      0x28,
      0x01,
      0x30,
      0x02,
    ];
    const outer = Buffer.from([0x0a, entryBytes.length, ...entryBytes]);
    const uri = `otpauth-migration://offline?data=${encodeURIComponent(
      outer.toString("base64")
    )}`;

    const lines = getOTPAuthPerLineFromOPTAuthMigration(uri);
    expect(lines).to.have.lengthOf(1);
    expect(lines[0]).to.equal(
      "otpauth://totp/alice?secret=NBSWY3DP&issuer=Acme&algorithm=SHA1&digits=6"
    );
  });

  it("returns empty array for missing data parameter or invalid scheme", () => {
    expect(
      getOTPAuthPerLineFromOPTAuthMigration("otpauth-migration://offline")
    ).to.deep.equal([]);
    expect(
      getOTPAuthPerLineFromOPTAuthMigration("https://example.com/?data=abc")
    ).to.deep.equal([]);
  });

  it("safely stops on truncated/out-of-bounds protobuf payloads", () => {
    // Declared length 50, actual length 3
    const malformed = Buffer.from([0x0a, 50, 0x0a, 0x05, 0x61]).toString(
      "base64"
    );
    const lines = getOTPAuthPerLineFromOPTAuthMigration(
      `otpauth-migration://offline?data=${encodeURIComponent(malformed)}`
    );
    expect(lines).to.deep.equal([]);
  });

  it("handles omitted issuer, multi-byte varints, UTF-8 names, and HOTP counters", () => {
    const encodeVarint = (n: number): number[] => {
      const out: number[] = [];
      let v = n;
      while (v >= 0x80) {
        out.push((v & 0x7f) | 0x80);
        v = Math.floor(v / 128);
      }
      out.push(v);
      return out;
    };

    const secret = Buffer.from("0123456789abcdef0123", "utf8");
    const longAccount = Buffer.from(
      `café-${"a".repeat(120)}@example.com`,
      "utf8"
    );
    // Notice field 3 (issuer) is intentionally omitted
    const entryBytes = [
      0x0a,
      ...encodeVarint(secret.length),
      ...secret,
      0x12,
      ...encodeVarint(longAccount.length),
      ...longAccount,
      0x20,
      0x02, // SHA256
      0x28,
      0x02, // 8 digits
      0x30,
      0x01, // HOTP
      0x38,
      ...encodeVarint(300), // counter = 300 (> 127)
    ];
    const outer = Buffer.from([
      0x0a,
      ...encodeVarint(entryBytes.length),
      ...entryBytes,
    ]);
    // Use URL-safe unpadded base64
    const urlSafe = outer
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    const lines = getOTPAuthPerLineFromOPTAuthMigration(
      `otpauth-migration://offline?data=${urlSafe}`
    );
    expect(lines).to.have.lengthOf(1);
    expect(lines[0]).to.include("otpauth://hotp/");
    expect(lines[0]).to.include(encodeURIComponent("café-"));
    expect(lines[0]).to.include("algorithm=SHA256&digits=8&counter=300");
  });

  it("returns empty array for corrupt base64", () => {
    expect(
      getOTPAuthPerLineFromOPTAuthMigration(
        "otpauth-migration://offline?data=!!!invalid!!!"
      )
    ).to.deep.equal([]);
  });
});
