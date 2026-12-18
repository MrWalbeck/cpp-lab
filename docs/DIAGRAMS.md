# C++ class diagrams

Open **Practice → Class diagrams**. Paste a self-contained C++ file, reuse the editor draft, or try the four-type example. Choose C++17, C++20, or C++23 and select **Generate diagram**. Cpp Lab uses its bundled Clang offline and never runs the pasted program.

- Each card shows the type name, fields, and methods. `+` is public, `−` is private, and `#` is protected. Underlining marks static members. Select a card heading to collapse or reopen its members. Enums show their named values.
- A solid line with a hollow triangle points from a derived class to its base. A dashed line points from a class to a type used by one of its fields, including types in containers. This is a type reference, not a claim about ownership, multiplicity, or object lifetime.
- **Find a type** jumps to a card. Use **Fit** for the full diagram or the zoom buttons to read details. Swipe on a phone or drag from the open canvas on a computer. **Show relationship list** gives the links as text.
- **Diagram to code** creates a separate skeleton from class/struct cards, members, and multiple base classes. It does not rewrite the source used to generate a diagram. Add method bodies and any required headers in the editor.

## Read a project

1. In **Class diagrams**, choose **Project files → Choose folder** to preserve subfolders, or **Add files** for a flat set of headers and source files. Try **Use example project** to see the workflow without importing files.
2. Select the C++ standard and **Analyze project**. Cpp Lab reads C++ translation units and local includes together. For a header-only folder it reads the headers. Duplicate references to the same header are merged.
3. Find a type or show types from one file to zoom in on a larger map. Cards show the file and line of each definition. On large maps, cards start collapsed; use a card heading or **Show members** to open them.

There is no fixed type count. A workspace holds up to 8 MB of C++ source text; build outputs and non-C++ files are ignored. The folder picker depends on your device and file provider. If it is unavailable, you can select several files with **Add files**. Local quoted includes resolve relative to their file; the project root and conventional `include`, `headers`, and `src` folders are searched too. Header paths and filename casing must match the source.

The analyzer runs offline with bundled standard-library headers. It does not run CMake, build scripts, or code, use compiler flags from another project, resolve missing external SDKs, or parse every specialized template, local type, or macro-generated type. It reports missing dependencies and shows independently parsed parts when a file cannot be read. Unresolved external bases stay listed on the card without an arrow.
