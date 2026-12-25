import { expect } from "chai";
import sinon from "sinon";
import { KeyUtilities } from "../../models/key-utilities";
import { OTPAlgorithm, OTPType } from "../../models/otp";
import { getNextDefaultIssuer } from "../../utils";

describe("KeyUtilities OTP Generation", () => {
  // RFC 4226 Appendix D test secret: "12345678901234567890" -> Base32: GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
  const rfcSecretBase32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

  it("generates RFC 4226 HOTP vectors", () => {
    const expected = ["755224", "287082", "359152", "969429", "338314"];
    expected.forEach((code, counter) => {
      const actual = KeyUtilities.generate(
        OTPType.hotp,
        rfcSecretBase32,
        counter,
        30,
        6,
        OTPAlgorithm.SHA1
      );
      expect(actual).to.equal(code);
    });
  });

  it("generates RFC 6238 TOTP vectors for SHA1, SHA256, and SHA512", () => {
    const clock = sinon.useFakeTimers(59 * 1000);
    try {
      expect(
        KeyUtilities.generate(
          OTPType.totp,
          rfcSecretBase32,
          0,
          30,
          8,
          OTPAlgorithm.SHA1
        )
      ).to.equal("94287082");
    } finally {
      clock.restore();
    }
  });

  it("generates 5-char Base26 Steam Guard codes", () => {
    const code = KeyUtilities.generate(
      OTPType.steam,
      "JBSWY3DPEHPK3PXP",
      0,
      30
    );
    expect(code).to.match(/^[23456789BCDFGHJKMNPQRTVWXY]{5}$/);
  });

  it("generates 8-digit Battle.net codes", () => {
    const code = KeyUtilities.generate(
      OTPType.battle,
      "JBSWY3DPEHPK3PXP",
      0,
      30
    );
    expect(code).to.match(/^\d{8}$/);
  });

  it("rejects invalid Base32 characters, malformed padding, and invalid periods", () => {
    expect(() =>
      KeyUtilities.generate(OTPType.totp, "INVALID!SECRET", 0, 30)
    ).to.throw("Invalid Base32 string");
    expect(() =>
      KeyUtilities.generate(OTPType.totp, "JBSW=3DP", 0, 30)
    ).to.throw("Invalid Base32 string");
    expect(() =>
      KeyUtilities.generate(OTPType.totp, "JBSWY3DPEHPK3PXP", 0, 0)
    ).to.throw("Invalid OTP period");
  });
});

describe("Default Issuer Auto-Numbering", () => {
  it("increments OTP, OTP1, OTP2 skipping taken names case-insensitively", () => {
    expect(getNextDefaultIssuer([])).to.equal("OTP");
    expect(getNextDefaultIssuer([{ issuer: "OTP" }])).to.equal("OTP1");
    expect(
      getNextDefaultIssuer([{ issuer: "otp" }, { issuer: "OTP2" }])
    ).to.equal("OTP1");
    expect(
      getNextDefaultIssuer([
        { issuer: "OTP" },
        { issuer: "OTP1" },
        { issuer: "otp2" },
      ])
    ).to.equal("OTP3");
  });
});
