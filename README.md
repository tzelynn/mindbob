# mindbob

A calm place to dump whatever is in your head. Hosted on GitHub Pages, installable to
a phone home screen as a PWA, and built to load instantly.

https://tzelynn.github.io/mindbob/

Four modes live behind a single menu in the top bar; on a phone you can also
swipe left/right to move between them.

- **Dump mode** — the landing screen: type any random thought and dump it. Notes are
  grouped by day; tap one to edit it.
- **Checklist mode** — a monthly checklist plus an ad-hoc to-do list.
- **Mood mode** — log the day's mood and browse a week/month/year history.
- **Doodle mode** — draw the daily prompt word with a per-day colour palette, erase, undo,
  and save your drawing (the saved image carries the prompt + date in a little header box).
  Past days' drawings collect automatically in a **gallery** (stored in your browser's
  IndexedDB as small compressed images — view, download, or delete them anytime).

## How it works

Notes, to-dos, moods and doodles are stored only in your browser on that device
(localStorage/IndexedDB). Nothing is uploaded, and clearing site data deletes them.

```
GitHub Actions (cron, 2×/day: main run each morning + an upgrade-only retry)
  └─ scripts/generate-prompt.mjs   → data/prompts.json   (daily doodle word)
GitHub Pages (static)
  └─ index.html → theme + render (doodle mode also fetches the word)
```

No build step, no framework, no secrets to configure. Vanilla HTML/CSS/JS (ES modules).

## Project layout

| Path | Purpose |
|------|---------|
| `index.html`, `styles.css` | App shell + calming theme (palette via CSS variables) |
| `js/main.js` | Entry: theme, mode menu + swipe navigation, register SW |
| `js/modes.js` | Mode order + swipe classification (shared by menu, swipe, hash) |
| `js/dump.js` / `js/dumpDecorate.js` | Mind-dump notes (storage + render, landing mode) |
| `js/palette.js` | Curated calming palettes; one per day (deterministic) |
| `js/doodleDecorate.js` | Doodle canvas (draw/erase/undo/save + per-day persistence) |
| `js/galleryStore.js` / `js/galleryView.js` | Past-doodles gallery (IndexedDB store + overlay UI) |
| `js/prompts.js` | Daily date-seeded doodle prompt word (deterministic) |
| `js/mood.js` / `js/moodDecorate.js` | Mood tracker (storage + render) |
| `js/brain.js` / `js/brainDecorate.js` | Checklist (storage + render) |
| `js/update.js` | ⟳ pull the latest deploy into an installed PWA |
| `data/prompts.json` | Generated daily doodle words |
| `scripts/lib.mjs` | Shared fetch-retry/timeout + upgrade-only helpers for the cron worker |
| `scripts/generate-prompt.mjs` | Cron worker (daily doodle word) |
| `scripts/make-icons.py` | Regenerates PWA icons |
| `test/*.test.mjs` | Unit tests (Node built-in runner, no deps) |
| `.github/workflows/generate-daily.yml` | The daily schedule (main + retry crons) |

## The daily cron

`.github/workflows/generate-daily.yml` runs twice a day (times chosen early and
off-the-hour because GitHub's scheduler queues runs 30–75 min late):

- `20 20 * * *` UTC → commits **~04:20–05:35 SGT** → doodle prompt
- `50 21 * * *` UTC → commits **~06:20–07:05 SGT** → retry: re-attempts only if the first
  run fell back to the word list or failed outright;
  a no-op with no commit when the morning run fully succeeded

Edit both cron lines to match your timezone. To test now: **Actions → Generate daily doodle prompt →
Run workflow** (safe to run anytime — it won't overwrite good entries; tick the **force**
input to regenerate regardless). It uses GitHub Models via the built-in `GITHUB_TOKEN`
(free tier easily covers a few calls/day), retries transient failures with backoff, and
falls back to a built-in word list when the LLM stays unavailable.

## Local development

```bash
python3 -m http.server 8765
# open http://localhost:8765/index.html         (dump — the landing mode)
# open http://localhost:8765/index.html#checklist (checklist)
# open http://localhost:8765/index.html#mood      (mood tracker)
# open http://localhost:8765/index.html#doodle    (doodle mode)

# run the unit tests (Node's built-in runner, no dependencies):
node --test

# regenerate data locally (no token -> uses the fallback word list).
# Re-running on the same day is a no-op unless an entry can be upgraded;
# prefix with FORCE_REGENERATE=1 to regenerate regardless:
node scripts/generate-prompt.mjs
python3 scripts/make-icons.py
```

## Install as a "widget"

Open the site on your phone → browser menu → **Add to Home Screen**. It launches
fullscreen (no browser chrome) ready to type, and works offline via the
service worker. (True live home-screen widgets require a native app and are out of scope.)

## Updating an installed app

An installed PWA is served from the service worker's cache, so it can lag a deploy. Tap the
**⟳** button in the top bar to pull the latest version: it re-checks `sw.js`, and if nothing
changed there it clears the cached assets anyway, then reloads. Your saved doodles, moods,
notes and to-dos are untouched — they live in IndexedDB/localStorage, not the cache.
