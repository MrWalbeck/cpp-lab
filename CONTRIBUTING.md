# Contributing to Cpp Lab

Start with a small change and use the editor or lesson it affects. Report bugs through GitHub Issues. Include the version, platform, steps to reproduce, and what you expected. Please use a small example you can share instead of a personal project, backup, or assignment upload. Report possible security issues privately when the repository offers that option; never include credentials in an issue.

## Local setup

Install Node.js 22, npm, and Python 3. Run `npm ci` and `npm run dev`. For a production web build, run `npm run build`. The toolchain is prepared at build time so the built app can compile offline. Use `npx playwright install chromium` for the browser tests, then serve the built app with the existing preview-based tests via `npm test`.

Run `npm run validate:content`, `npm run validate:questions`, and `npm run validate:labs` before changing the course banks. New labs need stable IDs, clear constraints, sample output, independent submission cases, and a model solution that passes the checks. Do not add scans, private assignments, or material you do not have permission to redistribute. For output-based tests, do not claim that a particular language construct was enforced unless the test actually checks it.

Keep signing keys, local environment files, and generated installers out of commits. Official publication is separate from running the source locally. See [release updates](docs/UPDATES.md) and [the compiler notes](docs/COMPILER.md).
