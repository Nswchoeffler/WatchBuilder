# Mod Watch Mockup Builder — Full Plan

_Last updated 2026-12-03. Phases 0–5 done: Phase 4 verified in a browser 2026-09-22, 5.2 on 2026-09-24, and the rest of Phase 5 (part editor, packs, share links) on 2026-10-23; Phase 6.2 variant pass done 2026-09-18 (112 parts); Miyota case, ETA dial and VH31 adapter added 2026-10-27 (114 parts); sourced parts pass the same day (135 parts); 2026-10-28: golden images, perf budget, picker thumbnails, dial print, uploaded lume, NH39 / NH70 / NH72 with schema v3 (140 parts, 30 rules); 2026-11-08: Miyota 8215 case abandoned, three unverified cases with placeholder crystals (150 parts), then the octagon dial sourced with four colour variants and elongated hands (155 parts); 2026-11-25: deployed to GitHub Pages; 2026-12-03: docs caught up, then `case/field`, `case/angular`, `case/tuna` and `case/porthole` drawings and an editor-preview fix (719 tests, 22 sample builds + 2 template showcases)._

## 1. Context

A tool for designing mockups of modded watches from real parts: movement, case, dial, hands, chapter ring, bezel, bezel insert, crystal, crown, strap/bracelet. Several configurators exist (Assemble Watches, WatchModMaker, DHWatchMods, MedoMods, …), but most only offer parts from their own shop and few check fit strictly. This one's difference: **strict, explained fitment checks**, **parts added by users**, and **true-to-scale 2D drawings**.

### Decisions
| Topic | Decision |
|---|---|
| Audience | Personal tool first, built so it can go public later |
| Visuals | Stylized 2D SVG front view, true to scale (1 unit = 1mm); dials generated from settings |
| Catalog | Users add parts; a part's look comes from a template + settings **or** an uploaded SVG |
| Fitment | Strict. Incompatible parts are greyed out with a reason; "show all" lets you pick them but marks the build invalid. Real-world workarounds are explicit modification flags |
| Movements | NH35/36, NH34 GMT, NH38 open heart, Miyota 8215/9015, ETA 2824 / SW200, VH31 quartz |
| Stack | Local-first browser app: Vite + React 19 + TypeScript 6.0 + Zod 4 + Dexie 4 (IndexedDB). No backend until Phase 7 |
| Naming | Generic style names only ("Diver 42", "Fluted Classic", "Octagon Integrated"), never watch trademarks |

### Reference docs
- [`compatibility-spec.md`](compatibility-spec.md): measurements, crown geometry, the 30 fit rules, verification checklist
- [`svg-canvas-spec.md`](svg-canvas-spec.md): drawing coordinate system, part anchors, upload rules
- [`seed-catalog.md`](seed-catalog.md): summary of built-in parts and reference test builds (code is the source of truth)

---

## 2. Current state (Phases 0–5 done)

- **Hosted:** https://nswchoeffler.github.io/WatchBuilder/ (GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main`; `vite.config.ts` reads `PAGES_BASE`, so local dev stays at `/`). Storage is per origin: builds and packs made on `localhost` don't appear on the hosted site. Move them with pack and build exports.
- **Runs:** `npm run dev` → Builds library (`#/builds`), builder (`#/build/:id`), compare (`#/compare?ids=…`), parts catalog (`#/catalog`), packs (`#/packs`), shared build (`#/share/…`), part editor (`#/part/new?type=…`, `#/part/:packId/:partId`).
- **Checks:** `npm test` (719 tests), `npm run lint`, `npm run build`, `npm run golden:check` (sample drawings against `test/golden/`; `npm run golden:update` to accept an intended change), `npm run bench` (performance), `npm run previews` (renders sample builds to PNG via resvg), `npm run catalog:report -- --out docs/catalog-report.md` (catalog coverage report).
- **Git:** committed on `main`, remote github.com/Nswchoeffler/WatchBuilder (private). CI in `.github/workflows/ci.yml`, Pages deploy in `.github/workflows/pages.yml`.
- **Browser-verified 2026-09-22:** all five Phase 4 acceptance criteria plus PNG export, walked through by the user in a real browser. Automated tests still run in jsdom and drawings are still reviewed via resvg previews, so new UI work needs its own browser pass.
- **Browser-verified 2026-10-23:** all four Phase 5 acceptance criteria (see 5.5), driven in Chrome. That run found and fixed two bugs:
  the stored core pack was only refreshed on a version bump, so browsers that had the app before the 6.2 variant pass
  still had 58 parts (samples using new parts showed as an empty, "doesn't fit" case); `syncCorePack` now compares contents.
  And a never-saved part showed "Saved" with Save disabled until its first edit.

### Architecture as built
```
src/
  domain/
    schemas/     common.ts (units, crown steps, visuals), parts.ts (10 part types), build.ts, pack.ts
    rules/       definitions/{movement,case,fittings}.ts (30 rules), evaluate.ts (evaluate, candidatesFor,
                 requiredSlots), geometry.ts, tolerances.ts, registry.ts, testkit.ts
  data/
    seed/        typed core catalog (movements, cases, dials, hands, accessories)
    catalog.ts   loadCorePack(), Catalog (lookup by pack-scoped ref)
    packs.ts     validatePack / parsePackJson / serializePack with readable errors
    sampleBuilds.ts
    userPack.ts  "My Parts" pack: add/replace/remove a part, patch version bumps, id slugs
    blankParts.ts starting measurements for a new part of each type
    migrations.ts raw-JSON pack migrations by schemaVersion, run before validation
    share.ts     share-link encode/decode;  bundle.ts  build files (build + the non-core parts it uses)
  storage/       db.ts (Dexie: packs, builds; ensureUserPack/savePart/deletePart), useCatalog.ts
  render/
    WatchSvg.tsx layer stack, template lookup + fallback, strap mirroring, dial clip
    layout.ts    geometry derived from measurements, framing/viewBox
    templates/   case, bezel (+inserts, rings, crowns), dial generator, hands, crystal, strap
    export.ts    sizedSvg, svgToPngBlob, downloads
    templateCatalog.ts  which templates each part type offers and the settings they read
  ui/            app/ (routes, layout, context), builder/, library/, compare/, catalog/, editor/, packs/, share/, common.tsx, labels.ts
scripts/render-previews.tsx
```

### Key concepts (for anyone picking this up)
- **Crown position = date-disc steps** (0 = 3:00, 2 = 3.8, 3 = 4.1). The date window, day wheel offset (≈2.5° for a 3:00 wheel in a 3.8 case) and open-heart alignment are all computed from this.
- **Parts are referenced by `{packId, partId}`**, so user packs never collide with the core catalog.
- **Build status:** `invalid` (any error or unresolved part) → `incomplete` (required slot empty; which slots are required depends on the parts chosen) → `warnings` → `valid`.
- **Modification flags** (`dial-dots`, `movement-spacer`, `day-wheel-swap`) downgrade a specific finding one level.

---

## 3. Completed phases

### Phase 0 — Measurement research & spec ✅
Compatibility spec, SVG canvas spec, and seed catalog written. Research changed the model in three ways: crown position stored as date steps; a separate bezel slot; 1 SVG unit = 1mm.

### Phase 1 — Foundation ✅
Zod schemas for all part types plus builds and packs; typed seed catalog (58 parts across 9 movements, 6 cases); pack import/export with part- and field-level error messages; Dexie storage; catalog browser. Cross-reference tests guarantee every case can form a complete build from core parts.

### Phase 2 — Rules engine ✅
26 rules with named tolerances; `evaluate` and `candidatesFor`; modification flags; 23 reference builds as tests; a test keeps the spec's rule list in sync with code.

### Phase 3 — Renderer ✅
True-scale scene; templates for 4 case styles, 2 bezels, 2 insert types, 2 ring types, 3 crowns, a parametric dial generator (4 finishes, 5 marker styles, date / day-date / open heart / 24h track), 5 hand styles + GMT, crystal with magnifier, 5 bracelets and 4 strap types; SVG/PNG export; in-app gallery; 82 render tests (every core part renders, no dangling references, scale, crown rotation, date placement).

---

## 4. Phase 4 — Builder UI (first version you can actually use) ✅

**Status (2026-09-17):** screens, autosave, undo/redo, mods, parts list, compare and a new visual design (warm paper / graphite theme, brass accent, Instrument Serif + Manrope + JetBrains Mono, bundled via Fontsource) are in. 22 UI tests cover routes, draft history, picker filtering, the day-wheel acceptance case, missing-slot links, rename/autosave, library CRUD and compare. The octagon case drawing was reshaped (shorter case ends).
**Verified in a browser (2026-09-22):** all five acceptance criteria below, plus PNG export — assembly from empty with incompatible dials hidden and reasons shown, the day-wheel warning clearing via `day-wheel-swap`, reload persistence, compare at a shared scale, and 375 px with no horizontal scrolling (`.bom` and `.compare-table` have no mobile override and were the suspected overflow risk; they held up).
**Closed 2026-10-28:** golden-image diffs, lazily rendered picker thumbnails and the performance measurement (see 8). Picker thumbnails show the candidate on the current build. **Browser-checked 2026-10-28** in Chrome (QA run): thumbnails (distinct ids, lazy fill on scroll, keys + Enter), 375 px (checked in an iframe; the maximised window wouldn't resize), the NH39 / NH70 / NH72 samples and their spacer warning, dial print by day and night, and the editor's sub-dial fields: all passed, no console errors. Mods live inside `CheckPanel.tsx` rather than a separate `ModsPanel.tsx`.

**Goal:** design, check, save and compare your own builds end to end without touching code.

### 4.1 Screens and navigation
Hash-based routing (no router dependency): `#/builds` (library, default), `#/build/:id` (builder), `#/compare?ids=a,b,c`, `#/catalog`. The Phase 3 Gallery becomes "Start from a sample" inside the library.

### 4.2 Builder screen
Three-column layout on desktop; stacked on phone width.

| Area | Contents |
|---|---|
| **Slot list** (left) | All 10 slots in assembly order. Each shows the chosen part name (or "Empty"), a *required* marker (dynamic, from `requiredSlots`), and a status dot (error / warning / ok) from findings that touch that slot. Click to open its picker. Clear button per slot. |
| **Preview** (centre) | `WatchSvg` at true scale; toggle watch/head framing; zoom to fit. Hovering a finding highlights the slots it involves (dim other layers via `data-layer`). |
| **Picker** (right, for the active slot) | Candidates from `candidatesFor`, sorted compatible → warnings → incompatible, then by name. Each row: name, confidence badge, key measurements, and the reason text for warnings/errors. **Show all** toggle (off by default hides incompatible parts; on shows them greyed but selectable). Search by name/id; filter by pack and confidence. Hover a row to preview it in the watch before committing. |
| **Check panel** (below picker, or a tab) | Build status badge; findings grouped by severity with rule id and message; missing required slots as "Add a …" links; unresolved parts (from deleted packs) with a "Remove" action. |
| **Mods** | Toggles for modification flags. Only flags that a current finding suggests (`fix`) or that are already on are shown; unused flags are labelled "not needed". |
| **Parts list** | Bill of materials: slot, part name, pack, confidence, mods applied. Copy as text. |
| **Header** | Build name (inline rename), autosave indicator, Duplicate, Export SVG/PNG, Delete. |

### 4.3 Behaviour
- **Autosave** the draft to Dexie (debounced ~500 ms); `updatedAt` refreshed on change.
- **Undo/redo** for slot and flag changes (in-memory history stack; Ctrl/Cmd+Z, Shift+Z).
- **No silent changes:** picking a part never auto-removes other parts; conflicts appear as findings.
- **Keyboard:** slot list and picker navigable with arrow keys/Enter; focus visible.
- **Performance:** memoise `candidatesFor` per (slot, build); picker thumbnails render lazily. Target < 50 ms to re-evaluate a build with the core catalog.

### 4.4 Library screen
- Grid of saved builds: head-framed thumbnail, name, status, last edited.
- New build (blank), Start from sample, Duplicate, Rename, Delete (with confirm), select 2–3 → Compare.
- Empty state explains what a build is and offers the samples.

### 4.5 Compare screen
- 2–3 builds side by side rendered at the **same scale** (shared viewBox = the largest), so size differences are visible.
- Table below: rows = slots and key specs (case Ø, lug-to-lug, lug width, movement), differing cells highlighted; status per build.

### 4.6 Code layout
```
src/ui/
  app/        Router.tsx, useHashRoute.ts, Layout.tsx
  builder/    BuilderScreen.tsx, SlotList.tsx, PartPicker.tsx, CheckPanel.tsx, ModsPanel.tsx, PartsList.tsx,
              useBuildDraft.ts (load/autosave/undo), useCandidates.ts
  library/    LibraryScreen.tsx, BuildCard.tsx
  compare/    CompareScreen.tsx
  catalog/    CatalogView.tsx (moved)
```

### 4.7 Tests
- Add `@testing-library/react` + `jsdom` (dev).
- Unit: `useBuildDraft` (autosave, undo/redo), hash router.
- Component: picker hides incompatible parts by default and shows the reason; "show all" reveals them; selecting a part updates status; mod toggle downgrades a finding; missing-slot links open the right picker.
- Storage: library CRUD against fake-indexeddb.
- ~~Visual: golden-image comparison for sample builds~~ ✅ (2026-10-28). `scripts/golden.tsx`: exact SVG markup (covers text) plus a 4 px/mm PNG drawn with system fonts off (geometry and colour, pixelmatch, ≤ 0.05% of pixels may differ). No font is bundled, so text is checked only through the markup.

### 4.8 Acceptance criteria
1. From an empty build, assemble the "Diver 42 Classic" using only the UI, with incompatible dials hidden and their reasons visible under "show all".
2. Put an NH36 with a day-date dial in the 3.8 case: a warning names the ≈2.5° day offset; enabling `day-wheel-swap` clears it.
3. Reload the browser: the build, its flags and name are intact.
4. Compare the Diver 42 and Fluted 36 builds: the 36mm case is visibly smaller.
5. Works at 375 px width without horizontal scrolling.

---

## 5. Phase 5 — Part editor, uploads, packs & sharing

**Goal:** add your own parts (by settings or by uploading art), and share parts and builds without a server.

### 5.1 Part editor ✅

**Status (2026-09-18):** built. `#/part/new` (type chooser) → `#/part/new?type=dial` (blank) or `?from=core/dl-diver-black`
(duplicate); `#/part/:packId/:partId` edits a saved part; core parts open read-only with "Duplicate & edit".
Saving creates the **"My Parts"** pack on first use and bumps its patch version on every write. 50 tests added (280 total).

- **Start points:** "New part" (choose type) or "Duplicate & edit" from any part in the catalog. Copies are always
  `unverified`, since the measurements are no longer the original's.
- **Measurements form** per part type (`ui/editor/PartForm.tsx`), validated live against the Zod schema. Fields address the
  draft by the same path Zod reports issues on (`dialSeat.min`), so messages land on the input that caused them with no mapping.
  Shared fields in `ui/editor/form.tsx`: `MmField`, `NumberField`, `AngleField` (clock presets + custom degrees),
  `CrownStepsField` / `CrownStepsSetField`, `SlugField` (existing profile/seat/tube ids + "New…"), `ColorField` (nullable),
  `MultiSelectField`, `NullableGroup` (date window, magnifier, bezel insert).
- **Coupled fields:** where the schema requires two fields to agree, one control drives both — a case is either integrated or
  has a lug width; a hands part's seconds hole and seconds length appear and disappear together.
- **Confidence + notes** fields; user parts default to `unverified`. Sources went in `notes` until 5.3 added a
  `sources` field (schema v2).
- **Live preview:** the part in a **reference build**, other slots filled by `candidatesFor` in assembly order.
  The surrounding parts are **pinned** while you edit: without that the preview quietly swaps in a case that still fits after
  every keystroke, hiding the problem being introduced. "Re-pick parts" refreshes them on demand.
- **Drawing tab:** template picker + settings, driven by `render/templateCatalog.ts` (labels and defaults for each template's
  params). A test keeps it in step with the renderer's registries and with every template the core catalog uses.

**Preview fix (2026-12-03):** filling the reference build one slot at a time could dead-end (a Field 38 copy found no dial after an early movement pick); `referenceBuild` now falls back to the catalog report's `findBuilds`, capped by `maxSteps`.

**Known gaps:** ~~no pack picker~~ and ~~no warning when deleting a used part~~ (both fixed in 5.3); no functional browser check yet (the editor's layout was checked at 375 px on 2026-09-22, but no part has been authored and saved in a real browser).

### 5.2 Uploaded SVG art ✅

**Status (2026-09-24):** done. Sanitiser, renderer, the editor's upload control and the §5 scale check are in, and
the whole path was driven in Chrome on 2026-09-24 (see below). 77 tests added over the phase (423 total).
No schema change was needed: `Pack.assets` holds sanitised markup inline and `Pack`'s superRefine enforces that
every `kind: 'svg'` part's `assetId` resolves, so art travels with the pack, and pack export (5.3) and bundles
(5.4) will carry it for free.

- `domain/svg/sanitize.ts` — spec §4 as **rejections with reasons**, not silent stripping, then DOMPurify as a
  backstop that refuses the file if it still finds anything to remove. DOMPurify lists `use` in `svgDisallowed`;
  it is added back because the strap and hand formats need it, and that is safe **only** because every href that
  isn't a local `#fragment` has already been rejected. Loaded with `import()` on first upload, so DOMPurify
  (12 KB gzip) stays out of the main bundle.
- `domain/svg/ids.ts` — `prefixIdsInPlace` / `prefixSvgIds`, so two uploads can't clobber each other's ids.
- `render/uploaded/prepare.ts` — drops the root `<svg>` (a nested one would open a new viewport and rescale the
  art off the mm grid), re-wraps children in a `<g>` carrying the root's presentation attributes, applies
  `data-role` recolouring (outlines recolour on stroke), prefixes ids, extracts named groups.
- `render/uploaded/UploadedLayer.tsx` — hands split by `#hour/#minute/#seconds/#gmt` and rotated to the display
  time, strap `#top`/`#bottom` placed on the spring bars (top mirrored when `#bottom` is absent), crown moved out
  to the case edge. `WatchSvg` takes an `art` prop by slot and `Catalog.artFor(slots)` builds it; every stage
  (library cards, builder incl. hover preview, compare, editor) passes it. A part whose art is missing still
  falls back to `svg-pending`.
- `render/uploaded/scaleCheck.ts` — spec §5. `measureArt` lays the art out off-screen and reads `getBBox`
  (null without a layout engine, so jsdom skips size checks); `artWarnings` compares case width (±1.0), dial
  diameter (±0.3), insert outer diameter (±0.3) and minute-hand length (±0.5), and also warns when hands art lacks
  a group the part needs or a strap has no `#top`. The insert's **inner** diameter is not measured: that needs
  the hole's edge, not the bounding box.
- **Editor** (`ui/editor/VisualForm.tsx`) — Drawing tab has *Template / Uploaded SVG*. The upload shows each
  rejection reason, the §5 warnings (with a count on the tab), and a colour field per `data-role` the file
  actually uses. The art lives beside the draft, not in it; an upload with no file counts as a problem and blocks
  saving. Switching back restores the previous template.
- **Storage** (`data/userPack.ts`) — `withPart(pack, part, replacesId, art)` stores art under the **part's id**
  (unique in the pack) and points `assetId` at it; assets no part draws from are pruned on every save and delete.

**Browser check (2026-09-24, Chrome, driven by script rather than by hand):** an unsafe file (`onload`, `<image>`,
uncentred viewBox) was refused with all three reasons; a fumé dial using `linearGradient` + `clipPath` rendered
correctly — `dangerouslySetInnerHTML` produced real `SVGLinearGradientElement`/`SVGClipPathElement` nodes with
prefixed ids, and `getBBox` measured exactly 28.5mm; a 36mm drawing raised the scale warning; an accent outline
recoloured on its stroke; saving wrote the asset into My Parts; the dial drew in the Diver 42 builder; uploaded hands
rotated to 10:08:37 (304.3° / 51.7° / 222°).

**Not covered:** strap, crown and crystal art were only tested in jsdom; the upload control was not checked at 375 px;
acceptance (2) names a **bezel insert**, which was not uploaded in the browser (a dial was).

### 5.3 Packs ✅

**Status (2026-09-25):** built. 30 tests added (453 total). The Chrome extension wasn't connected, so nothing
here has been driven in a real browser yet.

- **Pack manager** (`#/packs`, `ui/packs/PacksScreen.tsx`, linked from the Parts page): user packs first, then the
  core pack marked read-only. Each row shows id, version, part count, uploaded drawings and how many saved builds use it.
  **New pack** (id slugged from the name, never reusing a stored id — `createUserPack`), **Export** (`<id>-<version>.json`),
  **Import** (the full `PackError` issue list with part ids and field paths; a file claiming the `core` id is refused),
  **Delete** (says how many builds use the pack and suggests exporting first — `deleteUserPack`).
- **Versioning:** editing still bumps the patch version. Importing a pack whose id you already have asks first and shows
  `v1.0.3 (1 part) → v1.0.7 (2 parts)`, noting when the version you have is newer or the same.
- **Choosing a pack in the editor:** a new part can be saved into any user pack. The picker only appears when there's
  more than one choice; otherwise it's "Save to My Parts" as before. Deleting a part now says how many builds use it.
- **Schema v2 + migrations:** parts gained `sources` (up to 10 http(s) links), which closes the 5.1 note about sources
  living in `notes`. `data/migrations.ts` runs raw-JSON migrations by `schemaVersion` before validation, so old files
  still import. v1 → v2 copies any web addresses found in `notes` into `sources` and leaves the notes as they were.
  Stored packs are migrated by a Dexie `version(2).upgrade`; add a Dexie version alongside every future schema bump.
  `syncCorePack` also rewrites the core pack when only its schema version changed. The editor edits sources one per
  line (errors name the line), and the catalog and core part pages show them as links named by their site.
- **Acceptance (3)** is covered by a storage test: export My Parts, delete it, re-import it, and a build using its dial
  resolves again. Driven in Chrome 2026-10-23: export → delete (the build showed "Missing part") → import, and the build recovered.

**Not done:** renaming a pack or editing its author/description; moving a part between packs (duplicate it instead);
exporting the core pack.

### 5.4 Sharing builds ✅

**Status (2026-09-25):** built. 27 tests added (480 total). Not driven in a real browser yet (the Chrome extension
wasn't available).

- **Share link** (`data/share.ts`): name, slots, mods and notes → compact JSON (`{v, n, s: {slot: "pack/part"}, f, o}`)
  → `deflate-raw` → base64url, opened at `#/share/<code>` (about 200–300 characters for a full build). Decoding
  validates the payload: a damaged or truncated link and one from a newer app version each get their own message.
  The builder's **Share** dialog shows the link with a Copy button, and warns when the build uses non-core packs,
  which the link alone can't carry.
- **Shared build page** (`ui/share/ShareScreen.tsx`): read-only drawing, status, parts list and notes, plus **Save to my builds**
  (a new build with a new id). Parts from packs the viewer doesn't have are listed by pack, pointing them to the
  build file or the Packs page.
- **Build file** (`data/bundle.ts`, `*.build.json`, format `modwatch-build` v1): the build plus a copy of each non-core pack
  it uses, trimmed to the parts and uploaded drawings it needs. Parsing names the pack and part behind every problem, migrates
  old packs, refuses a copy of the core pack, and points a pack file at the Packs page. **Import build** on the
  Builds page merges the parts into your packs of the same id (`mergeBundlePack`): parts you don't have are added
  (one version bump per import); parts you do have are **never overwritten**, and ones that differ are listed.
  `importBundle` writes packs and the build in one Dexie transaction, so a refused pack leaves nothing half-imported.
- **Acceptance (4):** a share link of an all-core build needs nothing but the app, so it should open in a private window.
  Covered in jsdom (decode → preview → save), and driven in Chrome 2026-10-23 on a second origin with empty storage (as good as
  a private window): the build matched and "Save to my builds" worked. A link using a My Parts dial listed the missing pack as designed.

**Not done:** the link can't carry your own parts (the build file does); there's no "import packs from this link".

### 5.5 Tests & acceptance
- ~~Unit: sanitiser fixtures, id prefixing, share-link round trip, bundle round trip, migrations.~~ ✅ all covered.
- ~~Component: editor shows Zod errors inline; duplicating a dial and changing its diameter to 30.8 makes it incompatible with
  Diver 42 in the preview~~ ✅ both covered in `ui/editor/editor.test.tsx`, plus draft paths, user-pack writes, blank parts,
  the reference build and the template catalog.
- **Acceptance:** (1) create a custom dial by settings and use it in a saved build; (2) upload an SVG bezel insert, see it drawn at the right size; (3) export "My Parts", delete it, re-import it, and the build that uses it recovers; (4) open a share link in a private window and see the same build.
  ✅ All four passed in Chrome: (1), (3) and (4) on 2026-10-23, (2) on 2026-09-24.

---

## 6. Phase 6 — Catalog breadth & data quality

**Goal:** enough real, verified parts and styles that the tool is useful for most real mod plans.

### 6.1 Close the verification checklist (compatibility spec §7)
- Miyota 8215/9015, ETA 2824, SW200: casing diameters, height with hands, dial-feet angles (spec sheets, or calipers on real parts).
- VH31 hand post order; whether SW200 dials fit ETA 2824.
- Reference products for Sub-style 40 (crystal, lug-to-lug, stack height), Octagon 41 crystal, Fluted 39, and crown diameters/tubes.
- **Calibrate tolerances** against known-good real builds; record each calibration in the spec.
- ~~Add `npm run catalog:report`~~ ✅ (2026-10-23). `src/data/catalogReport.ts` searches depth-first for complete valid builds
  (fixed part first, then the case; a rule runs once every slot it reads is decided, and an error prunes the branch), once
  without mods and once with every mod flag. It lists unverified parts with the reason from their notes, parts with no valid
  build or only a mod-dependent one, and valid builds per case. Runs in about 0.1 s; `-- --out docs/catalog-report.md` writes the
  committed copy. Tests guard two 6.4 criteria: every core case has two or more valid builds, and every unverified part gives a reason.
  Confidence stays per part, not per field: notes say which fields are the uncertain ones.

**What the first report found** ([`catalog-report.md`](catalog-report.md)):
- **No case takes a Miyota movement.** Every case's `movementMounts` is `seiko-nh` (plus `eta-25.6` on the Fluted 36), so the 8215,
  9015 and the Miyota baton hands can never be used. Fix: a case with a `miyota-26` mount, measured from a real product.
- **No dial has ETA 2824 or VH31 feet.** The ETA 2824, SW200, Dauphine hands, VH31 and its pencil hands only form a build with
  dial dots (plus a spacer for the VH31). Fix: an ETA-feet dial and a VH-feet dial, once the feet angles are confirmed (spec §7, items 1 and 3).
- 12 unverified parts gave no reason; each now names the open spec §7 item it waits on.

**Web research pass (2026-10-23):**
- Resolved: VH31 hand order (spec §7, item 2). SW200-1 size and hand fittings confirmed from Sellita's own technical
  documentation; its `diameter` corrected from 25.6 to the overall 26.0 (25.60 is the case fitting diameter).
- Still open, with dead ends noted: ETA 2824 dial-feet angles (ETA's document server timed out; its PDFs carry them only as a
  drawing). SW200 vs ETA dial feet (forum anecdotes only). Sub-style 40, Octagon 41 crystal, Fluted 39, crowns and any
  Miyota-mount case: marketplace listings give diameter, lug-to-lug and thickness at best, never dial seat, crystal seat or
  movement stack. Those need a vendor that publishes a full table, or calipers.
- New conflict: Caliber Corner gives the Miyota 9015 hour post as 1.52; the seed has 1.50. Not changed.

**Second research pass (2026-10-27): the report's two catalog gaps.**
- **Miyota:** Miyota publishes frame and dial drawings for each caliber on miyotamovement.com. From them, the 9015's hour post
  is **1.52** (the seed's 1.50 was wrong, so the conflict above is settled), its hand stack is 2.10 (height with hands 6.00),
  both calibers have a 2.00 dial centre hole, and both feet patterns are now measured (compatibility spec §4). Added
  `cs-diver42-miyota`, from namokiMODS' NMK948: the only Miyota case found with published specs. It takes the 9 series and stock
  SKX007 bezels, inserts, crystals and crowns, with the crown at 3.8 (from the product photo). No dial with Miyota 9 feet for a 3.8
  crown is sold, and the vendor says to fit Seiko no-date dials with dial dots, so the catalog report counts this case's builds
  with `dial-dots` (`MOD_BUILD_CASES`, decided with the user). The Miyota baton hands fit both the 8215 and the 9015.
  **Still open:** no case takes the 8215. Its listings (DIY Watch Club Mosel, Tandorio, field cases) give no crystal or dial seat.
  **User decision (2026-11-08): the user has no Miyota movement or Miyota-mount case to measure.** Miyota parts can come only from
  published sources (maker drawings, vendor tables). If a final online search finds no 8215 case with published specs, the
  8215 case is **abandoned**: `mv-m8215` stays in the catalog and stays listed in the report as having no valid build (its dial and baton hands already build with the Miyota 9 series).
- **ETA:** added `dl-eta-plain-white` from Otto Frei's published dial specs. The ETA 2824-2 and the ETA Dauphine hands now have
  builds with no mods. Otto Frei sells the same dials for the SW200-1, but `sellita-sw200` stays its own feet system (spec §7, item 3).
- **VH31:** no dial with VH31 feet is sold. Builds use a spacer or holder that carries NH feet, so this pass added the
  `dial-feet-adapter` flag: an NH dial on a VH movement is an R-MD-1 error that the flag reduces to a warning. The VH31 still
  needs mods in every case, as it always will in NH cases.
- ~~`Movement.casingDiameter` means two different things~~ (settled 2026-10-28: the maker's case-fitting diameter, so both are right): the NH35 stores the size with the casing ring (larger than the
  movement), the VH31 stores the fitting diameter (smaller). No rule reads it yet; settle the meaning before one does.

**Fourth research pass (2026-11-08): Miyota 8215 case, then new cases.**
- **Miyota 8215 case: abandoned** (per the user decision above). The only listing with a dial seat and crystal, alpha-1993's
  Planet Ocean-style case set for 8205 / 8215 (search snippet: Ø43 with crown, 49 lug-to-lug, 14 thick with crystal, lugs 20,
  case inside 31.3, visible-dial shoulder 29.4, crystal 30.2), is no longer online: every alpha-1993.com URL now redirects to
  the home page. It never gave a crown position or the dial size it takes, and no Miyota-82 dial with a sourced size exists in
  the catalog to fill a 29.4–31.3 seat anyway. Tandorio, GE Watch Parts and eBay listings for "8215" cases give a 28.5 dial at
  best, never a crystal, crown position or holder. Note why the NMK948 can't take it: its `maxMovementStack` is 6.0 (Miyota 9),
  the 8215 is 7.4 with hands. `mv-m8215` stays, with no valid build.
- **Added as `unverified` with named placeholders (user decision 2026-11-08: add now, upgrade when a size is found).** The
  first three cases below, plus the Diver 38's own bezel, two inserts and two crystals, and one field crystal (141 → 150 parts).
  Every placeholder says `PLACEHOLDER` in its notes, and the catalog report lists it. Each case has 1000+ valid builds (the Miyota
  field case with dial dots, added to `MOD_BUILD_CASES`). Ids: `cs-diver38-slim`, `cs-field38-38`, `cs-field38-miyota`,
  `bz-diver38-slim`, `in-diver38-slim-*`, `cy-diver38-slim-*`, `cy-field38-flat`. Browser-checked 2026-11-08 in Chrome (one share
  link per case): all three render, crown positions as listed, Diver 38 and Field 38 "fits", the Miyota field case "warnings" (dial
  dots), no console errors. Both field cases first borrowed the dress `case/fluted` drawing; since 2026-12-03 they use `case/field` (straight angular lugs tapering into the case, a brushed flat fixed bezel with polished edges, or `bezel: none`), covered by the `field-pilot-leather` sample build.
- **The cases and what they lack:**
  - namokiMODS **NMK949 Miyota Field** (38 / 46.9 lug-to-lug / 9.15 total / lugs 20, integrated rehaut, SKX013 crowns, Seiko
    no-date dials with dial dots, Miyota 9 series only) and **NMK932 Field** (NH; 38 / 46.5 / 9.2 without caseback / lugs 20,
    SKX007 chapter rings, SKX013 crowns). Neither publishes the crystal size or crown position; namokiMODS has no crystal chart
    (only the bezel insert one).
  - Lucius Atelier **SKX013 Diver 38 Ultra Thin** (38, 40 with guards, 46 lug-to-lug, 10.86 / 11.36 / 11.76 by caseback, lugs 20,
    28.5 dials, SKX013-spec chapter ring required, 7 mm SKX crowns, crown at 3:00, NH Type M only). Its bezel, insert and crystal are
    exclusive and pre-fitted, with no sizes published. It is also the first case limited to Type M movements, which the schema can't express. (2026-12-03: "Type M" is the NH centre-post height; the NH70 note gives 7.59 total with the type M post, 7.99 with the tall one. Modelling it needs each movement's post variants from Seiko's sheets, so it waits on research; until then `maxMovementStack` stands in.)
  - Tandorio **40.5 Submariner** (40.5 / 48.5 / 13 / lugs 20, dial 28.5–29, insert 38 × 30.5) and GE Watch Parts **40 sub**
    (40 / 13.2 / dial 28.5 / insert 38 × 30.6): both close to the Sub-style 40, neither gives crystal, crown position or tube.

**Octagon dial and crowns (2026-11-08).**
- **Octagon dial: sourced.** Nomods now sells parts made for its Oak 41mm (the octagon reference): a "Waffle Dial – Oak 41mm" (Ø30.8,
  NH35 / 36, crown 3, date at 3, 12 colours). `dl-tapisserie-blue`, which had no source, now cites it, and four colour variants were
  added. Centre hole follows the NH-standard convention used for the Lucius dials. The case listing also changed: 12.2 thick (11.6
  without crystal; was 12.6), and its spec table now says "lug width 22 mm, any standard 22 mm strap" (still modelled as integrated).
- **Elongated hands:** `hd-nh-baton-long` from Nomods' "Elongated Hands – Oak 41mm", `unverified`: lengths are a PLACEHOLDER
  (LEN_28 × 30.8 / 28.5); hand length is cosmetic only (R-HD-1).
- **Not added:** Nomods' "Oak Skeleton Dial 30.8mm" (NH7x) gives no opening size; the "Seikonaut 40mm" integrated case (30.8 dials)
  is a lead for the Nautilus-style case.
- **Crowns: still blocked.** No vendor publishes a crown tube thread or the octagon crown's diameter. Nomods confirms each of its
  cases has its own tube and ships its crown, which supports the separate `octagon41` tube. The only SKX007 tube figure found is a
  forum post (M3 × 0.35) that other posts dispute, so nothing changed. Unblocking this needs calipers or a vendor answer.

### 6.2 More parts & styles

**Variant pass done (2026-09-18):** catalog 58 → 112 parts. Every part added inherits its measurements from one
already researched — the NH 28.5mm dial geometry, the NH hand holes, the two Diver 42 insert seats, the 20/22mm strap
widths — and only the appearance differs. Each carries a `notes` line naming the part its measurements came from, so the
confidence label keeps meaning "how sure are we of the measurements". **No new platform was invented**: new cases and
movements wait for real measurements (see 6.1 and the decision below).

New drawing templates: hands snowflake / cathedral / plongeur / syringe / arrow; dial markers explorer 3-6-9 /
california / sector / pilot, plus a fumé finish; the four insert scales the schema already allowed but nothing could
draw (tachymeter, countdown, compass, plain); a smooth bezel; a waffle rubber strap. Four sample builds added so
previews exercise them.

By type: dial 8→24, hands 6→13, bezelInsert 5→13, strap 6→18, crystal 5→9, bezel 5→7, crown 4→7, chapterRing 4→6.
Movements and cases unchanged at 9 and 6.

**Measurement sourcing decision:** genuinely new parts are measured by the user (calipers or listings) and modelled from
what they supply. Nothing is estimated into the catalog.

- **Movements:** ~~NH39, NH70/NH72~~ ✅ (2026-10-28, see below), ~~Miyota 9039~~ ✅, SW200 variants; `feetSystem` angle data once measured.
- **Cases (templates + reference products):** drawings done 2026-12-03; reference products still wanted for Tuna and Nautilus-style. ~~Turtle-style cushion~~ ✅, ~~Tuna-style shroud~~ ✅ (`case/tuna`: shroud metal or black, screws; the layout keeps a 3 mm rim outside the bezel for it), ~~Samurai-style angular~~ ✅ (`case/angular`, 2026-12-03: wedge lugs with a facet, wedge crown guards; `cs-angular43-30`, sample `angular-diver`), ~~SKX013-style 38mm~~ ✅, ~~field~~ ✅ (`case/field`, 2026-12-03)/pilot, ~~Explorer-style 36/39~~ ✅ (`case/fluted` with `bezel: smooth` already draws it; monobloc likewise stays `case/diver` with `guards: no`), ~~Nautilus-style integrated~~ ✅ (`case/porthole`: rounded-octagon bezel, side ears; for built-in-bezel cases). No core case uses `case/tuna` or `case/porthole` yet, so `src/render/templateShowcases.ts` draws them on existing samples for the golden check, and a test requires every case template to be drawn by a sample or a showcase.
- **Dials:** Explorer 3-6-9, pilot type A/B, California, sector, fumé gradient, guilloché; open-worked dials for skeleton movements; dial logo/text controls.
- **Bezels & inserts:** smooth polished bezel, 12-hour, countdown, compass, tachymeter; bezel rotation setting in the preview.
- **Hands:** snowflake, plongeur, cathedral, syringe, arrow.
- **Straps:** waffle rubber, more leather/canvas, fitted end links for more cases, mesh variants.
- **Mod flags:** ~~dial-feet adapter (e.g. VH31 → NH)~~ ✅ (2026-10-27), chapter-ring shim, more as the research finds them.

**Sourced parts pass (2026-10-27):** catalog 114 → 135 parts, every one from a manufacturer drawing or a vendor listing that
publishes the numbers.
- **Movements:** Miyota 9019, 9039 and 90S5 (open heart at ≈166°), all from Miyota's frame and dial drawings, so verified. They
  only build in the NMK948 with dial dots, like the 9015. Skipped: Seiko NH39 (24-hour subdial) and NH70 / NH72 (open-worked), which
  the part model can't describe yet; Miyota 82xx variants, which would have no case either.
- **Cases:** four namokiMODS cases sold as taking SKX007 parts (no-guard 42 at 3:00, angular 43 at 3:00, monobloc 42.5 at 3:00,
  cushion 45 at 3.8), modelled with the Diver 42's inside fittings; four Lucius Atelier dress cases with full tables (Explorer 36,
  Pilot 34, fluted 36, faceted 39; the last also takes ETA 2824 / SW200). Skipped: namokiMODS cases whose photos don't show the crown
  position (Tuna, Seamaster-, Sub- and 6105-style) and Lucius cases without a crystal size.
- **Crowns and crystals:** three SKX013-spec crowns (tube `skx013`) and the three Lucius crystals the new cases ship with.
- **Dials:** four Lucius 28.5 dials with feet for both crown positions (black enamel, velvet black, 3-6-9, sector). No dial for the
  octagon's 30.8–31.8 seat was found in either store.
- **Drawing:** `case/cushion` template; `case/diver` gains a crown-guard switch; `case/fluted` can draw a smooth or fluted bezel that
  is part of the case. Four sample builds exercise them.

**NH39 / NH70 / NH72 and schema v3 (2026-10-28):** catalog 135 → 140 parts, all movement numbers from Seiko TMI spec sheets.
- **Schema v3:** `Movement.subdials[]` and `openWork`, `Dial.subdials[]` and `centerOpening`, `Hands.subdialHands[]`, feet `seiko-nh-skeleton`, mount `seiko-nh-27`. Migration 2 → 3 and Dexie `version(3)`. Sub-dial kinds already cover small seconds and chronograph counters.
- **Rules 26 → 30:** R-MD-6 (sub-dial posts, rotated by crown position), R-MD-7 (open-worked movement vs dial opening), R-MH-3 (sub-dial hands), R-HD-3 (sub-dial hand length).
- **NH39:** 24-hour post at 320.8°, 5.78 mm out; no date. **NH70 / NH72:** their own dial feet and a Ø31.50 ring dial (only the octagon's seat takes it today), and a 27.00 casing with clamps, so NH cases take them only with `movement-spacer` (user decision: strict over vendor listings).
- Their new dial and hands are style parts on TMI geometry (`community`); no retail dial was checked. The editor edits any number of sub-dials (add / remove rows, `RowListField` in `ui/editor/form.tsx`); the schema allows one sub-dial of each kind per part, since rules, hands and drawing pair them by kind.

**Third research pass (2026-10-28):** SW200-1 dial feet verified from Sellita's DocTec drawing SW106765 A (71.96° / 251.96°, r 12.20); `casingDiameter` defined as the maker's case-fitting diameter (SW200 25.60 added; the ETA 2824's 25.6 is its fitting value). Diver 42 crowns 6.5 → 7.0 from vendor listings (tube still unknown). Still blocked without calipers or a vendor email: a Miyota 8215 case (no calipers possible: user has no Miyota, see 6.1; abandon if nothing is published), ETA 2824 feet, Fluted 39, crown tube threads, the octagon crystal and a 30.8 dial's centre hole. Lead: Miyota's 8215-36E dial drawing.

### 6.3 Rendering polish
- ~~Lume "night view" toggle; dark background option for exports.~~ ✅ (2026-10-23, checked in Chrome). Day / Night switch in
  the builder. Templates mark luminous shapes with `class="lume"` (`lumeClass` in `render/util.ts`), and only real lume:
  a part with `lume: null` adds none. At night `WatchSvg` draws a dark backdrop, the watch through a dimming "moonlight"
  filter, then a second lume pass whose embedded CSS hides everything but lume (recoloured to the glow) and hand silhouettes
  (so hands still cover the markers). Glow is BGW9 blue when the dial's (else the hands') lume paint is blue-tinted, else C3
  green. Exports carry the backdrop, so SVG and PNG come out dark too. `npm run previews` also writes `<sample>-night.png`.
  Not done: uploaded SVG art can't mark lume yet (it would need a `lume` colour role); per-part glow colours.
- ~~Uploaded art can't mark lume~~ ✅ (2026-10-28): the `lume` role adds `class="lume"`, and an upload's lume colour picks the glow.
- ~~Applied logo slot on dials~~ ✅ (2026-10-28): `textTop`, `textBottom` (16 characters max) and a generic `mark` (bar / triangle / shield), placed clear of `dialObstacles` (date window, open heart, sub-dials, ring opening). Lives in `render/templates/dialPrint.tsx`.
- ~~Case-side detail per style~~ ✅ (2026-10-28): `bevel` (none / narrow / wide) on every case template, brushed grain or polished highlights from the case's finish, `drilled` lugs (diver, sub, fluted), and a crown-guard switch on the sub. All of it is clipped to the silhouette, so measurements and scale are unchanged.
- ~~Golden-image tests~~ ✅ every sample build, day and night. A new template needs a sample build to be covered.

### 6.4 Acceptance
- No part in the core catalog is `unverified` on a rule-relevant field, or it is explicitly listed in the report with a reason.
- Every core case has at least two distinct valid complete builds.

---

## 7. Phase 7 — Growth (after personal use proves it out)

**Goal:** make it a public tool without losing the local-first behaviour.

### 7.1 Hosted backend
- **Supabase:** auth (email/OAuth), Postgres tables for packs, parts, builds, assets (Storage bucket for SVGs), row-level security.
- **Sync:** IndexedDB stays the working copy; background sync of the user's builds/packs; public catalog pulled and cached locally (offline still works).
- **Moderation:** submitted parts enter a review queue (measurement sources required, sanitiser re-run server-side); approved parts publish to the shared catalog with contributor credit.
- **Deploy:** the static front end stays on GitHub Pages (user decision 2026-11-25: no Vercel). Per-branch previews would need another route.

### 7.2 Community features
- Public build pages with shareable URLs and OG images (rendered PNG), fork/remix a build, simple collections.
- Reporting of incorrect measurements on a part (feeds the verification queue).

### 7.3 Real products & cost
- `vendor_products` mapping real listings (vendor, SKU, URL, price, currency, last checked) onto catalog parts; many listings per part.
- Build cost totals and "where to buy" in the parts list; clear affiliate disclosure if affiliate links are used.

### 7.4 Beyond 2D
- Case-back / rotor view.
- Optional Three.js 3D view generated from the same measurements (extruded case/bezel, dial texture from the 2D renderer).

### 7.5 Before going public
- Trademark/naming review of all names and templates; rules for uploaded art (no brand logos).
- Terms of use and privacy notice; content licence for contributed parts.
- Abuse limits on uploads (size, rate).

---

## 8. Cross-cutting work

| Item | When |
|---|---|
| ~~Commit Phases 1–3, add a GitHub remote~~ ✅ | Done |
| CI (GitHub Actions): lint, typecheck, test, golden check, build ✅ (golden step added 2026-10-28; confirmed passing on Linux from run #10 on. Run #15 failed on a timeout in `share.test.tsx`'s build-file import test, which now has a 20 s limit; checkout / setup-node bumped to v5 for Node 24, 2026-12-03) | Phase 4 |
| Hosting: GitHub Pages deploy on every push to `main` ✅ (2026-11-25; checked 2026-12-03 that the site serves its assets under `/WatchBuilder/`) | Done |
| Browser verification: manual checklist per phase until a browser test tool is chosen | Every phase |
| Accessibility: keyboard navigation, focus states, colour contrast, SVG titles | Phase 4 onward |
| Performance budget: < 50 ms re-evaluate, < 100 ms render of a build, JS bundle watched (189.5 KB gzip main chunk on 2026-10-28, plus the lazily loaded sanitiser). Measured 2026-10-28 (`npm run bench`): evaluate ≈ 0.02 ms, worst picker slot ≈ 0.2 ms, render 1–17 ms (sunburst / fluted dials slowest); `src/domain/rules/perf.test.ts` fails at 50 ms | Phase 4 onward |
| Docs kept in sync (spec rule ids already enforced by a test) | Always |

---

## 9. Risks

| Risk | Mitigation |
|---|---|
| Wrong measurements make the "strict" checks wrong | Confidence labels on every part, verification checklist, tolerances in one file, catalog report (Phase 6) |
| User-uploaded SVG is a security risk | Allow-list sanitiser, re-serialisation, id prefixing, fixture tests; server-side re-check in Phase 7 |
| Renderer differs between resvg previews and browsers | Manual browser check per phase; avoid fragile SVG features (focal-point gradients already removed) |
| Scope creep in catalog breadth | Phase 6 driven by the verification report and real builds you actually plan |
| Local-only data loss (browser storage cleared) | Pack and build bundle exports in Phase 5; sync in Phase 7 |

---

## 10. Open decisions

1. ~~**Commit & remote**~~ ✅ private GitHub repo.
2. ~~**Hosting the personal version**~~ decided 2026-11-25: **GitHub Pages** at `/WatchBuilder/`, replacing the 2026-10-28 "local only" decision; Vercel declined. Still no backend until Phase 7.
3. **Preview style:** keep the current shaded look, or offer a flat "technical drawing" mode as well?
4. **Parts you own:** any real cases/dials/movements to use as reference products and calipers for Phase 6?

---

## 11. Verification (how we know each phase works)

- **Rules:** Vitest reference builds (valid/invalid) run on every change; they are the source of truth for fitment.
- **Schemas & packs:** round-trip tests; invalid data rejected with part- and field-level messages.
- **Renderer:** every core part renders with its own template, no dangling references, true-scale assertions; `npm run previews` for visual review, moving to golden-image diffs in Phase 4.
- **UI:** component tests with Testing Library (Phase 4+) and the acceptance criteria listed in each phase, checked manually in a browser.
- **End to end (after Phase 5):** build a Diver 42 NH36 mod from scratch, see incompatible dials greyed with reasons, create a custom dial, export/import it as a pack, share the build by link, export a PNG.
