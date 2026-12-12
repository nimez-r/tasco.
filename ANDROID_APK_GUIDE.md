# Building the tasco. Release Android APK (Offline-Ready)

`capacitor.config.ts` bundles the compiled `dist/` web app directly inside the APK (`webDir: 'dist'`, with no remote `server.url`) so tasco. launches immediately and works offline on Android.

## Option A: Automated Cloud Build via GitHub Actions (No Android Studio Required)

1. Push the contents of `tasco-android-kit.zip` (including `.github/workflows/build-mobile.yml`) to your GitHub repository (`main` or `master` branch).
2. Open the **Actions** tab in your GitHub repository.
3. Wait for **Build tasco. Mobile Apps (Release APK & IPA)** to turn green.
4. Scroll down to **Artifacts** and download **`tasco-release-apk`** (extracts to **`app-release.apk`**).
5. Optional: Add repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASS` if you want to sign with your own Play Store upload key; otherwise the workflow automatically signs `app-release.apk` with a release keystore so it installs directly on any Android device.

---

## Option B: One-Command Local Release Build (macOS / Linux / Windows Git Bash)

Prerequisites:
- Node.js 20+
- Java JDK 21 (or 17+)
- Android Studio / Android SDK (`ANDROID_HOME` set)

Run from the extracted `tasco-android-kit` folder:

```bash
chmod +x build-apk.sh
./build-apk.sh
```

The signed release APK will be output to:
`android/app/build/outputs/apk/release/app-release.apk`

---

## Option C: Windows + Android Studio Manual Steps

```powershell
npm install --legacy-peer-deps
npm run build
npm install --no-save --legacy-peer-deps @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npm run icons:sync
npx cap open android
```

Running `npm run icons:sync` installs both the **Light mode** and **Dark mode** `tasco.` launcher icons into Android (`values` / `values-night` + `mipmap-*` / `mipmap-night-*`) before you build the APK in Android Studio.

