export const isFirefox = navigator.userAgent.indexOf("Firefox") >= 0;
export const isChromium = navigator.userAgent.indexOf("Chrome") >= 0;
export const isSafari =
  !isChromium && navigator.userAgent.indexOf("Safari") >= 0;
export const isChrome =
  navigator.userAgent.indexOf("Chrome") !== -1 &&
  navigator.userAgent.indexOf("Edg") === -1;

export async function isBraveBrowser(): Promise<boolean> {
  const nav = navigator as Navigator & {
    brave?: { isBrave?: () => Promise<boolean> };
  };
  if (typeof nav.brave?.isBrave === "function") {
    try {
      return await nav.brave.isBrave();
    } catch {
      return false;
    }
  }
  return false;
}

export async function isNativeGoogleChrome(): Promise<boolean> {
  if (!isChrome || (await isBraveBrowser())) {
    return false;
  }
  const uaData = (navigator as Navigator & {
    userAgentData?: { brands?: Array<{ brand: string }> };
  }).userAgentData;
  if (uaData?.brands?.length) {
    return uaData.brands.some((b) => b.brand === "Google Chrome");
  }
  return (
    navigator.userAgent.indexOf("OPR") === -1 &&
    navigator.userAgent.indexOf("Vivaldi") === -1 &&
    navigator.userAgent.indexOf("Edg") === -1
  );
}
