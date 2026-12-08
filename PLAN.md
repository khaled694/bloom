# Bloom — build plan

Bloom is a local-first learning app for Windows (mobile later): flashcards with real FSRS scheduling, quizzes, games, a Knowledge Garden and calm exam tools.

## Stack
- **UI:** React 19 + TypeScript + Vite, plain CSS with design tokens (`src/styles/`)
- **Desktop shell:** Tauri 2 (`src-tauri/`), Windows installer built by GitHub Actions
- **Data:** IndexedDB via Dexie, stays on the device; export/import as JSON
- **Scheduling:** `ts-fsrs` (FSRS-6), desired retention set in Settings
- **State:** Zustand for settings (persisted), `dexie-react-hooks` for live data
- **Icons:** lucide-react; fonts: Plus Jakarta Sans (headings), Inter (text), JetBrains Mono (code)

## Phases
1. **Foundation** — scaffold, tokens (light/dark), Focus/Balanced/Playful modes, app shell (sidebar, top bar, mobile bottom bar)
2. **Learning engine** — data model, FSRS scheduling, study queue, undo, sample decks, unit tests
3. **Core loop** — dashboard from real data, study session (flip, 1–4 ratings with real intervals, keyboard, undo, flag, suspend), session results
4. **Content** — library, deck page, card editor with pictures (paste/drop/browse), paste-a-list bulk add with dictionary lookup, quick add (Ctrl+Shift+B on Windows), Ctrl+K search, create menu
5. **Practice** — quiz built from your cards, matching game, mock exam (timed, non-gamified) with history
6. **Growth** — Knowledge Garden from recall evidence, study planner with exam date, insights
7. **Settings** — theme, mode, accent, reading size, density, motion, companion, retention, new cards/day, export/import, remove sample decks
8. **Packaging** — Tauri config, Windows build workflow, README

## Done in v0.2
- Read-aloud pronunciation per subject language (speaker buttons, R key, slow, letter-by-letter spelling, optional auto read)
- Listen & spell game with letter-level feedback

## Later
- Smarter exams: weight weak cards, distractors of the same kind, typed answers, imported question banks
- Real recorded pronunciations from the dictionary when online
- Photo → cards (on-device text recognition), picture cards with hidden labels
- Browser extension (Chrome/Edge) sending words to Bloom
- Sprout AI explanations (needs an AI key), Arabic RTL interface, Android/iOS builds
- Anki .apkg import

## Rules
- Never punish inactivity; no guilt notifications; no public leaderboards
- Growth reflects recall evidence (FSRS stability), not time or clicks
- WCAG 2.2 AA, keyboard reachable, reduced-motion respected, never color alone
