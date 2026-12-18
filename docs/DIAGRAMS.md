# C++ class diagrams

Open **Practice → Class diagrams**. Paste a self-contained C++ file, reuse the editor draft, or try the four-type example. Choose C++17, C++20, or C++23 and select **Generate diagram**. Cpp Lab uses its bundled Clang offline and never runs the pasted program.

- Each card shows the type name, fields, and methods. `+` is public, `−` is private, and `#` is protected. Underlining marks static members. Select a card heading to collapse or reopen its members. Enums show their named values.
- A solid line with a hollow triangle points from a derived class to its base. A dashed line points from a class to a type used by one of its fields, including types in containers. This is a type reference, not a claim about ownership, multiplicity, or object lifetime.
- **Find a type** jumps to a card. Use **Fit** for the full diagram or the zoom buttons to read details. Swipe on a phone or drag from the open canvas on a computer. **Show relationship list** gives the links as text.
- **Diagram to code** creates a separate skeleton from class/struct cards, members, and multiple base classes. It does not rewrite the source used to generate a diagram. Add method bodies and any required headers in the editor.

The parser shows up to 20 named types in one draft of up to 24,000 characters. Define your project types in the draft rather than relying on separate project files. Standard-library headers are bundled. Macro-generated and local classes, unions, and specialized templates are not promised. Unresolved external bases are listed on the card without an arrow.
