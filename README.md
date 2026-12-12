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
- `src/lib/notion/` — Notion client, Bloom's rule-based card extractor, sync engine (with tests and a fake workspace)
- `src/lib/pictures.ts` — picture search through Openverse (includes Wikimedia Commons, Flickr, museums)
- `src/pages/` — Overview, Study, Library, Deck, Card editor, Add cards, Inbox, Connections, Practice, Exams, Garden, Planner, Insights, Settings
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

## Connect Notion (Windows app)
1. Open [notion.so/my-integrations](https://www.notion.so/my-integrations) → **New connection** → name it *Bloom*, choose **API token** (not OAuth), keep **Read content** and **Update content** on.
2. Copy the token (`ntn_…`), open Bloom → **Connections**, paste it and press **Connect**. It's stored in Windows Credential Manager.
3. Share only what Bloom may read: the connection's **Access** tab, or a page's **•••** → **Connections** → **Bloom**.
4. In Bloom, **Choose what to sync**, pick the subject it feeds, and check the preview.

New cards wait in the **Inbox**. Bloom finds them with its own rules, no AI:

| Write this in Notion | Card |
|---|---|
| Database row (Word, Meaning, Example, Status) | Word → Meaning; Status gets Learning/Known as you study |
| ▸ Toggle with content inside | Toggle title → content |
| `ubiquitous – found everywhere`, `OSPF = link-state`, `grasp: understand` | term → meaning |
| A short list item with indented items | item → nested items |
| Table with Word/Term and Meaning/Definition columns | one card per row |
| `Q: … A: …`, or a heading ending in `?` | question → text under it |
| **Bold term** at the start of a line | term → rest of the line |
| Highlighted or underlined words in a sentence | fill in the blank |

## Updates
The Windows app checks GitHub once a day and shows a banner when a newer release is out (**Settings → About Bloom** checks on demand).

## Keyboard
| Where | Keys |
|---|---|
| Anywhere | Ctrl K search & commands (type `>` for commands) · Ctrl Shift B quick add · Ctrl Shift N create |
| Study | Space flip · 1 Again · 2 Hard · 3 Good · 4 Easy · Ctrl Z undo · E edit · F flag · R hear it (Shift R slowly) · Esc leave |
| Quiz | 1–4 answer · Enter next |

## Privacy
No account, no tracking, no leaderboards. Data lives in the app on your device; use **Settings → Back up** to save a copy. Only these talk to the internet: the word lookup (sends the word), picture search (sends the search words), the update check, and Notion sync (only the pages you shared with Bloom).

See `PLAN.md` for the roadmap.
