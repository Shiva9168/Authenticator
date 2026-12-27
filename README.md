# AuthCycle <img align="right" width="88" height="88" src="./images/icon.svg" alt="AuthCycle logo">

> Two-factor authentication (TOTP, HOTP, Steam Guard, Battle.net) in your browser.

Maintained fork of [Authenticator-Extension/Authenticator](https://github.com/Authenticator-Extension/Authenticator) ([authenticator.cc](https://authenticator.cc)).

- **Documentation:** [authcycle.nyxkos.com](https://authcycle.nyxkos.com/)
- **Releases:** [github.com/Shiva9168/Authenticator/releases](https://github.com/Shiva9168/Authenticator/releases)

## Install

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Add_to_Chrome-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/jepgdfihnhhjhbcljghedaafdpdmapee)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/Edge_Add--ons-Add_to_Edge-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/chjjndiamihccmmgehijjoipnopdniom)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_Add--ons-Add_to_Firefox-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/en-US/firefox/addon/authcycle-2fa-authenticator/)

> **Note:** Chrome Web Store and Firefox Add-ons listings are currently under review. If you're using a Chromium-based browser, you can install now from [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/chjjndiamihccmmgehijjoipnopdniom) or [GitHub Releases](https://github.com/Shiva9168/Authenticator/releases).

Manual / offline `.zip` packages are also available on [GitHub Releases](https://github.com/Shiva9168/Authenticator/releases).

## Features

- **Local Encryption:** Master password protection using Argon2id (`@noble/hashes/argon2` Web Worker) and Web Crypto `HKDF` + `AES-256-GCM` (`V4`), encrypting both OTP entries and cloud backup OAuth tokens.
- **QR Scan & Autofill:** Scan QR codes directly from any tab and autofill matched codes.
- **Backups & Sync:** Password-protected file exports/imports, browser sync, and cloud backups (Google Drive, Dropbox, OneDrive).
- **Themes & Layout:** Light, Dark, Graphite, System, and High-Contrast themes, Compact Density mode, and monochrome or colored avatars.

## Build Setup

Prerequisites: **Node.js** (v20+ recommended) and **npm**.

```bash
npm install

# Build unpacked extensions
npm run chrome    # -> chrome/
npm run firefox   # -> firefox/
npm run edge      # -> edge/

# Production build
npm run prod
```

Load the generated `chrome/` directory via `chrome://extensions` with **Developer mode** enabled (or `firefox/` via `about:debugging`).

## Checks & Unit Tests

```bash
npm run typecheck   # vue-tsc --noEmit
npm run test:unit   # Mocha unit tests
```

## Acknowledgment

Forked from [Authenticator-Extension/Authenticator](https://github.com/Authenticator-Extension/Authenticator) ([authenticator.cc](https://authenticator.cc)), with thanks to its contributors and the University of Luxembourg's CISO team for their security recommendations on the upstream project.
