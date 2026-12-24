import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const platform = process.argv[2];
const validPlatforms = ["chrome", "firefox", "edge", "test", "prod"];

if (!validPlatforms.includes(platform)) {
  console.error(
    "Invalid platform type. Supported platforms are 'chrome', 'firefox', 'edge', 'test', and 'prod'"
  );
  process.exit(1);
}

const rootDir = process.cwd();
const binDir = path.join(rootDir, "node_modules", ".bin");
const ext = process.platform === "win32" ? ".cmd" : "";

function run(cmd, options = {}) {
  execSync(cmd, { stdio: "inherit", cwd: rootDir, ...options });
}

function bin(name) {
  return `"${path.join(binDir, name + ext)}"`;
}

function rmDir(target) {
  fs.rmSync(path.join(rootDir, target), { recursive: true, force: true });
}

function copyRecursive(src, dest) {
  fs.cpSync(src, dest, { recursive: true, force: true });
}

console.log("Removing old build files...");
for (const dir of [
  "build",
  "dist",
  "firefox",
  "chrome",
  "edge",
  "release",
  "test",
]) {
  rmDir(dir);
}

console.log("Checking style...");
const prettierTargets =
  '"src/**/*.ts" "src/**/*.vue" "sass/*.scss"';
try {
  execSync(`${bin("prettier")} --end-of-line auto --check ${prettierTargets}`, {
    stdio: "ignore",
    cwd: rootDir,
  });
} catch {
  run(`${bin("prettier")} --end-of-line auto --write ${prettierTargets}`);
}

run(`${bin("eslint")} . --ext .js,.ts`);

try {
  const creds = fs.readFileSync(
    path.join(rootDir, "src/models/credentials.ts"),
    "utf8"
  );
  const featuresSrc = fs.readFileSync(
    path.join(rootDir, "src/config/features.ts"),
    "utf8"
  );
  const oneDriveEnabled = /oneDriveBackup\s*:\s*true/.test(featuresSrc);
  const hasField = (section, key) => {
    const sectionMatch = creds.match(
      new RegExp(`${section}\\s*:\\s*\\{([\\s\\S]*?)\\}`)
    );
    if (!sectionMatch) {
      return false;
    }
    return new RegExp(`${key}\\s*:\\s*"[^"]+"`).test(sectionMatch[1]);
  };
  const ok =
    hasField("drive", "client_id") &&
    hasField("drive", "client_secret") &&
    hasField("dropbox", "client_id") &&
    (!oneDriveEnabled ||
      (hasField("onedrive", "client_id") &&
        hasField("onedrive", "client_secret")));
  if (!ok) {
    if (platform === "prod") {
      console.error("\x1b[33mError: Missing info in credentials.ts\x1b[0m");
      process.exit(1);
    } else {
      console.warn("\x1b[33mWarning: Missing info in credentials.ts\x1b[0m");
    }
  }
} catch {
  console.warn("Could not read src/models/credentials.ts");
}

console.log("Compiling...");
if (platform === "prod") {
  run(`${bin("webpack")} --config webpack.prod.js`);
} else if (platform === "test") {
  run(`${bin("webpack")} --config webpack.dev.js`);
  run(
    `${bin("tsc")} --target ES2015 --esModuleInterop --moduleResolution nodenext --module nodenext --skipLibCheck scripts/test-runner.ts`
  );
} else {
  run(`${bin("webpack")}`);
}

run(`${bin("sass")} sass:css`);
fs.copyFileSync(
  path.join(rootDir, "sass/DroidSansMono.woff2"),
  path.join(rootDir, "css/DroidSansMono.woff2")
);
copyRecursive(path.join(rootDir, "sass/fonts"), path.join(rootDir, "css/fonts"));
fs.copyFileSync(
  path.join(rootDir, "sass/mocha.css"),
  path.join(rootDir, "css/mocha.css")
);

const licensesPath = path.join(rootDir, "view/licenses.html");
const licensesTemplatePath = path.join(rootDir, "scripts/licenses-template.html");
const shouldGenerateLicenses =
  platform === "prod" ||
  !fs.existsSync(licensesPath) ||
  fs.statSync(licensesTemplatePath).mtimeMs > fs.statSync(licensesPath).mtimeMs;

function cleanLicensesHtml(filePath) {
  const pkgJson = JSON.parse(
    fs.readFileSync(path.join(rootDir, "package.json"), "utf8")
  );
  const runtimeDeps = new Set(
    Object.keys(pkgJson.dependencies || {}).filter((d) => !d.startsWith("@types/"))
  );

  const html = fs.readFileSync(filePath, "utf8");
  const itemRegex = /<details class="license-item">[\s\S]*?<\/details>/g;
  const items = html.match(itemRegex);
  if (!items || items.length === 0) {
    return;
  }

  const pkgLinkRegex = /<span>((?:<a [^>]+>)?([^<]+)(?:<\/a>)?)(?:,&#160;)?<\/span>/g;
  const byLicenseText = new Map();

  for (const item of items) {
    const pkgsMatch = item.match(
      /<span class="license-pkgs">([\s\S]*?)<\/span>\s*<\/summary>/
    );
    const textMatch = item.match(/<blockquote>([\s\S]*?)<\/blockquote>/);
    if (!pkgsMatch || !textMatch) {
      continue;
    }

    const licenseText = textMatch[1].trim();
    const normKey = licenseText.replace(/\s+/g, " ");
    const pkgMap = byLicenseText.get(normKey)?.pkgs || new Map();

    let m;
    pkgLinkRegex.lastIndex = 0;
    while ((m = pkgLinkRegex.exec(pkgsMatch[1])) !== null) {
      const anchorHtml = m[1];
      const name = m[2].replace(/&#x2F;/g, "/").trim();
      if (runtimeDeps.has(name) && !pkgMap.has(name)) {
        pkgMap.set(name, anchorHtml);
      }
    }

    if (pkgMap.size > 0 && !byLicenseText.has(normKey)) {
      byLicenseText.set(normKey, { pkgs: pkgMap, text: licenseText });
    }
  }

  const rendered = Array.from(byLicenseText.values())
    .map(({ pkgs, text }) => {
      const entries = Array.from(pkgs.values());
      const spans = entries
        .map((anchor, i) =>
          i < entries.length - 1
            ? `<span>${anchor},&#160;</span>`
            : `<span>${anchor}</span>`
        )
        .join("");
      return `      <details class="license-item">
        <summary>
          <span class="license-pkgs">
            ${spans}
          </span>
        </summary>
        <blockquote>${text}</blockquote>
      </details>`;
    })
    .join("\n");

  const updated = html.replace(
    /(<div class="licenses licenses-list">)[\s\S]*?(<\/div>\s*<\/main>)/,
    `$1\n${rendered}\n    $2`
  );
  fs.writeFileSync(filePath, updated, "utf8");
}

if (shouldGenerateLicenses) {
  console.log("Generating licenses file...");
  run(
    `${bin("npm-license-generator")} --out-path ./view/licenses.html --template ./scripts/licenses-template.html --error-missing=true`
  );
  cleanLicensesHtml(licensesPath);
}

function postCompile(targetPlatform, destParent = rootDir) {
  const targetDir = path.join(destParent, targetPlatform);
  fs.mkdirSync(targetDir, { recursive: true });

  for (const item of ["dist", "css", "images", "_locales", "LICENSE", "view"]) {
    copyRecursive(path.join(rootDir, item), path.join(targetDir, item));
  }

  const manifestName =
    platform === "test"
      ? `manifest-${targetPlatform}-testing.json`
      : `manifest-${targetPlatform}.json`;
  fs.copyFileSync(
    path.join(rootDir, "manifests", manifestName),
    path.join(targetDir, "manifest.json")
  );

  if (targetPlatform === "chrome" || targetPlatform === "edge") {
    fs.copyFileSync(
      path.join(rootDir, "manifests/schema-chrome.json"),
      path.join(targetDir, "schema.json")
    );
  }

  fs.copyFileSync(
    path.join(rootDir, "manifests/manifest-pwa.json"),
    path.join(targetDir, "manifest-pwa.json")
  );
}

if (platform === "prod") {
  const releaseDir = path.join(rootDir, "release");
  fs.mkdirSync(releaseDir, { recursive: true });
  for (const p of ["chrome", "firefox", "edge"]) {
    postCompile(p, releaseDir);
  }
} else if (platform === "test") {
  const testDir = path.join(rootDir, "test");
  fs.mkdirSync(testDir, { recursive: true });
  for (const p of ["chrome", "firefox"]) {
    postCompile(p, testDir);
  }
} else {
  postCompile(platform);
}

console.log("\x1b[32mDone!\x1b[0m");
