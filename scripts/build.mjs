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
  const creds = fs
    .readFileSync(path.join(rootDir, "src/models/credentials.ts"), "utf8")
    .replace(/\r?\n/g, "");
  const credRegex = /^.*".+".*".+".*".+".*".+".*".+".*$/;
  if (!credRegex.test(creds)) {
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

if (platform === "prod") {
  console.log("Generating licenses file...");
  run(
    `${bin("npm-license-generator")} --out-path ./view/licenses.html --template ./scripts/licenses-template.html --error-missing=true`
  );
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
