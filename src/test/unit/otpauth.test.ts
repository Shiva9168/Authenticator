import { expect } from "chai";
import { parseOtpAuthUri } from "../../models/otpauth";

describe("otpauth URI Parser", () => {
  it("parses TOTP with extra colons in account and explicit issuer/period/digits/algorithm", () => {
    const res = parseOtpAuthUri(
      "otpauth://totp/Acme%20Corp:alice:prod?secret=JBSWY3DPEHPK3PXP&issuer=Acme+Corp&algorithm=sha256&digits=8&period=45"
    );
    expect(res.ok).to.equal(true);
    if (!res.ok) return;
    expect(res.entry.type).to.equal("totp");
    expect(res.entry.issuer).to.equal("Acme Corp");
    expect(res.entry.account).to.equal("alice:prod");
    expect(res.entry.secret).to.equal("JBSWY3DPEHPK3PXP");
    expect(res.entry.algorithm).to.equal("SHA256");
    expect(res.entry.digits).to.equal(8);
    expect(res.entry.period).to.equal(45);
  });

  it("parses HOTP counter and preserves hex/hhex detection", () => {
    const res = parseOtpAuthUri(
      "otpauth://hotp/Service:user?secret=0123456789abcdef&counter=42"
    );
    expect(res.ok).to.equal(true);
    if (!res.ok) return;
    expect(res.entry.type).to.equal("hhex");
    expect(res.entry.counter).to.equal(42);
  });

  it("rejects invalid scheme/type, missing secret, and invalid secret", () => {
    expect(
      parseOtpAuthUri("https://example.com/?secret=JBSWY3DP")
    ).to.deep.equal({
      ok: false,
      reason: "invalid_uri",
    });
    expect(
      parseOtpAuthUri("otpauth://unknown/user?secret=JBSWY3DP")
    ).to.deep.equal({
      ok: false,
      reason: "invalid_uri",
    });
    expect(parseOtpAuthUri("otpauth://totp/user?issuer=Acme")).to.deep.equal({
      ok: false,
      reason: "missing_secret",
    });
    expect(
      parseOtpAuthUri("otpauth://totp/user?secret=NOT*VALID!")
    ).to.deep.equal({
      ok: false,
      reason: "invalid_secret",
      secret: "NOT*VALID!",
    });
  });
});
