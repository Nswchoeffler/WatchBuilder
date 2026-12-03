# Mod Watch Mockup Builder

Local-first browser app for designing modded watches from real parts, with strict, explained fitment checks and
true-to-scale 2D SVG drawings (1 SVG unit = 1 mm). Vite + React 19 + TypeScript 6 + Zod 4 + Dexie 4 (IndexedDB). No backend.

- **Plan and history:** `docs/ROADMAP.md`. Read it before starting a phase item, and update it when work lands
  (status line at the top, the item's section, and §2 "Current state").
- **Reference specs:** `docs/compatibility-spec.md` (measurements, the fit rules, verification checklist),
  `docs/svg-canvas-spec.md` (drawing coordinates, anchors, upload rules), `docs/seed-catalog.md` (catalog summary;
  the code in `src/data/seed/` is the source of truth), `docs/catalog-report.md` (generated).
- **Hosted:** GitHub Pages at `/WatchBuilder/`, deployed by `.github/workflows/pages.yml` on every push to `main`.
  `vite.config.ts` reads `PAGES_BASE`, so local dev stays at `/`. Don't propose Vercel: the user declined it.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (hash routes: `#/builds`, `#/build/:id`, `#/compare?ids=…`, `#/catalog`, `#/packs`, `#/part/…`, `#/share/…`) |
| `npm test` | Vitest (jsdom for UI tests, fake-indexeddb for storage) |
| `npm run lint` / `npm run typecheck` / `npm run build` | ESLint, `tsc -b`, production build |
| `npm run golden:check` | Sample builds (day and night) against `test/golden/`. After an **intended** drawing change: `npm run golden:update` and commit the new goldens |
| `npm run catalog:report -- --out docs/catalog-report.md` | Regenerate the committed catalog report after any seed change |
| `npm run previews` | Render sample builds to PNG in `previews/` (gitignored) for visual review |
| `npm run bench` | Performance budget (evaluate < 50 ms; `src/domain/rules/perf.test.ts` enforces it) |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test, golden check and build. Run them all before committing.
The shell is Windows; Python is not installed, so use Node/tsx for scripts.

## Layout

- `src/domain/schemas/`: Zod schemas for the 10 part types, builds and packs (`PACK_SCHEMA_VERSION` in `pack.ts`).
- `src/domain/rules/`: rule definitions (`definitions/{movement,case,fittings}.ts`), `evaluate` / `candidatesFor` /
  `requiredSlots`, named tolerances in `tolerances.ts`. Reference builds in `reference-builds.test.ts` are the source of truth for fitment.
- `src/data/`: seed catalog, packs (validate / parse / serialise), migrations, share links, build bundles, sample builds.
- `src/storage/`: Dexie database and hooks. `src/render/`: `WatchSvg`, layout, templates, uploaded-art handling, export.
- `src/ui/`: screens (builder, library, compare, catalog, editor, packs, share).

## Rules of the project

- **Never estimate a measurement into the catalog.** Every number comes from a maker drawing, a vendor listing that publishes
  it, or the user's calipers. Cite it in the part's `sources`. A part whose numbers aren't all sourced is `unverified` and its
  `notes` name the uncertain fields (`PLACEHOLDER` for stand-in values); the catalog report lists it.
- **Confidence means the measurements**, not the looks. A variant that copies another part's measurements says so in `notes`.
- **Generic style names only** ("Diver 42", "Octagon Integrated"): never watch brands, model names or logos.
- **Strict fitment, no silent changes.** Picking a part never removes another; conflicts show as findings with reasons.
  Real-world workarounds are explicit modification flags that downgrade one finding a level.
- **Parts are referenced by `{packId, partId}`.** Crown position is stored as date-disc steps (0 = 3:00, 2 = 3.8, 3 = 4.1).
- **Schema changes:** bump `PACK_SCHEMA_VERSION`, add a raw-JSON migration in `src/data/migrations.ts`, and add a Dexie
  `version(n)` in `src/storage/db.ts`. Old pack files must still import.
- **New rule:** add it to the spec too. A test keeps the spec's rule list and the code in step.
- **New drawing template:** register it in `render/templateCatalog.ts` (a test checks this) and add a sample build so the golden check covers it.
  A template no core part uses yet goes in `render/templateShowcases.ts` instead (an existing sample with that drawing swapped in); a test requires every case template to be drawn by one or the other.
- **Uploaded SVG** goes through the sanitiser (`domain/svg/sanitize.ts`), which rejects files with reasons rather than silently stripping them. Keep it that way.
- **UI work needs a real browser check.** Tests run in jsdom and can't see layout. Check the change in Chrome, including at 375 px width.
