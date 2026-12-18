# App and course updates

Android and Windows check the same Latest GitHub release at `MrWalbeck/cpp-lab`. The regular app needs no connection. In an enabled build a background check starts shortly after launch, at most once every 12 hours. You can turn it off or check manually in Updates. Nothing is downloaded or installed until you choose it. This does not add tracking, login, or sync. An interrupted or unavailable check cannot block learning or compilation.

## Build a candidate

- `VITE_CPP_LAB_ENABLE_UPDATES=true` enables the updater when the public trust key is present. Leave it unset for disabled development builds.
- `VITE_CPP_LAB_UPDATE_KEY` is the base64 DER SPKI **public** key for the project’s ECDSA P-256 release-metadata signing key. The private key must stay secured by the release owner, out of app builds, Git and chat. Fixture keys are only for QA. An app pinned to a fixture key is not publishable.
- `VITE_CPP_LAB_VERSION` is the numeric app version, e.g. `0.1.5`. `CPP_LAB_ANDROID_VERSION_CODE` must increase (v0.1.4 used `5`). Use identical repo, app version and public-key settings when building the web assets, running Gradle and packaging the Windows installer.
- `VITE_CPP_LAB_GITHUB_REPO` is optional for isolated QA; use the canonical production repo when publishing. `release-target.json` supplies the default.

Android's downloader checks the release digest and file size, the installed package ID, exact APK signer and a higher version code. Android then asks the user itself to approve installation. The existing sideload release uses its established APK signer; changing that signer will block upgrades for existing users. On Windows the main process, not the page, validates the signed manifest and the downloaded installer. Download and Open Setup are separate, and Windows Setup opens only after a native confirmation. Windows can still display SmartScreen or publisher warnings. A signed manifest does not Authenticode-sign the EXE. Do not bypass OS warnings.

## Next-release checklist

1. Keep the canonical GitHub repository and Latest stable release. The tag must be `v` plus the manifest’s exact `appVersion`. Avoid pointers to raw branch files.
2. Produce and verify the APK and Windows Setup, with canonical upload names `cpp-lab-android.apk` and `cpp-lab-windows-x64-setup.exe`. An optional plain JSON course pack uses `cpp-lab-content.json`. Public release notes can explain changes in normal GitHub text; the app displays them as text, never HTML.
3. Create `cpp-lab-manifest.json` against those exact bytes. The ECDSA envelope contains `payload` and `signature` as base64url fields. The release signer emits a signed size and SHA-256 for each supplied asset.

   ```sh
   node scripts/sign-update.mjs \
     --key /secure/owner-managed/key.pem --repo MrWalbeck/cpp-lab \
     --tag v0.1.5 --version 0.1.5 --min-app 0.1.5 \
     --apk path/to/cpp-lab-android.apk \
     --windows path/to/cpp-lab-windows-x64-setup.exe \
     --output cpp-lab-manifest.json
   ```

   Use `--content` to add a course pack. This writes metadata locally and publishes nothing. Have the release owner confirm the trusted public key before packaging.
4. Verify byte hashes and explicit updater prompts. Test a same-signer upgrade on a real Android phone and a verified Setup handoff on Windows 10/11 before calling the updater ready. Publish only with the owner’s approval, then confirm Latest and signed-out assets. Already-installed v0.1.4 has updates disabled: it needs one manual install to join the new update channel.

## Adding lab questions later

Ship full programming labs with the app initially. Give new labs new, stable IDs, keep existing IDs for progress, and verify model solutions, sample output, independent submission checks and compiler behavior. The existing `npm run validate:labs` checks the bundled bank. A signed course pack can also ship notes and quiz-only questions separately; it never executes code on sync, does not replace built-in labs, and is downloaded only when a learner chooses it. Notes use IDs, titles, bodies and chapter numbers; quiz entries use the validated `Question` schema. Keep the version monotonic and never replace personal work. Full executable lab packs would require their own reviewed schema and grader tests; do not pass them through the quiz pack.

## Local checks

`node --test tests/updates.test.mjs tests/windows-updater.test.mjs` uses local signed fixtures. It covers matching and tampered releases, stable versus prerelease, replay/downgrade, bounds, wrong destinations, and download versus consent. Test on signed target devices before public rollout; passing local fixtures does not establish device-level behavior.
