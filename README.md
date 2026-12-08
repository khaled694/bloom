# Bloom — where knowledge grows

A calm, colorful learning app: flashcards with real FSRS spaced repetition, quizzes, matching, mock exams, a Knowledge Garden that grows from what you truly remember, a study planner and insights. Everything stays on your device.

## Get the Windows app

### Option A — download it
Open **Releases** on the GitHub page (https://github.com/khaled694/bloom/releases), download the newest **Bloom_x.y.z_x64-setup.exe** and run it.

Every merge into `main` builds a new installer and publishes it as a release named after the version in `src-tauri/tauri.conf.json`. Bump that version for each release.

### Option B — build it on your PC
1. Install **Node.js 22**, **Rust** (https://rustup.rs) and the **Visual Studio C++ Build Tools** (“Desktop development with C++”). WebView2 is already on Windows 10/11.
2. In this folder run:
   ```
   npm install
   npm run tauri build
   ```
   `npm install` downloads the libraries; `npm run tauri build` compiles Bloom and creates the installer in `src-tauri/target/release/bundle/nsis/`.

## Develop
```
npm install         # download the libraries
npm run dev         # run in the browser at http://localhost:5173
npm run tauri dev   # run as a desktop window with live reload
npm test            # run the unit tests
npm run build       # type-check and build the web bundle
```

## What's inside
- `src/db/` — data model (Dexie / IndexedDB), study queue, reviews, undo, sample decks, backup
- `src/lib/scheduler.ts` — FSRS scheduling (ts-fsrs), interval previews
- `src/lib/dictionary.ts` — word lists → cards (free Dictionary API + optional translation)
- `src/pages/` — Overview, Study, Library, Deck, Card editor, Add cards, Practice, Exams, Garden, Planner, Insights, Settings
- `src/styles/` — design tokens (light/dark) and styles from the Bloom design
- `src-tauri/` — Windows desktop shell, global shortcut **Ctrl+Shift+B** for quick add

## Importing
**Add cards → Import a file** accepts CSV, tab-separated text (paste straight from Excel or Google Sheets) and JSON.

| Format | Columns |
|---|---|
| Flashcards | `front, back` (optional `example, tags`) |
| Question bank | `question, correct, wrong1, wrong2, wrong3` (optional `explanation, topic`) |
| JSON | `[{ "question": "…", "options": ["…"], "answer": 0 }]` |

Question-bank cards keep their wrong answers for quizzes and mock exams, and still work as normal flashcards.

## Updates
The Windows app checks GitHub once a day and shows a banner when a newer release is out (**Settings → About Bloom** checks on demand).

## Keyboard
| Where | Keys |
|---|---|
| Anywhere | Ctrl K search & commands (type `>` for commands) · Ctrl Shift B quick add · Ctrl Shift N create |
| Study | Space flip · 1 Again · 2 Hard · 3 Good · 4 Easy · Ctrl Z undo · E edit · F flag · R hear it (Shift R slowly) · Esc leave |
| Quiz | 1–4 answer · Enter next |

## Privacy
No account, no tracking, no leaderboards. Data lives in the app on your device; use **Settings → Back up** to save a copy. Only the word lookup (paste a list / quick add) talks to the internet, and only to send the word being looked up.

See `PLAN.md` for the roadmap.
