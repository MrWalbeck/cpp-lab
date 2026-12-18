<p align="center">
  <img src="docs/showcase/hero.png" alt="Cpp Lab. Write it. Run it. Learn it. Offline C++ for Android and Windows x64." width="100%">
</p>

<p align="center">
  <a href="https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.4"><img src="docs/showcase/badge-latest.svg" alt="Latest release: v0.1.4"></a>
  <a href="https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Android.apk"><img src="docs/showcase/badge-android.svg" alt="Android 7.0 or later"></a>
  <a href="https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Windows-x64-Setup-Preview.exe"><img src="docs/showcase/badge-windows.svg" alt="Windows x64"></a>
</p>

# Cpp Lab

**An offline C++ workspace for learning a concept, writing a program, and seeing it run.** Built for Android and Windows x64. Free, ad-free, and no account required.

**[Get v0.1.4](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.4)** · [Install](#install) · [Watch the demo](#see-it-run) · [Tested and untested](#testing-and-limits)

## Learn, practice, and run

| Learn | Practice | Build |
| --- | --- | --- |
| **54 lessons** and a searchable Guidebook with **27 runnable C++ examples**. | **324 practice questions** and **199 numbered course labs** with sample runs and separate submission checks. | Compile offline with bundled **Clang and libc++**, get suggestions as you type, and run code with input in the terminal. |

<p align="center">
  <img src="docs/showcase/mobile-labs.png" alt="Course labs showing 199 problems and difficulty filters" width="31%">
  <img src="docs/showcase/mobile-guidebook.png" alt="Guidebook search and topic filters" width="31%">
  <img src="docs/showcase/mobile-editor.png" alt="Editor displaying the Guidebook example for reading a whole line of input" width="31%">
</p>

C++17 is selected by default. You can also choose C++20 or C++23. Your programs, progress, notes, and bookmarks stay on your device. Export a private backup if you want to keep them before an update or reinstall.

## See it run

Find a Guidebook example, open it as a new draft, then compile and run it. The demo uses the published APK's web assets in a phone-sized browser, with demo data and no external requests. It is not a recording from a physical Android device.

<p align="center">
  <img src="docs/showcase/guidebook-demo.gif" alt="Four steps in Cpp Lab: search the Guidebook, open the example, enter program input, and see Hello, Demo Learner in the terminal" width="760">
</p>

<details>
<summary>See the Windows editor running in the in-app terminal</summary>

<img src="docs/showcase/windows-editor.png" alt="Installed Windows v0.1.4 in Wine, showing the editor and output from the in-app compiler" width="100%">

Captured from the installed Windows Setup running under Wine.

</details>

## Install

Both installers are under **Assets** in the [same v0.1.4 release](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.4). Use the APK or EXE, not GitHub's automatically generated source ZIP or TAR.

### Android 7.0 or later

1. [Download the APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Android.apk) on your Android device.
2. Open it. If Android asks, allow installs from your browser or file manager. You can turn that permission back off after installation.
3. Open Cpp Lab. Before updating, you can back up your work under **Profile → Backup and restore → Export backup**.

This APK is debug-signed and is not a Play Store build.

### Windows x64

1. [Download the Setup EXE](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Windows-x64-Setup-Preview.exe) on your PC. The filename still says `Preview` because it is the original Setup.
2. Run Setup if you trust the download. It is unsigned, so Windows may warn about the publisher. Don't disable SmartScreen to install it.
3. Open **Cpp Lab** from the Start menu. Choose **In-app terminal** if asked where to run programs, or select it in Settings.

## Testing and limits

- **Android:** The exact published APK passed package and browser checks. This version has not been installed on a physical phone in our testing. Older Android WebViews may ask for input before the run instead of prompting while it runs.
- **Windows:** Setup, the in-app terminal, and uninstall were tested under Wine. The bundled Rust console worked when tested separately, but launching it from the app crashed the app window in Wine. The full app and native-console handoff, SmartScreen, Windows Terminal behavior, and CPU-limit timing remain unverified on real Windows 10/11. Only run code you trust in the native console: it has your Windows account's permissions.
- **Updates and compiler:** In-app updates are disabled in these builds. Get new versions from GitHub Releases. Support for individual C++20/23 library features may vary.

## Checksums

| v0.1.4 asset | Bytes | SHA-256 |
| --- | ---: | --- |
| [Android APK](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Android.apk) | 77,129,304 | `c9e2a19ce433a050049e07f64a9b74c2cbaeb893fa4818068627e19b79047d9c` |
| [Windows x64 Setup](https://github.com/MrWalbeck/cpp-lab/releases/download/v0.1.4/Cpp-Lab-0.1.4-Windows-x64-Setup-Preview.exe) | 303,257,781 | `afb2155766b75f742900421bafa2a831465864ee6d2eb4a51600ca4c16f6665a` |

<details>
<summary>Checksums for older Android releases</summary>

| Release | APK bytes | SHA-256 |
| --- | ---: | --- |
| [v0.1.3](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.3) | 77,141,853 | `29dd24bd904d4cfe54d4e0531289d3fc08b04bc685ef12241f7b0d48118361f9` |
| [v0.1.2](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.2) | 77,223,117 | `e31a670a0b0fdb8c331d44b11f2a7714b8b4b98374a57a14f516b808706d4f41` |
| [v0.1.1](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.1) | 77,219,034 | `bd4e39bbb186029cce6d58f89ed2e18a82632271a1622a11ea51b02507f163c4` |
| [v0.1.0-preview](https://github.com/MrWalbeck/cpp-lab/releases/tag/v0.1.0-preview) | 52,832,441 | `7da01c7c595f5d968adc3cee101c5378fb0933ebcfc8c8bdc92bd5ee06f0ad46` |

</details>

## Credits

Cpp Lab by **Syed Rameez Haider Rizvi**. This repository hosts the official downloads and documentation; it does not publish the app source. Free to download is not an open-source license. Bundled third-party components retain their own licenses.
