# Account continuity build

Use the production-accounts profile only for the verified existing Voice Android registration. Ordinary production, emulator APK and web exports stay guest-first and receive no injected registration from the hook. Keep accountRegistration.json empty in Git. The EAS Android pre-install hook checks the project and profile, fetches only the public Firebase client configuration from the official Hosting reserved URL, compares seven fields against the reviewed registration digest and stops on mismatch. No user data or Admin SDK credentials belong in a build. See [Firebase reserved URLs](https://firebase.google.com/docs/hosting/reserved-urls) and [EAS build variables](https://docs.expo.dev/eas/environment-variables/usage/).

Before promoting a new registration, compare it with the existing Play client and the Firebase Management API, then check the actual Android JavaScript payload. Do not use this procedure to configure a different project. The app can still open for local communication when offline. No remote model, image analysis or anonymous AI session is enabled.

Use two disposable identities in the local emulators. Verify switching accounts, late reads, existing-user sign-in, personally chosen word recovery, denied access to another account, unchanged local tiles, deletion retries and a fresh sign-in after interruption. Include a near-full board to prove exports remain available. A synthetic schema test does not demonstrate a successful Play upgrade.

Recheck the intended Play track, signing identity, account recovery, policy and deletion information, photo flow and physical offline speech before distribution. The existing production submission profile targets internal testing. Never auto-submit a build.
