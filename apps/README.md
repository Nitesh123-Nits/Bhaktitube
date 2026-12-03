# Bhakti Tube — Android, Windows, macOS & Linux apps

Installable apps for **Bhakti Tube**, built automatically by GitHub Actions (`.github/workflows/apps.yml`).

## Download

👉 **[Releases → Latest](https://github.com/Nitesh123-Nits/Bhaktitube/releases/latest)**

| Device | File | Install |
|---|---|---|
| 📱 Android | `…-Android-<version>.apk` | Open it on the phone → allow *Install unknown apps* when asked → **Install**. |
| 💻 Windows | `…-Setup-<version>.exe` | Run it. If SmartScreen shows "Windows protected your PC" → **More info → Run anyway** (not code-signed). Adds Start menu + desktop shortcuts. |
| 💻 Windows, no install | `…-Portable-<version>.exe` | Double-click to run. |
| 🍎 Mac (M1–M4) | `…-<version>-mac-arm64.dmg` | Drag to Applications. First launch: right-click → **Open** (not notarized). "Damaged" message → `xattr -cr /Applications/<App>.app` once. |
| 🍎 Mac (Intel) | `…-<version>-mac-x64.dmg` | Same as above. |
| 🐧 Linux | `…-linux-x86_64.AppImage` / `…-amd64.deb` | `chmod +x` the AppImage and run it (some distros need `libfuse2`), or `sudo apt install ./….deb`. |

## How it works

- Both apps open the live site **https://nitesh123-nits.github.io/Bhaktitube/** in their own full-screen window, so every website update reaches them automatically. No rebuild needed.
- The site's service worker keeps working inside the apps, so pages you've opened work offline. If the very first launch has no internet, a retry screen is shown.
- Links to other websites open in the phone's/PC's normal browser.
- Android uses Capacitor, generated fresh on every build from `apps/android`. Windows, macOS and Linux use Electron (`apps/desktop`).
- App data (progress, settings, saved items) lives inside each app. It is **separate from the browser/PWA copy**, so data saved in Chrome doesn't appear in the app automatically.

## Rebuilding

A new release is built when anything in `apps/` (or the workflow) changes, or manually: **Actions → Build Android & desktop apps → Run workflow**. Each build gets version `1.0.<run number>` and installs over the previous one, keeping data.

## Signing

APKs are signed with `apps/sideload.jks` (same key for all of Nitesh's apps), so updates install over old versions. That key is public in this repo, which is fine for personal sideloading but means **only install APKs from this repo's Releases page**.

For a private key (e.g. before publishing on the Play Store), add repo secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`; the workflow uses them automatically. Switching keys means uninstalling the old app once.
