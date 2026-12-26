import { expect } from "chai";
import {
  CHROME_STORE_EXTENSION_ID,
  EDGE_STORE_EXTENSION_ID,
  getDriveRedirectUri,
} from "../../config/oauth";

describe("oauth redirect helpers", () => {
  const originalChrome = (globalThis as Record<string, unknown>).chrome;

  afterEach(() => {
    if (originalChrome === undefined) {
      delete (globalThis as Record<string, unknown>).chrome;
    } else {
      (globalThis as Record<string, unknown>).chrome = originalChrome;
    }
  });

  function mockChrome(id: string, redirectUrl: string) {
    (globalThis as Record<string, unknown>).chrome = {
      runtime: { id },
      identity: {
        getRedirectURL: () => redirectUrl,
      },
    };
  }

  it("uses chrome.identity.getRedirectURL() on Firefox", () => {
    mockChrome(
      "authcycle@shivadev.com",
      "https://3687778c74b0274255c0a8b48101baadf5779d10.extensions.allizom.org/"
    );
    expect(getDriveRedirectUri(true)).to.equal(
      "https://3687778c74b0274255c0a8b48101baadf5779d10.extensions.allizom.org/"
    );
  });

  it("uses /oauth-edge for the Edge Add-ons extension ID on any Chromium browser", () => {
    mockChrome(
      EDGE_STORE_EXTENSION_ID,
      `https://${EDGE_STORE_EXTENSION_ID}.chromiumapp.org/`
    );
    expect(getDriveRedirectUri(false)).to.equal(
      "https://authcycle.nyxkos.com/oauth-edge"
    );
  });

  it("uses /oauth-chrome for the Chrome Web Store extension ID on any Chromium browser", () => {
    mockChrome(
      CHROME_STORE_EXTENSION_ID,
      `https://${CHROME_STORE_EXTENSION_ID}.chromiumapp.org/`
    );
    expect(getDriveRedirectUri(false)).to.equal(
      "https://authcycle.nyxkos.com/oauth-chrome"
    );
  });

  it("falls back to /oauth for an unknown Chromium extension ID", () => {
    mockChrome(
      "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.chromiumapp.org/"
    );
    expect(getDriveRedirectUri(false)).to.equal(
      "https://authcycle.nyxkos.com/oauth"
    );
  });
});
