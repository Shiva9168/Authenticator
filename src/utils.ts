export function getSiteNameFromTab(
  tab?: chrome.tabs.Tab
): Array<string | null> {
  if (!tab) {
    return [null, null];
  }
  const title = tab.title?.replace(/[^a-z0-9]/gi, "").toLowerCase() ?? null;
  const url = tab.url ?? null;
  return parseSiteName(title, url);
}

export async function getSiteName() {
  const tab = await getCurrentTab();
  const query = new URLSearchParams(
    typeof document !== "undefined" ? document.location.search.substring(1) : ""
  );

  let title: string | null;
  let url: string | null;
  const titleFromQuery = query.get("title");
  const urlFromQuery = query.get("url");

  if (titleFromQuery && urlFromQuery) {
    title = decodeURIComponent(titleFromQuery);
    url = decodeURIComponent(urlFromQuery);
    return parseSiteName(title, url);
  }

  return getSiteNameFromTab(tab);
}

function parseSiteName(
  title: string | null,
  url: string | null
): Array<string | null> {
  if (!url) {
    return [title, null];
  }

  const urlParser = new URL(url);
  const hostname = urlParser.hostname; // it's always lower case

  // try to parse name from hostname
  // i.e. hostname is www.example.com
  // name should be example
  let nameFromDomain = "";

  // ip address
  if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
    nameFromDomain = hostname;
  }

  // local network
  if (hostname.indexOf(".") === -1) {
    nameFromDomain = hostname;
  }

  const hostLevelUnits = hostname.split(".");

  if (hostLevelUnits.length === 2) {
    nameFromDomain = hostLevelUnits[0];
  }

  // www.example.com
  // example.com.cn
  if (hostLevelUnits.length > 2) {
    // example.com.cn
    if (
      ["com", "net", "org", "edu", "gov", "co"].indexOf(
        hostLevelUnits[hostLevelUnits.length - 2]
      ) !== -1
    ) {
      nameFromDomain = hostLevelUnits[hostLevelUnits.length - 3];
    } else {
      // www.example.com
      nameFromDomain = hostLevelUnits[hostLevelUnits.length - 2];
    }
  }

  nameFromDomain = nameFromDomain.replace(/-/g, "").toLowerCase();

  return [title, nameFromDomain, hostname];
}

export function getMatchedEntries(
  siteName: Array<string | null>,
  entries: OTPEntryInterface[]
) {
  if (siteName.length < 2) {
    return false;
  }

  const matched = [];

  for (const entry of entries) {
    if (isMatchedEntry(siteName, entry)) {
      matched.push(entry);
    }
  }

  return matched;
}

export function getMatchedEntriesHash(
  siteName: Array<string | null>,
  entries: OTPEntryInterface[]
) {
  if (siteName.length < 2) {
    return false;
  }

  const matched: OTPEntryInterface[] = [];
  for (const entry of entries) {
    if (isMatchedEntry(siteName, entry, true)) {
      matched.push(entry);
    }
  }
  return matched.map((entry) => entry.hash);
}

function isMatchedEntry(
  siteName: Array<string | null>,
  entry: OTPEntryInterface,
  allowBrandWord = false
) {
  if (!entry.issuer) {
    return false;
  }

  const issuerHostMatches = entry.issuer.split("::");
  const issuer = issuerHostMatches[0].replace(/[^0-9a-z]/gi, "").toLowerCase();

  if (!issuer) {
    return false;
  }

  const siteTitle = siteName[0] || "";
  const siteNameFromHost = siteName[1] || "";
  const siteHost = siteName[2] || "";

  if (issuerHostMatches.length > 1) {
    if (siteHost && siteHost.indexOf(issuerHostMatches[1]) !== -1) {
      return true;
    }
  }
  // site title should be more detailed
  // so we use siteTitle.indexOf(issuer)
  if (siteTitle && siteTitle.indexOf(issuer) !== -1) {
    return true;
  }

  if (siteNameFromHost && issuer.indexOf(siteNameFromHost) !== -1) {
    return true;
  }

  if (allowBrandWord && siteTitle) {
    const firstWord = (
      issuerHostMatches[0].trim().split(/[^0-9a-zA-Z]+/)[0] || ""
    ).toLowerCase();
    if (firstWord.length >= 4 && siteTitle.indexOf(firstWord) !== -1) {
      return true;
    }
  }

  return false;
}

export function matchesSearchQuery(
  entry: {
    issuer?: string;
    account?: string;
    group?: string;
    note?: string;
  },
  rawQuery: string
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return true;
  }
  const tokens = query.split(/\s+/);
  const haystack = `${entry.issuer || ""} ${entry.account || ""} ${
    entry.group || ""
  } ${entry.note || ""}`.toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export async function getCurrentTab() {
  const currentWindow = await chrome.windows.getCurrent();
  const queryOptions = { active: true, windowId: currentWindow.id };
  // `tab` will either be a `tabs.Tab` instance or `undefined`.
  const [tab] = await chrome.tabs.query(queryOptions);
  return tab;
}

interface TabWithIdAndURL extends chrome.tabs.Tab {
  id: number;
  url: string;
}

export function okToInjectContentScript(
  tab: chrome.tabs.Tab
): tab is TabWithIdAndURL {
  return (
    tab.id !== undefined &&
    tab.url !== undefined &&
    (tab.url.startsWith("https://") ||
      tab.url.startsWith("http://") ||
      tab.url.startsWith("file://"))
  );
}

export function getNextDefaultIssuer(
  entries: Array<{ issuer?: string }>,
  base = "OTP"
): string {
  const taken = new Set(
    entries.map((e) => (e.issuer || "").trim().toLowerCase()).filter(Boolean)
  );
  if (!taken.has(base.toLowerCase())) {
    return base;
  }
  let n = 1;
  while (taken.has(`${base}${n}`.toLowerCase())) {
    n++;
  }
  return `${base}${n}`;
}

export function resolveTheme(rawTheme?: string): string {
  if (rawTheme === "darknp") {
    return "graphite";
  }
  if (rawTheme === "auto") {
    const systemDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    return systemDark ? "dark" : "normal";
  }
  if (
    rawTheme === "dark" ||
    rawTheme === "graphite" ||
    rawTheme === "normal" ||
    rawTheme === "accessibility"
  ) {
    return rawTheme;
  }
  if (rawTheme === "simple" || rawTheme === "flat" || rawTheme === "compact") {
    return "normal";
  }
  return "dark";
}

export function applyDocumentTheme(rawTheme?: string): void {
  if (typeof document === "undefined") {
    return;
  }
  const resolved = resolveTheme(rawTheme);
  const root = document.documentElement;
  root.classList.remove(
    "theme-dark",
    "theme-graphite",
    "theme-normal",
    "theme-accessibility"
  );
  root.classList.add(`theme-${resolved}`);
}

export async function injectContentScript(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["/dist/content.js"],
  });
  await chrome.scripting.insertCSS({
    target: { tabId },
    files: ["/css/content.css"],
  });
}

export async function startTabQrCapture(
  tab: TabWithIdAndURL
): Promise<boolean> {
  await injectContentScript(tab.id);
  if (chrome.storage?.session?.set) {
    await chrome.storage.session.set({ captureTabId: tab.id });
  }
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id, { action: "capture" }, (result) => {
      if (chrome.runtime?.lastError) {
        resolve(false);
        return;
      }
      resolve(result === "beginCapture");
    });
  });
}

/**
 * Adds a subtle rubber-band overscroll bounce on wheel at scroll boundaries
 * by translating the inner content element so the scroll container clip stays fixed.
 */
export function attachElasticScroll(el: HTMLElement): () => void {
  let offset = 0;
  let resetTimer: ReturnType<typeof setTimeout> | null = null;

  const getTarget = (): HTMLElement | null => {
    const marked = Array.from(
      el.querySelectorAll<HTMLElement>("[data-elastic-target]")
    ).find((node) => node.offsetParent !== null);
    if (marked) {
      return marked;
    }
    const children = Array.from(el.children) as HTMLElement[];
    return (
      children.find((child) => child.offsetParent !== null) ||
      (el.firstElementChild as HTMLElement | null)
    );
  };

  const springBack = () => {
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    const target = getTarget();
    const hadOffset = offset !== 0;
    offset = 0;
    if (!target || !hadOffset) {
      if (target) {
        target.style.transition = "";
        target.style.transform = "";
      }
      return;
    }
    const cleanup = () => {
      target.style.transition = "";
      target.removeEventListener("transitionend", cleanup);
    };
    target.addEventListener("transitionend", cleanup);
    target.style.transition = "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)";
    target.style.transform = "";
  };

  const onWheel = (e: WheelEvent) => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    if (
      el.closest(".is-editing") ||
      document.body.querySelector(".entry-dragging")
    ) {
      if (offset !== 0) {
        springBack();
      }
      return;
    }

    if (el.scrollHeight <= el.clientHeight + 1) {
      if (offset !== 0) {
        springBack();
      }
      return;
    }

    const target = getTarget();
    if (!target || Math.abs(e.deltaY) < 1) {
      return;
    }

    const atTop = el.scrollTop <= 0 && e.deltaY < 0;
    const atBottom =
      el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && e.deltaY > 0;

    if (!atTop && !atBottom) {
      if (offset !== 0) {
        springBack();
      }
      return;
    }

    const resistance = 1 - Math.min(0.85, Math.abs(offset) / 18);
    const delta = e.deltaY * 0.14 * resistance;
    offset = Math.max(-14, Math.min(14, offset + delta));
    target.style.transition = "none";
    target.style.transform = `translate3d(0, ${-offset.toFixed(1)}px, 0)`;

    if (resetTimer) {
      clearTimeout(resetTimer);
    }
    resetTimer = setTimeout(springBack, 80);
  };

  el.addEventListener("wheel", onWheel, { passive: true });
  el.addEventListener("mouseleave", springBack);
  return () => {
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("mouseleave", springBack);
    springBack();
  };
}
