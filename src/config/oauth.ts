export const EDGE_STORE_EXTENSION_ID = "chjjndiamihccmmgehijjoipnopdniom";
export const CHROME_STORE_EXTENSION_ID = "jepgdfihnhhjhbcljghedaafdpdmapee";

export const DRIVE_REDIRECT_BY_EXTENSION_ID: Record<string, string> = {
  [EDGE_STORE_EXTENSION_ID]: "https://authcycle.nyxkos.com/oauth-edge",
  [CHROME_STORE_EXTENSION_ID]: "https://authcycle.nyxkos.com/oauth-chrome",
};

export function getDriveRedirectUri(isFirefox: boolean): string {
  if (isFirefox) {
    return chrome.identity.getRedirectURL();
  }
  return (
    DRIVE_REDIRECT_BY_EXTENSION_ID[chrome.runtime.id] ??
    "https://authcycle.nyxkos.com/oauth"
  );
}
