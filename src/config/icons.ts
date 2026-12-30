export interface CategoryIconDef {
  key: string;
  label: string;
  paths: string[];
}

export const CATEGORY_ICONS: CategoryIconDef[] = [
  {
    key: "mail",
    label: "Mail",
    paths: [
      "M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z",
      "m22 8-10 6L2 8",
    ],
  },
  {
    key: "cloud",
    label: "Cloud",
    paths: ["M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"],
  },
  {
    key: "code",
    label: "Code",
    paths: ["m16 18 6-6-6-6", "m8 6-6 6 6 6"],
  },
  {
    key: "shield",
    label: "Security",
    paths: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z", "m9 12 2 2 4-4"],
  },
  {
    key: "bank",
    label: "Finance",
    paths: [
      "M3 21h18",
      "M3 10h18",
      "M5 6l7-3 7 3",
      "M6 10v8",
      "M10 10v8",
      "M14 10v8",
      "M18 10v8",
    ],
  },
  {
    key: "cart",
    label: "Shopping",
    paths: [
      "M6 6h15l-1.5 9h-12z",
      "M6 6 5 3H2",
      "M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
      "M18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
    ],
  },
  {
    key: "game",
    label: "Gaming",
    paths: [
      "M6 11h4",
      "M8 9v4",
      "M15 12h.01",
      "M18 10h.01",
      "M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.61 5.5a3 3 0 0 0 5.1 2.43l2.06-2.06a2 2 0 0 1 1.41-.59h2.66a2 2 0 0 1 1.41.59l2.06 2.06a3 3 0 0 0 5.1-2.43l-.61-5.5A4 4 0 0 0 17.32 5Z",
    ],
  },
  {
    key: "server",
    label: "Server",
    paths: [
      "M4 4h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
      "M4 14h16a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Z",
      "M6 8h.01",
      "M6 17h.01",
    ],
  },
  {
    key: "globe",
    label: "Web",
    paths: [
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
      "M2 12h20",
      "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z",
    ],
  },
  {
    key: "key",
    label: "Key",
    paths: [
      "M15.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z",
      "M14.2 10.7 21 17.5",
      "m17 16 2.5 2.5",
      "m19 14 2.5 2.5",
    ],
  },
  {
    key: "briefcase",
    label: "Work",
    paths: [
      "M4 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z",
      "M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2",
      "M2 13h20",
    ],
  },
  {
    key: "user",
    label: "Personal",
    paths: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M4 20a8 8 0 0 1 16 0"],
  },
];

export const CATEGORY_ICON_MAP: Record<
  string,
  string[]
> = CATEGORY_ICONS.reduce((acc, item) => {
  acc[item.key] = item.paths;
  return acc;
}, {} as Record<string, string[]>);

export function getCategoryIconPaths(key?: string): string[] | null {
  if (!key) {
    return null;
  }
  return CATEGORY_ICON_MAP[key] || null;
}
