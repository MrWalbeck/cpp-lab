<p align="center">
  <img src="docs/showcase/hero.png" alt="Cpp Lab. Write it. Run it. Learn it. Offline C++ for Android and Windows x64." width="100%">
</p>

<p align="center">
  <a href="https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.8"><img src="docs/showcase/badge-latest.svg" alt="Latest release: v0.1.8"></a>
  <a href="https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.8/cpp-lab-android.apk"><img src="docs/showcase/badge-android.svg" alt="Android 7.0 or later"></a>
  <a href="https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.8/cpp-lab-windows-x64-setup.exe"><img src="docs/showcase/badge-windows.svg" alt="Windows x64"></a>
</p>

# Cpp Lab

**An offline C++ workspace for learning a concept, writing a program, and seeing it run.** Built for Android and Windows x64. Free, ad-free, and no account required.

**[Get v0.1.8](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.8)** · [Install](#install) · [Watch the demo](#see-it-run) · [Tested and untested](#testing-and-limits)

## Learn, practice, and run

| Learn | Practice | Build |
| --- | --- | --- |
| **40 lessons** and a searchable Guidebook with **26 runnable C++ examples**. | **265 practice questions** and **199 numbered course labs** with sample runs and separate submission checks. | Compile offline with bundled **Clang and libc++**, get suggestions as you type, and run code with input in the terminal. |

<p align="center">
  <img src="docs/showcase/mobile-labs.png" alt="Course labs showing 199 problems and difficulty filters" width="31%">
  <img src="docs/showcase/mobile-guidebook.png" alt="Guidebook search and topic filters" width="31%">
  <img src="docs/showcase/mobile-editor.png" alt="Editor displaying the Guidebook example for reading a whole line of input" width="31%">
</p>

C++17 is selected by default. You can also choose C++20 or C++23. Your programs, progress, notes, and bookmarks stay on your device. Export a private backup if you want to keep them before an update or reinstall.

**Class diagrams:** Open **Practice → Class diagrams → Project files** to map a C++ source folder offline. Read headers and source files together, follow cross-file relationships, and see each type's file and line. There is no fixed type count. Large maps can be filtered by file. [How it works](docs/DIAGRAMS.md).

<p align="center">
  <img src="docs/showcase/project-diagram-v017.png" alt="Cpp Lab v0.1.7 class diagram showing a C++ project with 64 types and relationships between headers" width="1000">
</p>

**Optional Workspace:** In Editor, choose **Workspace → Create Workspace** to make an empty project folder. Keep nested source files together, save one file as a copy, or export the selected folder as a ZIP. The ordinary Editor and existing drafts are still available without creating a workspace. Run compiles the active source file, not the whole folder.

## See it run

Find a Guidebook example, open it as a new draft, then compile and run it. The demo uses v0.1.4 APK web assets in a phone-sized browser, with demo data and no external requests. It is not a recording from a physical Android device.

<p align="center">
  <img src="docs/showcase/guidebook-demo.gif" alt="Four steps in Cpp Lab: search the Guidebook, open the example, enter program input, and see Hello, Demo Learner in the terminal" width="760">
</p>

<details>
<summary>See the Windows editor running in the in-app terminal</summary>

<img src="docs/showcase/windows-editor.png" alt="Installed Windows v0.1.4 in Wine, showing the editor and output from the in-app compiler" width="100%">

Captured from the v0.1.4 Windows Setup running under Wine.

</details>

## Install

Both installers are under **Assets** in the [same v0.1.8 release](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.8). Use the APK or EXE, not GitHub's automatically generated source ZIP or TAR.

### Android 7.0 or later

1. [Download the APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.8/cpp-lab-android.apk) on your Android device.
2. Open it. If Android asks, allow installs from your browser or file manager. You can turn that permission back off after installation.
3. Open Cpp Lab. Before updating, you can back up your work under **Profile → Backup and restore → Export backup**.

This APK is debug-signed and is not a Play Store build. It uses the same Android signing certificate as v0.1.7. Install the update over the existing app rather than uninstalling it.

### Windows x64

1. [Download the Setup EXE](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.8/cpp-lab-windows-x64-setup.exe) on your PC.
2. Run Setup if you trust the download. It is unsigned, so Windows may warn about the publisher. Don't disable SmartScreen to install it.
3. Open **Cpp Lab** from the Start menu. Choose **In-app terminal** if asked where to run programs, or select it in Settings.

## Updating

If you are using v0.1.4 or earlier, install v0.1.8 manually. If you already have v0.1.5 through v0.1.7, open **Profile → Updates → Check for updates** to get v0.1.8. Automatic checks run when you open the app, at most once every 12 hours, and can be turned off. Cpp Lab never downloads or installs updates on its own. No checks run when the app is closed.

A newer signed release shows its notes and a download button. After verification, Android opens its installer for you to review. On Windows, open the verified Setup when you are ready. Lessons, labs, the editor and compiler still work offline if a check fails. The signed manifest under **Assets** is update metadata, not an installer.

## Testing and limits

- **Android:** The v0.1.8 APK passed package and signing checks. The Editor, Project Explorer and ZIP contents were tested in phone-size Chromium. Updating on a physical Android phone and saving ZIP files through the native file picker have not been tested. Older Android WebViews may ask for input before a run.
- **Windows:** An isolated Wine test verified that Setup upgrades v0.1.7 in place, cleans old app files and stale update downloads, and preserves drafts, progress, settings and backups. The optional native console was tested with a simulated host. This release has not been installed on a physical Windows PC in testing; native console behavior, SmartScreen and CPU-limit timing on real Windows 10/11 remain unverified.
- **Compiler:** Support for individual C++20/23 library features may vary.

## Checksums

| v0.1.8 asset | Bytes | SHA-256 |
| --- | ---: | --- |
| [Android APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.8/cpp-lab-android.apk) | 70,011,247 | `2d2387d2d660905ff32174e178177554b91a3eb74115b4103328ec1405bfecc5` |
| [Windows x64 Setup](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.8/cpp-lab-windows-x64-setup.exe) | 303,381,304 | `3217dbcfb8c882ffb70eb15de3a4ccf08f8e11830656dd032cc2381492c5f7dd` |

<details>
<summary>Checksums for earlier releases</summary>

| Release or asset | Bytes | SHA-256 |
| --- | ---: | --- |
| [v0.1.7 Android APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.7/cpp-lab-android.apk) | 77,113,765 | `6ab0e416c8b29668cdd3c148ee6de6616a2c58fd91f603a94a32ce766afcc3bd` |
| [v0.1.7 Windows Setup](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.7/cpp-lab-windows-x64-setup.exe) | 303,249,680 | `f49f075673e667ce00aac9fc86256187e074a5afd505fd1b65cadb71f2721e5e` |
| [v0.1.6 Android APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.6/cpp-lab-android.apk) | 77,109,333 | `5fde8be963bbfcca2d9e3699a27895fb2949e2e45ee14f29b5b1821483763170` |
| [v0.1.6 Windows Setup](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.6/cpp-lab-windows-x64-setup.exe) | 303,245,404 | `7a0940210415769546072b049aa210e327c3c3528ce9993e78d408c688c9a825` |
| [v0.1.5 Android APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.5/cpp-lab-android.apk) | 77,243,266 | `7f6f917c129af730fb8405d0160270e8623407df9c171cbc46d261f1e17f2985` |
| [v0.1.5 Windows Setup](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.5/cpp-lab-windows-x64-setup.exe) | 303,264,018 | `3826ebda5dfd8703db1764b72e813ed0f6a42bb3d4d103f8841e73788f14da97` |
| [v0.1.4 Android APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Android.apk) | 77,129,304 | `c9e2a19ce433a050049e07f64a9b74c2cbaeb893fa4818068627e19b79047d9c` |
| [v0.1.4 Windows Setup](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Windows-x64-Setup-Preview.exe) | 303,257,781 | `afb2155766b75f742900421bafa2a831465864ee6d2eb4a51600ca4c16f6665a` |
| [v0.1.3](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.3) | 77,141,853 | `29dd24bd904d4cfe54d4e0531289d3fc08b04bc685ef12241f7b0d48118361f9` |
| [v0.1.2](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.2) | 77,223,117 | `e31a670a0b0fdb8c331d44b11f2a7714b8b4b98374a57a14f516b808706d4f41` |
| [v0.1.1](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.1) | 77,219,034 | `bd4e39bbb186029cce6d58f89ed2e18a82632271a1622a11ea51b02507f163c4` |
| [v0.1.0-preview](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.0-preview) | 52,832,441 | `7da01c7c595f5d968adc3cee101c5378fb0933ebcfc8c8bdc92bd5ee06f0ad46` |

</details>

## Build from source

Use Node.js 22, npm and Python 3. `npm ci` installs the dependencies. `npm run dev` opens the web app locally; `npm run build` creates the offline-ready web bundle. The build fetches and prepares pinned compiler assets; the installed app does not need the internet to compile programs.

- `src/` contains the interface, editor, offline compiler integration, lessons and exercises.
- `android/` contains the Capacitor Android app. For a local debug APK, build the web bundle, run `npx cap sync android`, then run `./gradlew assembleDebug` inside `android/` with JDK 17 and Android SDK 34 installed.
- `desktop/` contains the Electron window, Windows Setup and native console source. See [compiler and packaging notes](docs/COMPILER.md).
- `scripts/` and `tests/` contain build and test workflows. See [Contributing](CONTRIBUTING.md) and [release updates](docs/UPDATES.md).

The [v0.1.8 tag](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.8) points to the source used to build its installers. Tags through v0.1.5 preserve their original release history and do not contain the full public source tree. Official packages use release credentials that are not part of the repository. Local builds do not enable the official updater unless configured with a trusted public key.

## Credits

Cpp Lab by **Syed Rameez Haider Rizvi**. The original source and documentation in this repository are under the [MIT License](LICENSE). Bundled third-party components keep their own licenses; see the [third-party notices](public/licenses/THIRD-PARTY.txt).
