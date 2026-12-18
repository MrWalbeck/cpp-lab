# Offline compiler

Cpp Lab embeds YoWASP's Clang/LLD 22.1.6: https://codeberg.org/YoWASP/clang. The app compiles C++ to WebAssembly locally, then runs the result in a separate worker. It ships WASI SDK 33 headers and static libraries for exception support: https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-33. Code and input are never sent to a compiler service. The first source build downloads the pinned sysroot and checks its SHA-256 before packing the platform assets. Installing/running the assembled app does not download the toolchain.

- Standards: C++17 is the default. C++20 and C++23 modes are selectable. See https://clang.llvm.org/cxx_status.html for language implementation limits. Modes aren't guarantees that every library or platform feature works.
- The preloaded-input runner is single-file and targets WASI Preview 1. Code gets stdin, stdout and stderr, a fresh 64 MiB linear-memory limit, and no disk, network, device or Android API access. Native OS APIs, threads, multiple files and interactive stdin aren't supported here. The run stops after 5 seconds or when Stop is pressed. Output is capped at 32 KiB.
- C++ exceptions use WASI SDK 33's exception-enabled libc++, libc++abi and libunwind when the installed WebView passes an engine-level test for the newer WebAssembly exception instructions; older engines use the non-exception toolchain. Recent Chromium has been tested, physical Android WebView performance and compatibility have not.
- Live diagnostics use Clang syntax checks in an idle worker, and completions use Clang at the cursor. Autocomplete is off by default. Snippets are separate from semantic completions. The Format button uses an offline build of LLVM clang-format: https://github.com/wasm-fmt/clang-format.
- The compiler worker keeps up to six recent exact-source/standard executables (8 MiB of executable bytes total). Input changes do not require recompiling. Edited code is still compiled, not assumed unchanged. A worker can stay warm for one minute after leaving the editor. The editor starts loading on open; after app startup a short idle delay allows preloading on devices reporting at least 4 GB and not in Data Saver. Resume with a normal compile when preloading is unavailable.
- A build-time iostream precompiled header is bundled for C++17 with Wasm exception support when the draft starts exactly with `#include <iostream>`. It preserves the original include and source lines; if the file is unavailable, not compatible or Clang emits diagnostics, the worker runs Clang normally. Other headers/standards do not use this optimization.
- Trace debugging and live input are separate from ordinary Run. See below for limits.

## Live input and trace debugging

Normal Run starts with all stdin supplied up front. The optional live-input mode uses WebAssembly JS Promise Integration when the installed WebView supports it. It streams prompts, waits for a line or explicit EOF, and pauses the normal execution timer while the program is waiting for the student. The input wait times out after three minutes. Turn live input off on older WebViews; preloaded input still works.

Debugging uses a separate build of the same C++ source. It adds bounded trace events to the compiler-generated LLVM IR, then executes the WebAssembly and replays the recorded source locations. Breakpoints select recorded visits to a line; pressing Step Back does not run a program in reverse. It shows the active user call stack, supported initialized local scalar values, pointer addresses, and output accumulated so far. It does not dereference pointers or show an arbitrary heap, object internals or globals. Large and unusual programs may not yield a complete trace. Live input is not used in debugger mode.

## Compiler timing, December 2026

For a small C++17 iostream example on local loopback Chromium 159 (six fresh contexts, three with no preload and three after preload), measure from posting a job to receiving the worker reply, with program execution excluded:

| Stage | Time |
| --- | ---: |
| Original cold load + first build | 4.52–4.81 s |
| Optimized immediate first build on new worker | 2.83–3.03 s |
| Background preload (when completed before Run) | 1.46–1.52 s |
| First build after that preload | 1.34–1.36 s |
| Edited builds for the matching C++17 example | 0.32–0.43 s |
| Exact same or revisited compiled source | 0–6 ms |

The original cold breakdown was ~1.6–1.8 s to load and initialize the resources and ~2.9–3.0 s for the first compile/link. Other patterns, including a first C++20 build, can still take several seconds. Browser timings do not predict performance on a phone. Run `npm run build` then `node scripts/benchmark-runner.mjs` for the current worker; `scripts/benchmark-compiler.mjs` measures the underlying compiler without the optimized path. Use `CHROME_PATH` to select a local Chromium binary if needed.

A native ARM64 Clang frontend could compile to the same Wasm runner later, but needs an Android-targeted LLVM/Clang/LLD build and an APK-packaged bridge, cross-version diagnostics/compatibility tests and measurements on real phones. Android 10+ targets cannot directly execute files from writable app storage: https://developer.android.com/about/versions/10/behavior-changes-10. Do not run student-generated binaries with the app's Android process privileges; keep the Wasm execution boundary. There is no native compiler path on Android.

## Windows native preview

The Windows x64 preview may bundle LLVM-MinGW 20261215 (Clang/LLD 23.1.8 with libc++, UCRT): https://github.com/mstorsjo/llvm-mingw/releases/tag/20261215 . Packaging pins the SHA-256 of both the Windows x64 archive and the Ubuntu 22.04 x64 cross-toolchain archive used for the job helper. Do not install either toolchain on the user's system; the packaged compiler runs from app resources. No network is needed for either Windows engine.

Native execution stays off until explicitly enabled in Settings and confirmed in a Windows dialog. It applies only to manually run editor drafts with input supplied in advance. Code runs with the Windows user's file and network permissions; it is not a security sandbox. The app does not automatically run an opened file. It starts each run in a fresh working directory, with no shell command, and reserves a Windows Job Object that closes on Stop, timeout or runner exit. Terminated jobs end their associated child processes. The output collector accepts up to 32 KiB. The prior identical compiled program can be reused from bounded in-memory cache without reusing a working directory. A failed application start can fall back to the isolated runner; compiler errors and an already-running program's failures do not rerun.

Live input, debugger, course and lab checks, completion, symbols, and Android remain on isolation. The native preview does not ship or automatically create a native PCH; the existing WASM prewarm and PCH remain. An experimental native iostream PCH was timed separately and is not part of the delivered path.
