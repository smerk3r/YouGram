# YouGram

Android-first messenger prototype with YouGram branding and nickname-only local entry.

## Current status

- No phone number or SMS flow.
- Nickname entry (3–24 Latin letters, digits, underscore).
- Local profile persistence on one device.
- `smerk` displays an OWNER badge and a demo owner screen.
- Chat list is currently sample UI; messages, accounts, and admin actions are not connected to a backend.

> Security note: the current owner check is client-side demonstration logic only. Do not deploy it as a real admin system. Before production, add server-side identity verification, protected owner role assignment, database, realtime messaging, abuse controls, and secure session handling. A nickname alone cannot prove account ownership.

## Build

Open this repository in Android Studio, or run `gradle assembleDebug` with JDK 17 and Android SDK 35 installed.

The GitHub Actions workflow builds a debug APK and uploads it as an artifact.

## Source APK

The supplied TeleMineX APK is a compiled Telegram-derived binary, not an editable Android source project. This repository starts a fresh YouGram implementation; it does not claim to be a direct modification of that APK.
