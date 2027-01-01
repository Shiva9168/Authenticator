# AuthCycle <img align="right" width="88" height="88" src="./images/icon.svg" alt="AuthCycle logo">

> Two-factor authentication (TOTP, HOTP, Steam Guard, Battle.net) in your browser.

Maintained fork of [Authenticator-Extension/Authenticator](https://github.com/Authenticator-Extension/Authenticator) ([authenticator.cc](https://authenticator.cc)).

- **Documentation:** [authcycle.nyxkos.com](https://authcycle.nyxkos.com/)
- **Releases:** [github.com/Shiva9168/Authenticator/releases](https://github.com/Shiva9168/Authenticator/releases)

## Install

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Add_to_Chrome-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/jepgdfihnhhjhbcljghedaafdpdmapee)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/Edge_Add--ons-Add_to_Edge-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/chjjndiamihccmmgehijjoipnopdniom)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_Add--ons-Add_to_Firefox-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/en-US/firefox/addon/authcycle-2fa-authenticator/)

Manual / offline `.zip` packages are also available on [GitHub Releases](https://github.com/Shiva9168/Authenticator/releases).

## Features

- **Local Encryption:** Optional master password protects your saved accounts and cloud tokens offline (requires your current password and a 3-second hold to remove).
- **QR Scan & Autofill:** Scan QR codes directly from any webpage and autofill matching codes.
- **Side Panel / Sidebar:** Keep AuthCycle open beside webpages from the header `⋯` menu.
- **Organize & Copy Fast:** Groups, notes, category icons, search/sort (`Manual`, `A–Z`, `Z–A`), `1–9` quick copy, duplicate warnings, and **Hide Codes** masking until hovered.
- **Backups & Sync:** Encrypted file exports/imports with drag-and-drop, browser sync, and Google Drive / Dropbox backup.
- **Themes & Timers:** Light, OLED Dark, Graphite, System, and High-Contrast themes, Compact Density, and **Ring** or **Bar** timers.

Technical encryption and architecture details live in the [Security & Encryption](https://authcycle.nyxkos.com/docs/dev-security) docs.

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
