# Free builds: details and troubleshooting

## Why no keystore is needed

`npx expo prebuild` generates `android/` from Expo's bare template (`expo-template-bare-minimum`).
For SDK 58 (verified against template 58.0.38), `android/app/build.gradle` contains:

```groovy
buildTypes {
    release {
        // Caution! In production, you need to generate your own keystore file.
        signingConfig signingConfigs.debug
```

The template also ships `android/app/debug.keystore`. So `./gradlew assembleRelease` produces a
**release-optimized, debug-signed** APK that installs on any phone. The CI workflow checks both
facts and fails with a clear error if a future Expo template changes them. If that happens, add a small
config plugin (`plugins/withDebugSigning.js`) that re-applies the debug signing config, and reference it in `app.json`.

Limitations of a debug-signed APK:

- Google Play rejects it. Use EAS (`--profile production`) for Play uploads.
- Everyone shares the same public debug key. That's fine for testing but not for real distribution.
- An update must be signed with the same key. Switching to an EAS-signed build means uninstalling the debug-signed one first.

## GitHub Actions workflows

| Workflow | Runner | Output | Trigger |
| --- | --- | --- | --- |
| `android-apk.yml` | ubuntu-latest | `sweet-burst-android-apk` artifact (release APK, arm64 + armv7) | push to main, manual |
| `ios-simulator.yml` | macos-latest | `sweet-burst-ios-simulator` (zipped unsigned simulator `.app`) | manual, `v*` tags |
| `server.yml` | ubuntu-latest | build + tests of `server/` | changes in `server/` |

Notes:

- Node **22** is used because Expo SDK 58 and RN 0.88 require Node `^22.13`. JDK **17** is used because RN's Gradle toolchain targets 17.
- To also run the APK in an x86_64 emulator, remove the `ORG_GRADLE_PROJECT_reactNativeArchitectures` env line.
- macOS runner minutes count 10x against private-repo quotas. Public repos are free.
- Artifacts download as a `.zip`. Unzip it to get the `.apk`.

## EAS free tier

```bash
npx eas-cli@latest login
npx eas-cli@latest init                       # links the project (writes projectId into app config)
npx eas-cli@latest build -p android --profile preview      # APK, managed keystore
npx eas-cli@latest build -p android --profile production   # AAB for Google Play
```

EAS creates the Android keystore on the first build and stores it in your Expo account.
You can download a backup with `npx eas-cli@latest credentials`.

## Installing the APK

1. Download the artifact on your phone, or on a computer and then transfer the file.
2. Open the `.apk`. Android asks you to allow installs from that app (Files, Chrome, and so on).
3. Play Protect may warn that the app is from an unknown developer. Choose *Install anyway*.
