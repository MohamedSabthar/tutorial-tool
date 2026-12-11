# Choreo Labs Tutorial Studio

This is a desktop app (Tauri) in which a headless Claude Code agent records Choreo Labs (formerly WSO2) product tutorials in VS Code with Playwright. The user then edits them in a Studio window: preview, timeline, agent-written React overlays, explainer scenes, ElevenLabs voice-over and GPU export.

- **Design:** `docs/PLAN.md`
- **Build plan with progress tracker:** `docs/Implementation.md`. Work through it **in order, one step at a time**.
- **UI mockups:** `ui/` (Design Component `.dc.html` files; see `ui/README.md`)

## Workflow

- Each step in `docs/Implementation.md` must end in something **testable in the UI** (`pnpm dev`). Finish the step's "Done when" check, run the checks below, and tick the step in the progress tracker. Record any change from the plan in the Decisions log.
- **Commit after each step:** one commit per step, message `step X.Y: <summary>`. Never add AI co-author trailers or "Generated with" lines.
- Hand the user short UI test instructions for what the step added.

## Commands

```bash
pnpm install          # install workspace deps
pnpm dev              # run the Tauri app (Vite on :1420 + Rust shell; engine reloads on code changes)
pnpm dev:web          # frontend only, in the browser
pnpm typecheck        # tsc -b across all project references
pnpm lint             # eslint
pnpm test             # vitest (projects: packages/*, apps/engine)
npx prettier --write . # format
```

Run `pnpm typecheck && pnpm lint && pnpm test` before every commit.

## Layout

```
apps/desktop      Tauri v2 shell (src-tauri/, Rust) + React 19/Vite 8 UI (src/)
apps/engine       Node sidecar: RPC, agent sessions, recorder, TTS, export
packages/core     zod schemas, patches, time mapping, RPC types
packages/recorder Playwright launchers (VS Code first) + tut helpers
packages/stage    composition runtime (R3F stage, virtual clock, camera)
packages/overlay-sdk, overlays-core, scenes-core   overlay/scene authoring
packages/tts      ElevenLabs client
packages/exporters GPU MP4, SRT/VTT, Markdown
packages/ui       Choreo Labs design tokens + shared React components
workspace-v2/     (generated, git-ignored here) the agent's knowledge base: its own git repo,
                  copied once from workspace/ (which this branch never writes)
```

## Conventions

- **Environment:** Node 20.19 (`.nvmrc`), pnpm 10, TypeScript 5.9 strict, ESM everywhere. Packages export TS source (`"exports": "./src/index.ts"`); `tsc -b` only type-checks.
- **Imports:** `import type` for type-only imports (enforced by lint).
- **Validation:** zod at every I/O boundary (RPC, files, agent tool inputs, timeline patches).
- **Timeline changes:** `tutorial.json` changes only via validated patches, so undo/redo and window sync work.
- **Overlays and scenes** must be pure functions of time: no `Date.now`, unseeded `Math.random`, timers, CSS animations or transitions.
- **UI styling** (Phase 13): the app chrome uses a neutral, TUFFUI-style theme, light and dark (Settings → Appearance). The **video** follows marketing's demo-video identity (`docs/video-identity/`: SKILL.md rules, `demo-video-kit.html` reference) in every app theme: one flat ground per video (Mist `#EAF6FF` by default, Blackout `#050A1C`), Sora 400/600, Cobalt `#1F4FFF` for what matters, signal orange `#FF4600` only as one small dot or rule (never text or a fill), the kit's four eases, nothing under 24 px, 134 px margins, the bottom 15% left to captions, one pointer per target. Take values from `@studio/overlay-sdk` (`useGround`, `ease`, `layout`, `MotionText`, `POINTER`) or `tokens.video` (`packages/ui`); the old `theme` export only keeps saved overlays loading. The brand check (Phase 16: every frame measured by `brandRules` in `@studio/overlay-sdk`, optionally reviewed by eye by the agent) is the one verdict: the editor's Brand check panel, `check_scene`, `check_video` (pipeline QA) and the export screen all show it; `check_overlay` enforces the text checklist. Draw the logo with `ChoreoLogo` / `ChoreoMark` (`@studio/overlay-sdk`) or `Logo` (`@studio/ui`); never type the company name as a logo.
  - App chrome: borderless layers (page → `Shell` → `ShellPanel` → `Inset`), pill buttons, one blue accent (Choreo Labs blue) for the main action and the agent, tinted `StatusPill`s. Geist, Geist Mono for data, Sora for display titles.
  - Use the kit in `packages/ui` (`kit.tsx`, `glyphs.tsx`, `components.tsx`) and its `--ui-*` tokens (`--ui-bg`, `--ui-fg`, `--ui-muted`, `--ui-surface`, `--ui-inset`, `--ui-f04…f12`, `--ui-brand`, `--ui-positive/negative/warning` and their `-15` tints). Don't put raw hex values in app code.
  - Write text on brand fills as `--ui-on-fill`.
  - Words: follow the glossary in `docs/ux-review/index.html` (Recording, Script, Voice-over, Check the script, Explainer, Overlay, Note, Ask the agent). Technical detail (IDs, costs, tool names) goes behind "Details".
- **Accessibility:** real buttons, links and inputs, a label on every control, keyboard reachable.
- **Licences:** no commercially licensed dependencies (no Remotion).
- **Secrets:** API keys never go in the repo, logs or agent context.
