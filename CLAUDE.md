# CLAUDE.md

Guidance for working in the **mindbob** repo. Read `README.md` for user-facing setup; this file is the working context.

## What this is

A calming "mind dump" micro-site with four modes behind a single-icon menu (plus swipe navigation): **dump** (free-form notes — the landing mode), a **checklist** (monthly + ad-hoc to-dos), a **mood** tracker, and a daily **doodle** canvas (with a gallery of past drawings). Static site on GitHub Pages + a GitHub Actions cron (2×/day: main run + upgrade-only retry) that generates the doodle prompt. Installable as a PWA ("widget"), with a ⟳ button to pull the latest deploy into an installed copy.

Removed features — don't reintroduce them: the daily motivational **note**, the daily **nuggets** (fun fact + tech trend), and the 🔔 **notifications** whose only payload was the fun fact. `sw.js`'s `activate()` unregisters the old `mindbob-check` periodic-sync task on devices that had opted in.

## Hard constraints (don't break these)

- **No framework, no build step, no bundler.** Vanilla HTML/CSS/JS, ES modules, served as-is by GitHub Pages. The spec prioritizes light, fast loading — keep it that way. Don't add npm dependencies for the site.
- **All paths are relative** (`./js/...`, `./data/...`). The site runs from a project subpath (`user.github.io/repo/`); absolute paths would break it.
- **The cron uses only the built-in `GITHUB_TOKEN`** (`permissions: models: read` + `contents: write`). No external secrets.

## Architecture

```
Actions cron (2×/day: main run each morning + an upgrade-only retry ~1.5h later)
   → scripts/generate-prompt.mjs   → data/prompts.json   (doodle word)
GitHub Pages → index.html → js/main.js → theme + render mode (no network)
   → doodle mode only: fetch data/prompts.json
```

The generator uses `scripts/lib.mjs` (`fetchWithRetry` with per-attempt
timeouts + backoff, and the `planWork` upgrade-only decision) and is
**upgrade-only**: a run skips regeneration when today's entry already came from
the LLM, retries a fallback entry, and on a failed retry keeps the existing
entry **byte-for-byte** (no write, no `updated` bump, no commit).
`FORCE_REGENERATE=1` (the workflow's `force` dispatch input) restores
unconditional regeneration.

`publishAt` is **derived deterministically from `date`** (`publishAtFor()` in each generator: `00:00` UTC), **not** stamped from wall-clock `now`. This keeps the timestamp stable so generating/seeding back-to-back can't produce near-equal timestamps that make the client pick the wrong entry. Don't revert this to `now`.

### Startup performance

- **Nothing before the first render may touch the network.** `init()` in
  `js/main.js` is synchronous; don't add an `await` or a fetch to it. (It used to
  await two uncached JSON fetches, which cost over a second on every open, even
  with the service worker active.)
- **The dump composer is static markup in `index.html`**, so it paints before any
  JS runs; text typed before the JS attaches is kept.
- `main.js`'s **static** imports are only what the landing mode needs. Everything
  else is a dynamic `import()`. `index.html` lists that static graph as
  `modulepreload` links so it loads in parallel — `test/shell-assets.test.mjs`
  fails if the two drift.

### Mind dump (dump mode)

Notes are `[{ id, text, at }]` (newest first, `at` = epoch ms) in `localStorage`
under `mindbob:dump:notes`; the unsaved composer text is `mindbob:dump:draft`.
Notes exist only on the device — there is no backend.
- **Never lose a thought.** `js/dump.js` writes *report* failure, and the composer
  is cleared only after a successful save. Drafts and inline edits save as you
  type; delete has a timed undo.
- Plain Enter is a newline; Cmd/Ctrl+Enter or the button saves.
- Finishing an inline edit swaps that one note back instead of repainting the
  list, so the click that caused the blur still lands on its target.
- Autofocus only on fine pointers — on touch it would pop the keyboard.

### Checklist mode

Formerly "brain" mode. `js/brain*.js`, the `.brain-*` classes and the
`mindbob:brain:*` storage keys **keep the old name on purpose** — renaming the keys
would orphan users' data. `resolveMode()` maps old `#brain` / `#nuggets` links to
`checklist` / `dump`.

### Updating an installed PWA (the ⟳ button)

An installed PWA is served from the versioned shell cache, so it can lag a Pages
deploy indefinitely. `js/update.js` wires the topbar ⟳ button:

1. `registration.update()` re-fetches `sw.js` (browsers bypass the HTTP cache for
   the SW script). `sw.js` already calls `skipWaiting()` in `install`, so a bumped
   `VERSION` installs a fresh shell cache and activates on its own — we wait for
   the new worker to leave `installing`/`waiting`, then reload.
2. If `sw.js` is byte-identical there is **no** new worker, yet other assets may
   still have changed. Then the page purges the versioned caches itself
   (`CacheStorage` is same-origin — no `postMessage` plumbing) so the reload
   refetches from the network.

Invariants:
- **Bump `VERSION` in `sw.js` whenever a shell asset changes.** Path 1 is the
  cheap path; path 2 exists only so a forgotten bump isn't a dead end.
- Purging caches never touches user data — that lives in localStorage/IndexedDB.
- **`SHELL_ASSETS` must list every module** — `test/shell-assets.test.mjs` walks
  the import graph of `js/*.js` and fails when one is missing.
- **`#status` is the update button's toast, not a status line.** It is
  `display:none` by default; `js/update.js` adds `.is-toast` to reveal it, and
  `.app .status.is-toast` out-specifies the per-mode rules.
- The reload always fires, even on error — a failed check must not leave the user
  on a stale build with a spinning button.

## Module map

| File | Responsibility | Key export |
|------|----------------|-----------|
| `js/main.js` | Entry: theme, render, mode menu + swipe + history/back nav, SW | — |
| `js/modes.js` | Pure mode order + swipe classification (shared source of truth) | `MODES`, `resolveMode(value)`, `nextMode(mode, dir)`, `resolveSwipe(dx, dy)` |
| `js/palette.js` | Curated palettes; one per day, plus a separate one for doodle mode | `paletteFor(seed)`, `doodlePaletteFor(dateSeed)`, `applyPalette()` |
| `js/doodleDecorate.js` | Bounded doodle canvas (pencil/eraser/undo/clear/save) + per-day persistence + gallery archiving | `createDoodleDecorator()` |
| `js/galleryStore.js` | IndexedDB store for past doodles (WebP/JPEG/PNG blobs) | `putEntry()`, `getAllEntries()`, `deleteEntry()`, `galleryFilename()` |
| `js/galleryView.js` | Gallery overlay UI (grid → viewer with download/delete) | `createGalleryView(refs, state)` |
| `js/dump.js` | DOM-free note + draft storage, day labels | `readNotes()`, `addNote()`, `restoreNote()`, `dayLabel()` |
| `js/dumpDecorate.js` | Dump mode render (composer + notes by day, inline edit, undo) | `initDump()`, `renderDump()` |
| `js/mood.js` | DOM-free mood storage + calendar helpers | `readMood()`, `writeMood()`, `readAllMoods()` |
| `js/moodDecorate.js` | Mood mode render (log strip + week/month/year grids) | `renderMood()`, `clearMood()` |
| `js/brain.js` | DOM-free checklist storage (add/rename/remove/toggle) | — |
| `js/brainDecorate.js` | Checklist mode render (monthly + to-do lists, click-to-edit items) | `renderBrain()`, `clearBrain()` |
| `js/prompts.js` | Daily date-seeded doodle prompt word | `promptFor(dateSeed)` |
| `js/util.js` | Hash + seeded RNG + today's UTC date | `hashString()`, `seededRng()`, `pick()`, `todayDate()` |
| `js/pwa.js` | Service worker registration | `registerSW()` |
| `js/update.js` | ⟳ button: pull the newest deploy into an installed PWA | `initUpdate(btn, status)` |

Keep modules single-purpose and small. The decorate modules (and `galleryView.js`) are lazy-imported by `main.js`/`doodleDecorate.js` only when first needed. `setMode()` handles the four modes in `MODES` (`dump` / `checklist` / `mood` / `doodle`) — `MODES[0]` is the landing mode and the fallback for an unknown hash, so reordering the list moves the landing screen; the active item is set via `setActiveTab()` and each non-current mode is cleaned up on switch. **Navigation**: the topbar has a single-icon mode menu (hamburger trigger + dropdown, items built from `MODES`), and horizontal swipes on `.stage` move between adjacent modes (**cyclical** — `nextMode` wraps past either end, so swiping keeps carousel-ing through the modes; a `pointerdown` on the drawing canvas, or inside an `input`/`textarea`, never starts a swipe — the canvas owns its gestures, and a drag-select inside a text field must not swipe the mode away mid-edit). `.stage` has `touch-action: pan-y` so vertical scrolling stays native while horizontal pans reach the swipe handler; don't remove it.

Both the menu and swipes route through `navigate(mode)`, which **pushes a history entry** before rendering, so the device/browser back button steps back through modes instead of exiting the app (issue: an uninstalled/installed PWA otherwise has a single history entry). The initial mode is seeded with `replaceState`; a `popstate` listener re-renders the popped mode **without** pushing again; and a back press while the gallery overlay is open just dismisses the overlay (it has no history entry of its own) and re-asserts the current mode. `setMode()` also dismisses an open gallery on any switch, and `.topbar` sits at `z-index: 30` — **above** the gallery overlay's `z-index: 20` — so the mode dropdown stays clickable while the gallery is open (`.stage` is not a stacking context, so the overlay would otherwise paint over the topbar's dropdown).

**Scrollable mode layers must not eat horizontal swipes.** `.layer-dump` / `.layer-mood` / `.layer-brain` scroll vertically (`overflow-y: auto`), which makes CSS compute `overflow-x` to `auto` too; combined with their cards being wider than the padded viewport this let a horizontal drag scroll the layer sideways instead of reaching the `.stage` swipe handler. Each such layer therefore also sets `overflow-x: hidden` + `touch-action: pan-y`, and their cards are sized `width: 100%; max-width: 460px` (fit the padded layer) rather than in `vw`. Keep this pattern for any new scrollable layer.

## Conventions

- **Deterministic visuals (no `Math.random()`).** Everything is seeded from `state.date` — `todayDate()` in `js/util.js`, the **UTC** `YYYY-MM-DD` (the same clock the generators stamp entries with, so a client-side fallback can't disagree with the data). The app palette is `paletteFor(date)`; **doodle mode has its own palette, `doodlePaletteFor(date)`** (same seed, distinct hash namespace) so it's decoupled from the rest of the app, yet stays deterministic within a day so a persisted drawing keeps its colours across reloads. `main.js` re-applies the right palette on every mode switch (doodle → `state.doodlePalette`, every other mode → `state.palette`). Seed from the date, never `Math.random()`. `state.date` is **not** read off the fetched entry — a stale `prompts.json` (cron failure) must not freeze the doodle storage key on yesterday.
- **Theme via CSS custom properties** (`--bg`, `--ink`, `--accent`) set on `.app` by `applyPalette()`. Add new themeable colors as variables, not hardcoded values.
- **Doodles are inline SVG line-art using `stroke="currentColor"`** so they inherit `--accent`. New doodles must follow this (viewBox `0 0 100 100`, no hardcoded colors).

## Invariants to preserve

- **Doodle mode's drawing `<canvas>` is its only content layer**; there is no move tool. The eraser uses `globalCompositeOperation = "destination-out"` on the canvas only. `save()` composites a **header band** (rounded accent box with the prompt word + date) *above* the drawing — the output canvas grows by the band height, never overlapping the strokes; all band math is in CSS px under the `dpr` transform.
- **`.toolbar[hidden]` needs an explicit `display:none` rule** — the author `.toolbar{display:flex}` otherwise overrides the `hidden` attribute. (Same trap applies to any element given a `display` and toggled via `hidden`.) The `.icon-btn` topbar buttons (⟳ update) carry the same explicit `[hidden]` rule for that reason. The mode layers are instead shown/hidden purely via `.app[data-mode="…"]` selectors (no `hidden` attribute), so this trap doesn't apply there.
- Canvas drawing is DPR-aware (`fitCanvas`) and stores strokes in CSS pixels.
- **The drawing canvas is hidden outside doodle mode via CSS** (`.app:not([data-mode="doodle"]) .layer-canvas { display:none }`), not cleared — so the pixels survive a round-trip back to doodle mode. Don't "fix" leakage by clearing the canvas on mode switch.
- **`registerSW()` must not wait on `window.load` unconditionally.** It runs from a dynamic import, so `load` may already have fired and a listener added then never runs — the service worker would never register. `js/pwa.js` registers immediately when `document.readyState === "complete"` (regression-tested in `test/pwa.test.mjs`).
- **Undo is snapshot-based**: `pushUndo()` captures canvas pixels *before* each action (stroke, erase, clear). If you add a new mutating action, call `pushUndo()` at its start.
- **Doodle drawings persist per day across reloads.** After each mutating action `persist()` writes `{ img: canvas dataURL, word, palette }` to `localStorage` under `mindbob:doodle:<date>`, pruning all other `mindbob:doodle:*` keys so only the current day is kept there — but **past days are archived into the gallery first**: `archiveStale()` runs at the top of `activate()` (before `restore()` and before any prune can fire), synchronously capturing stale payloads, then downscaling to ≤640px, skipping blank canvases, baking a **neutral white** background behind the strokes (lossy formats have no alpha; the day's `bg` tint is deliberately *not* used, so every gallery thumbnail reads on a common ground), and storing a compressed blob in IndexedDB (`mindbob-gallery`, via `js/galleryStore.js`, FIFO-capped at 730 entries). The localStorage key is removed only after `putEntry` succeeds; if IndexedDB is unavailable the behavior degrades to the old prune. `restore()` re-applies today's drawing once per load in `activate()` (after `fitCanvas()`), redrawing scaled to the live canvas. If you add a new mutating action, call `persist()` at its end (mirror of the `pushUndo()` rule). All storage access is `try/catch`-wrapped so disabled/full storage degrades gracefully.
- **WebP encoding must be feature-checked**: `canvas.toBlob(cb, "image/webp")` silently substitutes PNG on Safari/Firefox — check `blob.type` (see `encodeThumb()`: WebP → JPEG → PNG) and derive file extensions from the stored `type`, never assume.
- **Gallery labels fall back to the prompt, never "doodle".** `labelFor(entry)` (in `js/galleryView.js`, exported + unit-tested) resolves a thumbnail's title to `entry.word || promptFor(entry.date)` — the day's deterministic date-seeded prompt — so legacy/blank entries still read as a real word. `archiveOne()` backfills the same way when banking, so new entries are never stored word-less. The card word, viewer meta, and download filename all go through `labelFor`.
- **Saved images are named `mindbob_<prompt>_<date>.png`** (`filename()` in `save()`), e.g. `mindbob_feather_2026-06-27.png` — `<prompt>` is the date-seeded doodle prompt word; empty parts (offline fallback's blank date) are dropped to avoid doubled `_`. Unique per day; don't revert to a static name. Gallery downloads use the same shape via `galleryFilename()` with the extension derived from the blob type.

## Commands

```bash
# local preview — any mode name from MODES works as a hash
python3 -m http.server 8765
#   http://localhost:8765/index.html            (dump — the default landing mode)
#   http://localhost:8765/index.html#checklist    (checklist)
#   http://localhost:8765/index.html#mood         (mood tracker)
#   http://localhost:8765/index.html#doodle       (doodle mode — also used for testing)

# run unit tests (Node built-in runner, no deps)
node --test

# regenerate data (no token locally -> uses fallback banks). Re-running on the
# same day is upgrade-only: a no-op if today's entry is already best-tier, and
# a failed retry keeps the existing entry byte-identical. Force with:
#   FORCE_REGENERATE=1 node scripts/generate-prompt.mjs
node scripts/generate-prompt.mjs
python3 scripts/make-icons.py            # after changing brand colors
```

## Verifying UI changes

There's a `chromium` binary available for headless screenshots. **Snap confinement blocks writing screenshots into the scratchpad/tmp — write them under `/home/<user>/` instead.** For interaction tests (drawing, clicks, swipes), drive Chrome via the DevTools Protocol (`--remote-debugging-port`) using Node's global `fetch`/`WebSocket`; `Input.dispatchMouseEvent` triggers the app's pointer-event handlers. The full launch/drive recipe (including the gotchas: hash-mode tests need a fresh tab, measure click targets after images decode) lives in `.claude/skills/verify/SKILL.md`.

## Cron timing

`.github/workflows/generate-daily.yml` runs **twice a day** in **UTC**, targeting Singapore mornings: the main cron (`20 20` → commits ~04:20–05:35 SGT) generates the doodle prompt, then commits `data/prompts.json`; the retry cron (`50 21` → ~06:20–07:05 SGT) re-runs the same job, which — because the script is upgrade-only — regenerates **only** entries that fell back (or everything, if the first run hard-failed) and is a commit-free no-op otherwise. `workflow_dispatch` is safe to trigger anytime; its `force` input maps to `FORCE_REGENERATE=1`. Adjust both cron lines together if the target timezone changes.
