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

## Done in v0.3
- Smarter exams: Mixed / Weak spots / Random card choice weighted by lapses, recent forgets and recall chance
- Wrong options of the same kind (numbers with numbers, commands with commands), same subject and tag first
- Typed-answer questions (exact for numbers and addresses, one-letter typo allowed for words), mixed style
- Exam length capped to the cards available, with a clear note; flag missed cards from the report
- Import flashcards and question banks from CSV / TSV / Excel paste / JSON
- Update check: the Windows app tells you when a new release is out and downloads it in one click

## Done in v0.4
- Notion connection (Windows app): you choose which pages and databases Bloom reads and which subject each feeds
- Bloom's own extraction engine, no AI needed: database rows, toggles, "term – meaning" lists, nested lists, tables, Q/A, question headings, bold terms, highlighted words → cards
- Incremental sync with stable Notion ids: edits update the same card and keep progress; removed items pause their card
- Inbox to check new finds (or "add directly" for databases); discarded items don't come back
- Status written back to Notion (Learning / Known) once a word has been studied in Bloom
- Empty meanings filled from the free dictionary for English subjects
- Picture search (Wikipedia, Wikimedia Commons, Openverse; photos or diagrams) with credits, in the card editor and the inbox
- Notion key kept in Windows Credential Manager; demo workspace in the browser version

## Done in v0.4.1
- Fill in missing examples (not just meanings) from the dictionary, plus a "Fill in examples" button in the inbox; plural/past forms looked up
- Pictures: Bloom identifies itself to picture libraries, tries the next picture if one won't download, and shows the real reason when a library refuses
- Warning when Status settings would label progress wrongly; setup steps match Notion's new "connection / API token" wording

## Done in v0.4.2 (found by testing on the real PC)
- Pictures from Wikipedia/Commons use Wikimedia's standard thumbnail widths (330/960 px); other widths are refused
- Broken thumbnails are hidden from the picture grid
- "Use suggested values" fixes misleading Status settings in one click
- Plain-language message when a Notion page isn't shared with Bloom; examples wrap instead of being cut off

## Done in v0.4.3 (second round of testing on the real PC)
- Stricter rules: labels ("Team:", "Goal:"), dates, times, checkbox tasks, link lists and tables without Word/Meaning columns are no longer cards; tested against the real English and SKN MIPSA page structures
- Per-page pattern picker with counts in the preview
- "Study them now" after adding cards from the inbox (study only those cards)
- Pictures come through Openverse only (photos or illustrations); it includes Wikimedia Commons, whose own image server now refuses apps

## Done in v0.4.4 (bug reported by Khaled)
- Discarding is reversible: "Discarded (N) · Bring back" in the inbox and per source; discarded items also return when edited in Notion
- Only cards you actually add count as "already have": Sync now re-checks everything, so deleted cards come back to the inbox (auto-sync stays incremental)

## Next (v0.5)
- Optional, pluggable AI helper for free-form notes (a free local model via Ollama, or Claude / OpenAI with your own key). Bloom keeps working fully without it
- Mermaid diagrams on cards; more Notion block types (synced blocks, inline databases as sources)

## Later
- Silent auto-install of updates (needs a signing key stored as a GitHub secret)
- Real recorded pronunciations from the dictionary when online
- Photo → cards (on-device text recognition), picture cards with hidden labels
- Browser extension (Chrome/Edge) sending words to Bloom
- Sprout AI explanations (needs an AI key), Arabic RTL interface, Android/iOS builds
- Anki .apkg import

## Rules
- Never punish inactivity; no guilt notifications; no public leaderboards
- Growth reflects recall evidence (FSRS stability), not time or clicks
- WCAG 2.2 AA, keyboard reachable, reduced-motion respected, never color alone
