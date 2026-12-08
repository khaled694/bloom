# Bloom — notes for Claude Code

Read PLAN.md first. Design source: the "Bloom — App Design" canvas.

## Commands
- `npm run dev` — run in the browser at http://localhost:5173
- `npm run tauri dev` — run as a desktop app (needs Rust + WebView2)
- `npm test` — unit tests (Vitest)
- `npm run build` — type-check and build the web bundle
- `npm run tauri build` — build the Windows installer

## Conventions
- Colors only through CSS variables in `src/styles/tokens.css`; never hard-code in components
- Data access goes through `src/db/` (Dexie) and `src/lib/scheduler.ts`; components never call ts-fsrs directly
- Keep animations short (≤250 ms) for frequent actions; respect `prefers-reduced-motion` and the Animation setting
- Every icon-only button needs `aria-label`; never convey meaning with color alone
- Focus mode hides decoration and gamification but must not remove features
