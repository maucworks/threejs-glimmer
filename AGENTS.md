AGENTS: Build & Style Guide
Build dev: `npm run dev` (Vite demo server).
Build prod: `npm run build` (d.ts then bundle to `dist/`).
Type check: `npx tsc --noEmit` (strict acts as lint).
Tests: `npm run test` (watch mode) or `npm run test:run` (single run).
Single test run: `npx vitest run src/__tests__/file.test.ts`.
Formatting: Prettier 2 spaces, no semicolons, single quotes, trailing commas es5.
EditorConfig: LF, UTF-8, max line length 120.
Imports: external libs → internal modules → type-only imports.
Type-only imports: prefer `import type { ... }` to reduce emit.
Naming: Classes/types PascalCase; methods/functions/vars snake_case; private may prefix `_`.
Constants: UPPER_SNAKE_CASE; extract repeated magic numbers.
Error handling: throw `Error` with clear message; bubble loader/env failures.
Async: use async/await; loaders may return `Promise<this>`.
Events: `Settings` emits `update` & `environmentTextureLoaded`; destructure `detail`.
Side effects: constructors light; heavy work in `initialize()` / readiness promises.
Resource mgmt: dispose geometries/materials/textures (see `Model._dispose_group`); clear env maps on change.
Edges: reuse threshold/conditional helpers; keep Three.js interop casts localized.
Logging: minimize `console.log`; add debug flag if verbosity needed.
Single-view: one `Glimmer` per page; `Settings` is a singleton.
PR checklist: build OK, type-check clean, Prettier run, tests updated, README public API changes noted.