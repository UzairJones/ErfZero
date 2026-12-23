<!-- order: 3 -->
# Installation

## Install

There are two ways to run ErfZero on Windows (64-bit). Both are built into the `release` folder (see *Building from source* below).

| File | Use it when |
| --- | --- |
| `ErfZero-Setup-1.1.1.exe` | You want a normal installation with Start-menu and desktop shortcuts, and `.erf` project files that open with a double-click. It installs per user, so administrator rights are not needed. |
| `ErfZero-Portable-1.1.1.exe` | You want to run it without installing, for example from a USB drive. The first start takes a few seconds longer while it unpacks. |

The installer is not code-signed. Windows SmartScreen may show *Windows protected your PC*. Choose **More info › Run anyway** if you trust the file's source.

## Where your data is kept

| What | Where |
| --- | --- |
| Projects | Wherever you save them (`.erf` files, Documents by default). Files from earlier versions (`.erfz`) open too. |
| Preferences, window size, recent files, your saved default library | `%APPDATA%\ErfZero\` (`prefs.json`, `window.json`, `recent.json`, `library.json`) |
| Automatic recovery copy | `%APPDATA%\ErfZero\autosave.erf` |

To reset ErfZero to its first-run state, close it and delete `%APPDATA%\ErfZero`. You will lose your preferences and saved library; your projects are not affected.

## Uninstall

Use **Windows Settings › Apps › Installed apps › ErfZero › Uninstall**. The portable version is a single file: delete it. Neither removes your projects or `%APPDATA%\ErfZero`.

## Building from source

You need [Node.js](https://nodejs.org) 20 or newer (tested with 24.14) and Git. No other tools are needed: Electron, Vite and the packager are installed by npm.

```bash
npm install          # install dependencies (downloads Electron, ~120 MB)
npm run dev          # development: Vite dev server + Electron with hot reload
npm start            # production build of the UI, then run it in Electron
npm test             # unit tests (Vitest)
npm run e2e          # end-to-end tests that drive the real app (Playwright)
npm run dist         # Windows installer + portable exe in release/
npm run dist:dir     # unpacked app in release/win-unpacked (fastest)
npm run dist:test    # the same app in release-test/, with the Node inspector left on so test tools can drive it
```

Developer details are in the [Developer guide](reference/architecture.md).
