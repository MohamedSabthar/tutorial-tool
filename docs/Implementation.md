# WSO2 Tutorial Studio: implementation plan

This is the step-by-step build plan for the design in [`PLAN.md`](./PLAN.md). The UI follows the mockups saved in [`../ui/`](../ui/README.md) (Projects → Brief → Live → Storyboard → Studio → Agent fix → Export).

**How to use this document**
- We work through the steps **in order, one step at a time**. Every step ends in something runnable or testable.
- Each step lists its **goal**, the **work**, the **files** it touches, and a **Done when** check. A step counts as done only when that check passes.
- When a step is finished, tick it in the [Progress tracker](#progress-tracker) and note anything that changed from the plan under [Decisions log](#decisions-log).
- If a step turns out bigger than expected, split it (e.g. `3.4a`, `3.4b`) instead of skipping ahead.
- **Every step ends with a UI test.** After a step, the app (`pnpm dev`) shows what the step added, so it can be tested end to end in the UI before moving on. Findings go in the Decisions log or become fix-up steps.

---

## Ground rules

| Area | Choice |
|---|---|
| Machine | macOS 15 on arm64. Rust 1.98, Node 20.19, pnpm 10.11, ffmpeg, VS Code 1.140 and Claude Code 2.1 are already installed. |
| Monorepo | pnpm workspaces plus TypeScript project references. Everything is ESM. |
| Language | TypeScript (strict) for everything except the Tauri shell (Rust). |
| Desktop | Tauri v2 with a React 18 + Vite UI and two windows (`studio`, `live`). |
| Engine | A Node sidecar (`apps/engine`) running Fastify and `ws`. The UI talks to it over a local WebSocket using a typed RPC and event protocol. |
| Agent | `@anthropic-ai/claude-agent-sdk` (`query()`, streaming input, in-process MCP tools). |
| Validation | `zod` for every schema: timeline, RPC, tool inputs. |
| Tests | `vitest` for unit and integration tests, `@playwright/test` for the recorder and end-to-end tests. |
| Lint/format | ESLint (flat config) + Prettier. A custom ESLint rule pack enforces determinism in overlays and scenes. |
| Styling (UI) | WSO2 Slides design-system tokens, light theme: white `#FFFFFF`, `#F3F3F3` surfaces, `#D7D7D7` hairlines, navy `#13213B` text, orange `#FF5800` primary with white text, steel blue `#4F7AA3` for annotations and gates, Inter, 14px radii. |
| Licences | No commercially licensed dependencies: no Remotion. GSAP and its plugins are free to use. three.js, R3F and mp4-muxer are MIT. |
| Secrets | `ANTHROPIC_API_KEY` (or the Claude login) and `ELEVENLABS_API_KEY` live in the macOS Keychain through Tauri, or in `.env.local` in dev. They're never committed. |

**Repo layout (target)** is the one in `PLAN.md`: `apps/desktop`, `apps/engine`, `packages/{core,recorder,stage,overlay-sdk,overlays-core,scenes-core,tts,exporters,ui}` and a separate git repo `workspace/`.

> `packages/ui` is a new addition compared with PLAN.md: the shared React component kit built from the design tokens (Button, Segmented, Chip, Panel, Pin, Timeline lanes). It's used by both windows.

---

## Progress tracker

- [x] **Phase 0: Foundations**
  - [x] 0.1 Monorepo scaffold
  - [x] 0.2 `packages/core` schemas
  - [x] 0.3 Engine skeleton and RPC
  - [x] 0.4 Tauri shell with two windows
  - [x] 0.5 `packages/ui` design tokens and kit
  - [x] 0.6 Workspace repo bootstrap
- [x] **Phase 1: VS Code recorder and Live window**
  - [x] 1.1 VS Code launcher
  - [x] 1.2 Recorder helpers and `events.jsonl`
  - [x] 1.3 Live screencast
  - [x] 1.4 Take post-processing
  - [x] 1.5 Hand-written reference tutorial
  - [x] 1.6 Live window UI (static data)
- [x] **Phase 2: Stage, overlay SDK, Studio preview**
  - [x] 2.1 Stage runtime and virtual clock
  - [x] 2.2 Video plane and camera
  - [x] 2.3 Overlay SDK hooks
  - [x] 2.4 Core overlays
  - [x] 2.5 Overlay hot-loading (Vite middleware)
  - [x] 2.6 Timeline store, patches, undo
  - [x] 2.7 Studio window: preview and timeline
  - [x] 2.8 Studio window: inspector and library
- [x] **Phase 3: Agent loop and self-learning skills**
  - [x] 3.1 Agent session manager
  - [x] 3.2 MCP tools: timeline and project
  - [x] 3.3 MCP tools: `run_script` and `inspect_ui`
  - [x] 3.4 Seed skills and CLAUDE.md
  - [x] 3.5 Pipeline orchestration and gates
  - [x] 3.6 Repair and research loop
  - [x] 3.7 Retrospective and knowledge commits
  - [x] 3.8 Projects, Brief and Storyboard screens
- [x] **Phase 4: Voice-over and post-production**
  - [x] 4.1 ElevenLabs client
  - [x] 4.2 Narration and voice-over generation
  - [x] 4.3 Timing fit
  - [x] 4.4 Auto-overlays from events
  - [x] 4.5 Captions model
- [x] **Phase 5: Interaction: annotations, chat, agent-written overlays**
  - [x] 5.1 Annotation tools on the preview
  - [x] 5.2 Annotation → agent context
  - [x] 5.3 `check_overlay` with rendered frames
  - [x] 5.4 Agent runs, snapshots and Agent fix review
  - [x] 5.5 Overlay library promotion
- [x] **Phase 6: Explainer scenes**
  - [x] 6.1 Scene model and scene track
  - [x] 6.2 `SceneFrame`, `useBeat`, `useRecordingFrame`
  - [x] 6.3 Transitions
  - [x] 6.4 `insert_explainer` and the storyboard flow
  - [x] 6.5 `check_scene` and the scene library
- [x] **Phase 7: Export**
  - [x] 7.1 Headless GPU render host
  - [x] 7.2 Frame stepping and capture
  - [x] 7.3 Hardware encode, audio mux, chunking
  - [x] 7.4 Fast path (canvas → VideoEncoder) (skipped: not applicable, see Decisions)
  - [x] 7.5 SRT/VTT and the Markdown doc
  - [x] 7.6 Export screen
  - [x] 7.7 Voice-first recording
- [ ] **Phase 8: Hardening and packaging**
  - [x] 8.1 Parity and determinism test suite
  - [ ] 8.2 Sidecar packaging and app bundle
  - [ ] 8.3 Settings, secrets and onboarding
- [ ] **Phase 9 (later): Web console target**
- [ ] **Phase 10: Production quality**
  - [ ] 10.1 Research-first flow, one storyboard review with screens, voice alignment, auto re-take
  - [ ] 10.2 Pronunciation dictionary
  - [x] 10.3 16:9 recording at 2×
  - [ ] 10.4 Clean product window on every take
  - [ ] 10.5 Final QA of the rendered video
- [x] **Phase 11: Tutorial series**
  - [x] 11.1 Series model and screens
  - [x] 11.2 The agent writes the series outline
  - [x] 11.3 Series context for each part
  - [x] 11.4 Where each part starts
  - [x] 11.5 Series in the outputs
  - [x] 11.6 Explainers designed by the agent
- [ ] **Phase 12: Feed mode (record from the user's clicks)**
  - [x] 12.1 Capture and codegen
  - [x] 12.2 The `from_capture` stage
  - [ ] 12.3 Polish
  - [x] 12.4 Every interaction, with marked shots
  - [x] 12.5 Saved demos, restarts and a real-browser test
- [x] **Phase 13: UI redesign** (plan and progress: `docs/ux-review/redesign-progress.md`)
  - [x] 13.1 Kit v2 and theme
  - [x] 13.2 App shell
  - [x] 13.3 Home
  - [x] 13.4 Making
  - [x] 13.5 Series outline
  - [x] 13.6 Studio editing
  - [x] 13.7 Studio agent
  - [x] 13.8 Export
  - [x] 13.9 Settings
  - [x] 13.10 Cleanup
- [x] **Phase 14: Demo video identity** (branch `video-identity`)
  - [x] 14.1 Branch, separate workspace, phase doc
  - [x] 14.2 Tokens, fonts and motion library
  - [x] 14.3 Ground, recording card, camera, captions
  - [x] 14.4 Pointing out (on the recording)
  - [x] 14.5 Openers, closers, name card
  - [x] 14.6 Transitions
  - [x] 14.7 Explainers: diagram kit and the ten scene patterns
  - [x] 14.8 Chat views and picture in picture
  - [x] 14.9 Agent guidance and checks
  - [x] 14.10 App surfaces, export, docs
- [ ] **Phase 15: Reusable script portions**
  - [x] 15.1 Per-product script library (portions, verification, agent tools, Knowledge panel)
- [ ] **Phase 16: Brand check**
  - [x] 16.1 Measured brand pass (every frame, rules, report items, RPC)
  - [x] 16.2 Report panel in the editor (whole video or a range)
  - [x] 16.3 Send picked items to the agent (notes, Keep/Undo, re-measure)
  - [x] 16.4 Optional visual review by the agent
  - [x] 16.5 One verdict everywhere (check_video, QA, export warning, docs)
- [x] **Phase 17: Locked identity**
  - [x] 17.1 The agent never changes the cards, their transitions, the ground or the freeze zoom
  - [x] 17.2 One identity guide for everyone (read-only for the agent, restored from the app)
  - [x] 17.3 Tokens-only lint for agent-written scenes and overlays
  - [x] 17.4 Workspace setting, on by default: export needs a passing brand check

---

## Phase 0: Foundations

### 0.1 Monorepo scaffold
**Goal:** an empty monorepo that builds, lints and tests.
- `git init`, `.gitignore` (node_modules, dist, target, `.env*`, `workspace/projects/*/recordings`), `.editorconfig`, `.nvmrc` (20).
- Root `package.json` with pnpm workspaces (`apps/*`, `packages/*`), plus scripts `dev`, `build`, `test`, `lint`, `typecheck`.
- `tsconfig.base.json` (strict, `moduleResolution: bundler`, `jsx: react-jsx`) and per-package `tsconfig.json` with references.
- ESLint flat config, Prettier, and Vitest workspace config.
- Create empty packages with `package.json`, `src/index.ts` and one trivial test each.

**Files:** `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `vitest.workspace.ts`, `apps/*/package.json`, `packages/*/package.json`
**Done when:** `pnpm i && pnpm typecheck && pnpm lint && pnpm test` all pass.

### 0.2 `packages/core`: schemas
**Goal:** one source of truth for every data shape.
- **Zod schemas:** `Project`, `Timeline`, `Take`, `Scene` (recording | explainer), `Segment` (src | hold | freeze | speed), `Step`, `OverlayInstance`, `Anchor`, `Transition`, `Caption`, `Annotation`, `Beat`, `VoiceLine`, plus `RecorderEvent` (the lines of `events.jsonl`).
- **Patches:** `TimelinePatch` (RFC 6902 subset) with `applyPatch(timeline, patch)` and `invert(patch)` for undo, both validated.
- **Time mapping:** `timeMap(timeline)` converts between output time and source time and back, accounting for scenes, segments and transitions.
- **Exports:** inferred TS types, plus JSON Schema output (`zod-to-json-schema`) for agent tool descriptions.

**Files:** `packages/core/src/{schemas,patch,timemap}.ts`, `packages/core/test/*`
**Done when:**
- Unit tests cover patch apply/invert round-trips.
- `timeMap` passes these cases: holds, a freeze, an explainer inserted between two recording segments, and a transition overlap.
- Invalid patches are rejected with a readable error.

### 0.3 Engine skeleton and RPC
**Goal:** a sidecar process the UI can talk to.
- Fastify server bound to `127.0.0.1` on a random port. On start it prints `READY <port> <token>` to stdout. Every request needs the token: as a header for HTTP, and in the first message for WS.
- **WS protocol** in `packages/core/src/rpc.ts`:
  - Requests `{id, method, params}`, replies `{id, result|error}`, events `{event, data}`.
  - Methods are zod-typed.
  - Start with `ping`, `project.list`, `project.create`, `project.open`.
- **Project store:** reads and writes `workspace/projects/<slug>/` (`tutorial.json`, `CLAUDE.md`).
- **Static media route** `/media/<slug>/...` with HTTP range support, so `<video>` can seek.

**Files:** `apps/engine/src/{main,server,rpc,projects,media}.ts`
**Done when:** a Vitest integration test starts the engine, connects over WS, creates a project and reads it back. A range request returns `206`.

### 0.4 Tauri shell with two windows
**Goal:** the desktop app opens Studio and Live windows that are connected to the engine.
- `apps/desktop` is created from Tauri v2 with the React + Vite template.
- **Windows in `tauri.conf.json`:** `studio` (1440×960) and `live` (1440×900, opened on demand). Each loads a route of the same Vite app (`/#/studio`, `/#/live`).
- **Rust side:**
  - Spawns the engine (in dev: `node apps/engine/dist/main.js`; later the bundled sidecar) and parses `READY <port> <token>`.
  - Exposes `get_engine()` to the webview.
  - Kills the sidecar when the app exits.
- **UI client:** `useEngine()` hook with WS reconnect and typed `call(method, params)` and `on(event)`.
- **Security:** CSP limited to self plus the engine origin. Tauri IPC allow-list limited to the commands we define.

**Files:** `apps/desktop/src-tauri/{tauri.conf.json,src/main.rs,src/engine.rs}`, `apps/desktop/src/{main.tsx,engine.ts,routes/*}`
**Done when:** `pnpm dev` opens the Studio window and shows "Engine connected · ping 2 ms". "Open Live window" opens the second window, which is connected too.

### 0.5 `packages/ui`: design tokens and component kit
**Goal:** reusable UI parts that match the mockups.
- **Tokens:** `tokens.css` and `tokens.ts` from the design system (colours, Inter, 14px radii, shadows, motion `cubic-bezier(0.22,1,0.36,1)`).
- **Components:**
  - AppHeader (traffic-light space, logo mark, icon nav, context pill), Panel, Button (primary/secondary/ghost/danger), Segmented, Chip (status variants), Pin (annotation teardrop), Stepper (pipeline)
  - GateBanner, Field/TextArea/Select, MonoBox, EdgeAccent (orange left strip), Rule (2px orange)
- Bundle the WSO2 mark and logo assets from the design-system zip under `packages/ui/assets`.
- A **`/#/kit`** route in the desktop app renders every component in every state, for visual review.

**Files:** `packages/ui/src/**`, `apps/desktop/src/routes/kit.tsx`
**Done when:** the kit page matches the canvas mockups by eye, in light theme. Tab order works and every control has a label.

### 0.6 Workspace repo bootstrap
**Goal:** the knowledge base that Claude Code sessions run inside.
- Engine command `workspace.init(path)`: creates `workspace/` as its own git repo containing:
  - `CLAUDE.md`: common knowledge, with section headings only for now
  - `.claude/settings.json`: permissions allow-list for the tools the agent needs
  - `.claude/skills/` (empty), `overlays/`, `scenes/`, `theme/wso2.ts`
  - `products.json`, `projects/`
- New projects get `projects/<slug>/CLAUDE.md` from a template (goal, audience, product, constraints).

**Files:** `apps/engine/src/workspace.ts`, `apps/engine/templates/**`
**Done when:** running `init`, then creating a project, gives the expected tree and one initial commit. A manual `claude -p "list your skills" --cwd workspace/projects/demo` prints that it sees the workspace CLAUDE.md. Skills arrive in 3.4.

---

## Phase 1: VS Code recorder and Live window

### 1.1 VS Code launcher
**Goal:** launch a clean, repeatable VS Code with the WSO2 extension under Playwright.
- `@vscode/test-electron` downloads and caches a **pinned** VS Code build in `~/.tutorial-studio/vscode/<version>`.
- Install the extension (marketplace id or VSIX) into an isolated `--extensions-dir`, keyed by extension version.
- **Seeded user settings:** theme, `window.zoomLevel`, font size, `workbench.tips.enabled=false`, notifications off, telemetry off, a fixed window size of 1920×1080 at DPR 1, and an explicit `--disable-workspace-trust`.
- `launchVSCode({product, fixture, record?})` returns `{app, page, close()}` using Playwright `_electron.launch`.
- `products.json` entry for **WSO2 Integrator**.

**Files:** `packages/recorder/src/launch/vscode.ts`, `packages/recorder/src/settings/*.json`
**Done when:** a test opens VS Code with an empty fixture folder, finds the WSO2 Integrator activity-bar item, takes a screenshot at exactly 1920×1080, and closes cleanly. Running it twice gives the same layout.

### 1.2 Recorder helpers and `events.jsonl`
**Goal:** the API that generated scripts call.
- **`tut` helpers:**
  - `tut.step(id, title, fn)` logs step start and end.
  - `tut.click(locator, opts)` and `tut.type(locator, text, {cps})` move along a humanised mouse path (logged as points over time) and type at a human pace.
  - `tut.hold(ms)`, `tut.mask(locator, label)`, `tut.waitIdle()` (network and animation quiet).
- **Target bounding boxes:** each helper resolves the target's bbox. Webview iframes are converted to window coordinates by summing frame offsets.
- **Event stream:** events are typed with `RecorderEvent` and written to `recordings/take-N/events.jsonl` with monotonic `t`, which is aligned to video time using a start marker.
- **`mode: 'dry' | 'record'`:** dry runs use shorter waits, no video, and fail fast with the failing step, error, screenshot and an accessibility snapshot.

**Files:** `packages/recorder/src/{tut,events,bbox,human}.ts`
**Done when:** a sample script clicks into a webview input and types. The logged bbox, drawn over the screenshot, sits exactly on the element. Dry mode reports a deliberately wrong locator as `{stepId, error, screenshot, a11y}`.

### 1.3 Live screencast
**Goal:** the agent's view appears in the Live window as it happens.
- A CDP session on the Electron page runs `Page.startScreencast` (JPEG, quality 70, `everyNthFrame` tuned to about 25–30 fps). Each frame is acknowledged.
- The engine forwards frames as binary WS messages on channel `live.frame`. The UI draws them to a `<canvas>`.
- Overlay events (`live.action`: the current helper call and bbox) let the Live window draw the orange "what Playwright is doing" box.

**Files:** `packages/recorder/src/screencast.ts`, `apps/engine/src/live.ts`
**Done when:** during a sample run the Live window shows smooth frames with under 200 ms delay, and the action box follows each click or type.

### 1.4 Take post-processing
**Goal:** recordings that the editor can seek exactly.
- After the run, re-encode Playwright's `video.webm` to `video.mp4` with ffmpeg: H.264, `-g 15` (short GOP), `yuv420p`, constant frame rate 30.
- Detect the start marker frame, so video t=0 equals events t=0.
- Generate `poster.jpg` and a keyframe index.

**Files:** `packages/recorder/src/post.ts`
**Done when:**
- Seeking `<video>` to any timestamp shows the right frame, within 1 frame of the matching event.
- `ffprobe` reports CFR 30 at 1920×1080.

### 1.5 Hand-written reference tutorial
**Goal:** prove the recorder end to end before the agent exists.
- Write `workspace/projects/demo-http/script.spec.ts` by hand, covering six steps of "Create an HTTP service" in WSO2 Integrator.
- Write the first page objects by hand in `workspace/.claude/skills/wso2-integrator/pages/http-service.ts`. These become the seed skill in 3.4.

**Done when:** `pnpm rec demo-http` produces `video.mp4` and `events.jsonl` for all six steps, and the Live window shows the run.

### 1.6 Live window UI (static wiring)
**Goal:** the Live screen from the mockup, wired to real recorder events.
- **Layout:**
  - Header: REC pill, context pill, Pause agent, Stop take.
  - Left: pipeline stepper.
  - Centre: live view and step progress.
  - Right: agent console (Readable/Raw), with the steer input disabled until Phase 3.
- The step progress and the action box come from real events. The pipeline and console use placeholder data until 3.5.

**Files:** `apps/desktop/src/routes/live/**`
**Done when:** running the reference tutorial fills the step progress live, and Stop take ends the run cleanly.

---

## Phase 2: Stage, overlay SDK, Studio preview

### 2.1 Stage runtime and virtual clock
**Goal:** a React tree that is a pure function of time `t`.
- `<Stage timeline t={number} mode="preview"|"export">` provides `TimeContext`. A fixed 1920×1080 surface is scaled to fit in preview.
- **Clock shim** (export mode, and an opt-in in preview tests): overrides `Date.now`, `performance.now`, `requestAnimationFrame` and `setTimeout`/`setInterval` to virtual time.
- **Player controller:** play, pause, seek, rate. Real-time playback drives `t` from `requestAnimationFrame`. Scrubbing sets `t` directly.

**Files:** `packages/stage/src/{Stage,clock,player}.tsx`
**Done when:** a test component that shows `t` renders identical output for the same `t` across runs and stays correct when scrubbed backwards.

### 2.2 Video plane and camera
**Goal:** the recording rendered on the GPU inside the shared R3F scene.
- **Canvas:** an R3F `<Canvas frameloop="never">` with an orthographic camera, `toneMapping: NoToneMapping`, and sRGB output.
- **`<VideoPlane take>`:** in preview, a `<video>` element as a `VideoTexture`, synced to the stage time via `timeMap` and `requestVideoFrameCallback`. In export it uses a frame provider; see 7.2.
- **Camera:** driven by `core:Zoom` instances (pan and scale with easing). `useCamera()` exposes the current transform. A `project(rect)` helper maps source rects to stage pixels.
- **`<DomLayer>`:** an absolutely positioned layer over the canvas, clipped to the stage, and transformed with the same camera when asked.

**Files:** `packages/stage/src/{VideoPlane,camera,layers}.tsx`
**Done when:**
- The reference take plays in the stage at 60 fps.
- A hard-coded zoom keyframe pans and zooms smoothly.
- A DOM box anchored to a bbox stays on its element throughout the zoom.

### 2.3 Overlay SDK hooks
**Goal:** the stable API that overlay authors (the agent) code against.
- **`@studio/overlay-sdk` exports:**
  - Time and layout: `useOverlayTime()`, `useAnchor()`, `useCamera()`, `useStageSize()`
  - Animation: `useGsap(build, deps)` returns a paused GSAP timeline; the stage seeks it to local `t` every frame. GSAP's ticker is disabled.
  - Content: `useNarration()` for current words, filled in Phase 4. `useRecordingFrame()` arrives in 6.2.
  - Layers and theme: `ThreeLayer` (portal into the shared scene), `DomLayer`, `theme` (WSO2 tokens and easings)
- **Types:** `OverlayMeta` (name, description, zod `props`) and `OverlayProps`.
- **ErrorBoundary per overlay:** reports `{overlayId, error}` to the engine.

**Files:** `packages/overlay-sdk/src/**`
**Done when:** a sample overlay using GSAP plus a `ThreeLayer` mesh plus a `DomLayer` box animates correctly when played and when scrubbed, and looks the same at the same `t` either way.

### 2.4 Core overlays
**Goal:** the built-ins that auto-overlays (4.4) will use.
- `Cursor`: a path from events with smoothing and a configurable style.
- `ClickRipple`, `Zoom` (camera keys), `Highlight`/`Spotlight`, `Box`, `Arrow`, `Callout`, `TextLabel`, `TitleCard`, `Keystroke`, `Blur` (two-pass shader on a mask rect), `Captions` (screen space).
- Each has a zod `props` schema and default motion from `theme`.

**Files:** `packages/overlays-core/src/*.tsx`
**Done when:** a gallery route renders each core overlay on the reference take with sensible defaults. Blur hides text, and the cursor follows the recorded path.

### 2.5 Overlay hot-loading (Vite middleware)
**Goal:** components written to disk appear in the preview straight away.
- The engine runs Vite in middleware mode over `workspace/overlays`, `workspace/scenes`, `projects/<slug>/overlays` and `projects/<slug>/scenes`.
- React, three.js, GSAP and the SDK are **shared singletons**: an import map or dedupe pointing at the host's copies.
- **Component ids** are `core:Name`, `workspace:Name` and `project:Name`. The preview loads them with dynamic `import()` from the engine origin. HMR swaps changed modules.
- **Sandbox:** the stage runs in an iframe with no Tauri IPC and a CSP that allows only the engine origin. Errors are forwarded to the engine.

**Files:** `apps/engine/src/overlayServer.ts`, `packages/stage/src/loader.ts`, `apps/desktop/src/stage-frame/*`
**Done when:**
- Editing `project/overlays/Test.tsx` on disk updates the preview within about 1 s without losing the playhead.
- A thrown error shows a red badge on that overlay only.

### 2.6 Timeline store, patches, undo
**Goal:** one state model shared by both windows and the agent.
- **Owner:** the engine owns `tutorial.json`.
- **Changes:**
  - `timeline.patch(patch, {author: 'user'|'agent'|'auto', runId?})` validates, applies, saves, and broadcasts a `timeline.changed` event with the patch.
  - `timeline.undo` / `timeline.redo` use inverted patches, grouped per user gesture or per agent run.
- **UI copy:** a zustand store mirrors the timeline and applies broadcast patches, so the UI updates optimistically and reconciles.

**Files:** `apps/engine/src/timeline.ts`, `apps/desktop/src/state/timeline.ts`
**Done when:**
- Two windows stay in sync.
- Undo after a five-patch drag restores the original state in one step.
- An invalid patch is rejected and no window changes.

### 2.7 Studio window: preview and timeline
**Goal:** the centre and bottom of the Studio mockup, working.
- **Viewer:**
  - Stage preview inside a panel, with a progress bar showing step ticks and transport controls (previous/next step, play, timecode).
  - View segmented control: Final / With annotations / Raw take.
- **Timeline:**
  - Lanes: Scenes, Steps, Overlays, Camera, Voice-over, Captions, Annotations.
  - Interactions: zoom; drag to move or trim overlays (sends patches); split; white playhead with tab; keyboard shortcuts (Space, J/K/L, S, A, X).

**Files:** `apps/desktop/src/routes/studio/{Viewer,Transport,Timeline/*}.tsx`
**Done when:** you can scrub the reference take, see core overlays laid out by hand, drag an overlay's start on the timeline and watch the preview update, and undo it.

### 2.8 Studio window: inspector and library
**Goal:** the right column of the mockup.
- **Inspector:**
  - The form is generated from the selected component's zod `props` (string, number, enum, colour, boolean), plus start/end and an anchor picker that lists recorded targets.
  - Actions: "Open source" (in VS Code) and "Promote" (stub until 5.5).
- **Library:** Overlays/Explainers toggle with thumbnails taken from `index.json`. Dragging onto the timeline creates an instance.
- **Direct manipulation:** drag and resize on the preview with snapping to recorded element bboxes.

**Files:** `apps/desktop/src/routes/studio/{Inspector,Library,Manipulator}.tsx`
**Done when:** editing a callout's text in the inspector updates the preview, dragging it on the canvas re-anchors it, and both actions undo.

---

## Phase 3: Agent loop and self-learning skills

### 3.1 Agent session manager
**Goal:** one long-lived headless Claude Code session per project.
- `AgentSession` wraps `query()` with:
  - `prompt` as an async iterable fed by a queue (chat, annotations, pipeline instructions)
  - `cwd = workspace/projects/<slug>` and `settingSources: ['project']`, so both CLAUDE.md files and the skills load
  - `options.resume` from the stored `sessionId`
  - `mcpServers: { studio: <in-process server> }`
  - `allowedTools` and `permissionMode` from settings, with the `canUseTool` hook surfacing anything unexpected to the UI
- **Message handling:** messages are normalised into `agent.event` events (text, tool_use, tool_result, result, cost) for the Live console and the Studio agent panel. `interrupt()` is wired to Pause.
- **Robustness:** the generator is guarded so a thrown error never aborts the session silently. It logs and recovers.

**Files:** `apps/engine/src/agent/{session,queue,events}.ts`
**Done when:**
- Sending "Which skills and CLAUDE.md files can you see?" from the Studio agent box streams a reply that names the workspace CLAUDE.md.
- After restarting the app, the session resumes.

### 3.2 MCP tools: timeline and project
**Goal:** the agent changes the tutorial only through validated tools.
- **Tools** built with `createSdkMcpServer` and `tool()`:
  - `get_timeline` (whole timeline, or a summary plus a range)
  - `apply_timeline_patch` (zod-validated; the error text helps the agent fix its patch)
  - `list_steps`, `get_events(stepId)`, `capture_frame(t, region?)` (returns an image)
  - `list_overlays` and `list_scenes` (catalogue with prop schemas as JSON Schema)
- **Attribution:** every patch is tagged with the current `runId`.

**Files:** `apps/engine/src/agent/tools/{timeline,project,frames}.ts`
**Done when:** asking the agent to "add a TitleCard at 0–3 s saying 'HTTP services'" creates a valid instance that appears in the preview, and undo removes it.

### 3.3 MCP tools: `run_script` and `inspect_ui`
**Goal:** the agent can run and debug Playwright scripts.
- **`run_script({mode: 'dry'|'record', fromStep?})`** runs `script.spec.ts` through the recorder.
  - On failure it returns `{passed:false, stepId, error, screenshot(image), a11ySnapshot, domExcerpt}`.
  - On success it returns the step timings.
  - In record mode it creates a new take and streams to Live.
- **`inspect_ui({product, fixture, actions?})`** launches VS Code, optionally replays steps up to a point, and returns the accessibility snapshot, a screenshot and the results of locator probes (`probe: ["getByRole('button',{name:'Create'})", ...]`).

**Files:** `apps/engine/src/agent/tools/{runScript,inspectUi}.ts`
**Done when:** the agent can run the reference script in dry mode and report "6/6 passed". With a broken locator, it uses `inspect_ui` to find the right one.

### 3.4 Seed skills and CLAUDE.md
**Goal:** the knowledge base the agent starts from.
- **Skills:**
  - `tutorial-authoring/SKILL.md`: the `tut` API, pacing rules, narration style (sentence case, ~150 wpm, "you"), the script template.
  - `skill-maintenance/SKILL.md`: when to research (only after a dry-run failure), and how to update `components/*.md` and `pages/*.ts` with `last_verified` and `product_version`, deduplicate, and commit.
  - `vscode-platform/SKILL.md`: command palette, quick picks, explorer, webviews via `frameLocator`, avoiding native dialogs.
  - `overlay-authoring/SKILL.md`: SDK contract, determinism rules, WSO2 motion and theme usage, reuse-first.
  - `explainer-authoring/SKILL.md`: a placeholder until Phase 6.
  - `wso2-integrator/SKILL.md` plus `components/http-service.md` plus `pages/http-service.ts`, taken from step 1.5.
- **CLAUDE.md:** the workspace file gets sections for Conventions, Learned lessons and Gotchas. The project template sets out the brief.

**Files:** `workspace/.claude/skills/**`, `workspace/CLAUDE.md` (generated by `workspace.init` from `apps/engine/templates`)
**Done when:** in a fresh session, "write the script for 'Create an HTTP service'" produces a script that imports the page objects and passes the dry run **without** calling `inspect_ui`.

### 3.5 Pipeline orchestration and gates
**Goal:** run plan → script → dry run → (repair) → record → … as visible stages.
- **Stage machine** in the engine, saved in `project.json`: `plan`, `storyboard_gate`, `script`, `dry_run`, `repair`, `record`, `post`, `retro`. Each stage sends a structured instruction into the agent queue and waits for a completion signal (a `stage_done({stage, summary})` tool).
- **Plan stage output:** steps and proposed explainers, written to `tutorial.json` as a draft.
- **Gates** (from the Brief): pause the machine, emit `gate.waiting`, and resume on Approve or "Revise with agent".
- **Live window wiring:** the pipeline stepper, agent console, elapsed/cost/session counters, and the steer input (goes into the queue).

**Files:** `apps/engine/src/pipeline/*.ts`, `apps/desktop/src/routes/live/*`
**Done when:** starting from the Brief runs the plan, stops at the storyboard gate, and after approval continues through script, dry run and record, producing a take. Live shows every stage change.

### 3.6 Repair and research loop
**Goal:** self-healing when the product UI changes.
- On a dry-run failure the machine enters `repair`. The agent follows `skill-maintenance`:
  1. `inspect_ui`
  2. fix `pages/*.ts`
  3. update `components/*.md`
  4. dry run again
- The loop is capped at N attempts (default 3), then escalates with a gate banner: "Agent needs help at step 5".
- Every skill change is committed to the workspace repo with a structured message (`skills(wso2-integrator): http-service add-resource moved to + menu [v1.4.2]`).

**Files:** `apps/engine/src/pipeline/repair.ts`, `apps/engine/src/workspaceGit.ts`
**Done when:** a selector broken on purpose in `pages/http-service.ts` gets repaired automatically and shows up as a commit, and the next run needs no research.

### 3.7 Retrospective and knowledge commits
**Goal:** the tool gets better after every tutorial.
- In the `retro` stage the agent reviews the run log and:
  - updates product skills with new facts
  - adds general lessons to `workspace/CLAUDE.md`, deduplicated and kept under a size budget
  - suggests overlays and scenes to promote
- The diff is shown for user approval, then committed.

**Files:** `apps/engine/src/pipeline/retro.ts`
**Done when:** after a run with one repair, the retrospective adds a concise lesson and the commit is visible in a Knowledge panel. Running a second, related tutorial shows no research calls.

### 3.8 Projects, Brief and Storyboard screens
**Goal:** the first row of the mockups, working.
- **Projects:**
  - Hero prompt with product picker and suggestions.
  - Recent-tutorial cards from `project.list`: poster thumbnail, duration, and a status chip (In edit / Storyboard review / Exported / Draft).
- **Brief:**
  - Form: goal, product, workspace, audience/length/style segmented controls, voice, the "propose explainers" switch, review gates, notes.
  - Side panel: references dropzone, skill coverage (from `skills.coverage(product, goal)`), what happens next.
  - "Plan and record" starts the pipeline.
- **Storyboard gate:**
  - Gate banner, then step cards and explainer cards with narration editable in place (sends patches).
  - Timing bar, "Ask for changes" → agent, "Approve and record".

**Files:** `apps/desktop/src/routes/{projects,brief,storyboard}/**`
**Done when:** the full flow Projects → Brief → Live → Storyboard (approve) → Live (record) works in the app for the HTTP-service tutorial.

---

## Phase 4: Voice-over and post-production

### 4.1 ElevenLabs client
**Goal:** reliable text-to-speech with timing data.
- `packages/tts`: `synthesize({text, voiceId, modelId, settings})` calls the `with-timestamps` endpoint and returns `{audio: mp3, alignment: {chars, starts, ends}}`.
- Cache by hash of (text, voice, settings) in `audio/`, with retry and backoff and a rate limit.
- `voices.list()` feeds the voice picker in the Brief.

**Files:** `packages/tts/src/**`
**Done when:** synthesising a line returns audio and per-character timings, and calling it again with the same input hits the cache.

### 4.2 Narration and voice-over generation
**Goal:** final narration per step, and voice-over lines on the timeline.
- `generate_voiceover({stepIds?})` tool and a "Regenerate VO" UI action.
- Character alignment is converted to word timings (`VoiceLine.words[]`).
- **Voice-over lane:** waveform peaks are computed with ffmpeg and cached.

**Files:** `apps/engine/src/vo.ts`, `apps/engine/src/agent/tools/vo.ts`
**Done when:** each step has a voice line, and the Voice-over lane shows waveforms placed at the step starts.

### 4.3 Timing fit
**Goal:** narration and on-screen action line up.
- **Per step:** if the voice-over is longer than the action, insert a `hold` (freeze) segment at the step's end or at a chosen point. If the action is longer, pad with silence or speed up idle stretches (`speed` segments, capped at 1.5×).
- Keep a gap of at least 0.6 s after each click before the next line (a rule from CLAUDE.md).
- "Fit timing" button plus automatic run after voice-over generation. The result is patches, so it can be undone.

**Files:** `apps/engine/src/timing.ts`
**Done when:** after fitting, no voice line overlaps the next step's action, and the total length matches the Storyboard timing estimate within ±10%.

### 4.4 Auto-overlays from events
**Goal:** a good default edit without any agent work.
- **Rules over `events.jsonl`:**
  - click → Cursor path + ClickRipple + short Zoom
  - type → Zoom on the field
  - step start → optional TitleCard on the first step
  - mask → Blur
- Created with `author: 'auto'`. Re-running replaces only `auto` instances.

**Files:** `apps/engine/src/autoOverlays.ts`
**Done when:** the reference tutorial gets cursor, ripples, zooms and blur automatically, and they look right in the preview.

### 4.5 Captions model
**Goal:** caption cues from the voice-over alignment.
- Split lines into cues (≤42 characters per line, ≤2 lines, 1–6 s), mapped onto output time.
- Captions lane plus the `core:Captions` overlay. Cues can be edited inline on the lane.

**Files:** `packages/core/src/captions.ts`, `apps/engine/src/captions.ts`
**Done when:** captions show up synced to the voice-over in the preview, and editing one updates both the overlay and the export data.

---

## Phase 5: Interaction: annotations, chat, agent-written overlays

### 5.1 Annotation tools on the preview
**Goal:** point at something and say what you want.
- **Tool rail** (floating circles with keys V/P/R/T/Z/B): pin (point) and region (drag a box). An annotation is created at the current `t`.
- **Popover:** pin number, timecode, textarea, "Frame, region and step context attached", Save, and Send to agent.
- **Display:** the Annotations list in the left column (open/resolved), the Annotations lane with pins, and annotations drawn only in "With annotations" view, never exported.

**Files:** `apps/desktop/src/routes/studio/{ToolRail,AnnotationPopover,Annotations}.tsx`
**Done when:** you can create, edit, resolve and delete pin and region annotations. They persist and show up in all three places.

### 5.2 Annotation → agent context
**Goal:** the agent gets everything it needs from one annotation.
- "Send to agent" (single) or "Send open annotations (N)" (batch) builds a message containing:
  - the cropped frame plus the full frame as images, and the rect in stage pixels
  - `t`, the step, nearby overlays and scenes, the narration around `t`, and the instruction
- The message is queued into the session as one turn per batch.

**Files:** `apps/engine/src/agent/annotationContext.ts`
**Done when:** the request "add a callout here explaining the base path" creates a callout anchored to the right element at the right time.

### 5.3 `check_overlay` with rendered frames
**Goal:** the agent can see and verify its own components.
- **`check_overlay(file, {times?})`:**
  1. type-check with `tsc --noEmit` on that file
  2. ESLint with the determinism rule pack (no `Date`/`Math.random`/timers/fetch, no CSS animation or transition)
  3. bundle
  4. render with the headless stage at sample times (default: start, 25%, 50%, 75%, end, plus exit)
  5. determinism check: render the same `t` twice and compare
- It returns errors and a contact sheet image.
- `overlay-authoring` skill tells the agent to always run it after writing an overlay.

**Files:** `apps/engine/src/agent/tools/checkOverlay.ts`, `packages/overlay-sdk/eslint-plugin/**`
**Done when:** given a seeded mistake (a misplaced arrow and a `Date.now()` call), the agent sees the frame and the lint error, fixes both, and the check passes.

### 5.4 Agent runs, snapshots and Agent fix review
**Goal:** every agent change can be reviewed and undone.
- Each agent turn that changes something is a **run**:
  - A git snapshot of the project folder and touched overlays: a commit on a project-local branch in the workspace repo.
  - The timeline patch group.
- **Agent fix screen:**
  - Annotations with statuses.
  - Before/after frames at the annotation time, rendered by the headless stage for run N-1 and run N.
  - A unified diff of the changed files and the timeline.
  - The agent summary and checks, a follow-up box, and Accept / Reopen / Revert run.

**Files:** `apps/engine/src/runs.ts`, `apps/desktop/src/routes/agentfix/**`
**Done when:** after the "arrow at Create" annotation, the review shows the correct before/after and diff. Revert restores the exact previous state; Accept resolves the annotation.

### 5.5 Overlay library promotion
**Goal:** good components get reused.
- "Promote" moves `project:Name` to `workspace:Name`, rewrites references, and generates an `index.json` entry (description, props summary, thumbnail from `check_overlay`).
- The retrospective (3.7) can suggest promotions.

**Files:** `apps/engine/src/library.ts`
**Done when:** a promoted overlay appears in the library for a new project and works there with different props.

---

## Phase 6: Explainer scenes

### 6.1 Scene model and scene track
**Goal:** a tutorial becomes recording and explainer scenes in sequence.
- Turn on `Scene` and `Transition` in `timeMap`, the stage and the timeline UI. In the Scenes lane:
  - recording blocks
  - explainer blocks (orange)
  - transition handles
- The stage renders an explainer scene full-frame, with no `VideoPlane` underneath.

**Files:** `packages/core/src/timemap.ts`, `packages/stage/src/Scenes.tsx`, `apps/desktop/src/routes/studio/Timeline/ScenesLane.tsx`
**Done when:** a hand-made explainer scene placed between steps 2 and 3 plays in the preview, overlays and captions keep their output times, and `timeMap` tests still pass.

### 6.2 `SceneFrame`, `useBeat`, `useRecordingFrame`
**Goal:** the authoring kit for explainers.
- **`<SceneFrame theme="wso2-dark"|"wso2-light">`:** brand backdrop gradients, 84px safe margin, left-edge accent, footer mark, Inter type scale.
- **`useBeat()` / `beatAt(id)` / `wordAt(word)`:** beat times come from voice-over words (4.2). They re-time automatically when the narration changes.
- **`useRecordingFrame(take, t)`:** a recorded frame as a texture.
- Built-ins in `packages/scenes-core`: `DiagramFlow`, `CodeWalkthrough`, `ConceptCards`, `ArchitectureZoom`.

**Files:** `packages/overlay-sdk/src/scene/*.tsx`, `packages/scenes-core/src/*.tsx`
**Done when:** a `RequestFlow` scene built from `DiagramFlow` animates on its beats. Editing one narration line moves the beats without code changes.

### 6.3 Transitions
**Goal:** cuts to explainers feel continuous.
- `core:Crossfade`, `core:Push`, `core:ZoomThrough`, and **`core:FreezeMorph`**: the last recorded frame animates into the scene's first layout, and the reverse on the way out.
- Cursor and camera state carry across scene boundaries.

**Files:** `packages/scenes-core/src/transitions/*.tsx`
**Done when:** FreezeMorph in and out of `RequestFlow` looks seamless at 60 fps in the preview.

### 6.4 `insert_explainer` and the storyboard flow
**Goal:** add an explainer from anywhere.
- **Triggers:** the plan stage proposal, the timeline "+ Insert explainer here" (X), or an annotation such as "explain this".
- **`insert_explainer({at, brief})` tool:**
  1. Splits the recording scene at `at`.
  2. The agent writes a storyboard (beats, narration and one rough frame per beat via `check_scene`).
  3. The Storyboard panel shows the cards for approval.
  4. The agent builds the scene, generates the voice-over, and adds transitions.

**Files:** `apps/engine/src/agent/tools/insertExplainer.ts`, `apps/desktop/src/routes/storyboard/*`
**Done when:** "explain how a request reaches /greeting" between steps 2 and 3 goes through storyboard approval to a finished scene with transitions, with no manual coding.

### 6.5 `check_scene` and the scene library
**Goal:** verifying and reusing scenes.
- `check_scene(file)`: the same pipeline as `check_overlay`, plus a contact sheet with one frame per beat and a report of beat-to-voice-over alignment.
- Scene promotion to `workspace/scenes/` and the "Explainers" tab in the library.

**Done when:** the promoted `RequestFlow` is reused in a second tutorial with different props.

---

## Phase 7: Export

### 7.1 Headless GPU render host
**Goal:** the same stage, rendered offscreen on the GPU.
- The engine launches Playwright Chromium (headless with GPU: `--use-angle=metal --enable-gpu-rasterization --ignore-gpu-blocklist`) on `/export.html?project=…&chunk=…`, which mounts `<Stage mode="export">`.
- Confirm the GPU is in use (`chrome://gpu` style check via `WEBGL_debug_renderer_info`). Fail loudly if it falls back to software rendering.

**Files:** `packages/exporters/src/host.ts`, `apps/desktop/src/export-page/*` (or served by the engine)
**Done when:** the export page reports a Metal-backed renderer and renders a single frame identical to the preview still, within tolerance.

### 7.2 Frame stepping and capture
**Goal:** frame-exact rendering.
- **Recorded frames:** a WebCodecs `VideoDecoder` decodes from the short-GOP MP4 (demuxed with `mp4box.js`), and a frame provider serves exact frames by timestamp.
- **Per output frame:**
  1. set the virtual clock
  2. seek the video
  3. `await` the decoded frame
  4. seek the GSAP timelines
  5. `advance()` R3F
  6. wait for fonts and images
  7. capture
- **Capture:** CDP `Page.captureScreenshot` (`optimizeForSpeed`, clip to the stage), or `HeadlessExperimental.beginFrame` where supported.

**Files:** `packages/exporters/src/{frames,capture}.ts`, `packages/stage/src/exportDriver.ts`
**Done when:** rendering frames 0–300 twice gives byte-identical PNGs (determinism), and they match the preview at the same timestamps.

### 7.3 Hardware encode, audio mux, chunking
**Goal:** a fast, valid MP4.
- Frames are piped to ffmpeg `-c:v h264_videotoolbox -b:v 12M`. The voice-over and music mix is built with ffmpeg filters, loudness-normalised to −16 LUFS.
- Split into N chunks across parallel Chromium workers (default: CPU cores / 2), then `concat` and mux.
- Progress events (overall %, sub-steps) and cancel.

**Files:** `packages/exporters/src/{encode,audio,chunks}.ts`
**Done when:** the 2:41 reference exports at 1080p30 faster than real time, `ffprobe` validates it, and the audio is in sync (checked against clap markers within ±1 frame).

### 7.4 Fast path (canvas → VideoEncoder)
**Goal:** speed for GPU-only ranges.
- For ranges with no active `DomLayer`, use `new VideoFrame(canvas)` → in-page `VideoEncoder` (H.264, hardware) → `mp4-muxer` chunks. These are spliced with the screenshot-path chunks at keyframes.

**Done when:** an explainer-heavy tutorial exports at least 2× faster than the screenshot path, with no visible seams.

### 7.5 SRT/VTT and the Markdown doc
**Goal:** the other three outputs.
- `captions.srt` and `captions.vtt` from the caption cues.
- `tutorial.md`: step titles, instructions rewritten by the agent from the narration (one tool call), and stills per step from the export host with a highlight box on the target.
- `script.spec.ts` copied alongside, with a README on how to re-record.

**Files:** `packages/exporters/src/{captions,markdown}.ts`
**Done when:** all four outputs are in `output/`, VTT validates, and the Markdown renders with images.

### 7.6 Export screen
**Goal:** the Export mockup, working.
- Big preview of the frame being rendered with a frame counter, percentage and progress bar, sub-step chips, and settings (resolution and fps segmented controls, outputs list, specs box). Cancel and Reveal in Finder.

**Files:** `apps/desktop/src/routes/export/**`
**Done when:** you can export from Studio, watch the progress, cancel and resume, and reveal the files.

### 7.7 Voice-first recording
**Goal:** clicks land on the words that describe them. The timing fit (4.3) only lines up whole steps; within a step, nothing tied an action to its words.
- **Pipeline:** script → dry run → **narrate** (agent) → **voice** (engine) → dry run (checks the cues) → record → post → retro. Without a voice or an ElevenLabs key, narrate and voice are skipped and the take is recorded as before.
- **Narrate:** the agent now knows what the script does on screen, so it writes the final narration (`save_plan`), in the order the script acts, and cues the actions: `tut.cue('Create')` before a call (also before page objects) or the `cue` option of `tut.click`/`type`/`press`.
- **Voice:** each step's narration is voiced into `pace.json` (word timings). The requests are the ones post-production makes, so the timeline's voice-over comes from the cache and matches the pace.
- **Paced take:** each step lasts at least lead-in + line + tail; a cued action waits (and hurries its pointer move when the word is close) so it lands as the word starts. Click/key events record `cue: {word, at}`. A cue missing from the narration fails the step, in dry runs too.
- **Post:** the plan's narration goes on the steps and is voiced right away (from the cache); the agent's post stage then runs only for explainers, which are voiced after it. The timing fit never speeds up a paced take.

**Files:** `packages/core/src/pace.ts`, `packages/recorder/src/tut.ts`, `apps/engine/src/pace.ts`, `apps/engine/src/pipeline/**`, the `tutorial-authoring` skill seed
**Done when:** a project with a voice runs narrate → voice → dry run → record, the record stage says each cue landed on time (within 150 ms), and in the Studio the clicks happen as their words are spoken.

---

## Phase 8: Hardening and packaging

### 8.1 Parity and determinism test suite
**Goal:** checks against preview/export drift and flaky renders.
- **CI-style test:** pixel-diff the preview stills (Tauri WebKit) against export frames (Chromium) at fixed timestamps for core overlays, a sample agent overlay and a scene. The tolerance threshold is documented.
- **Recorder regression:** run the reference tutorial in dry mode against the pinned VS Code and extension.

**Done when:** `pnpm test:parity` and `pnpm test:recorder` pass and are documented.

### 8.2 Sidecar packaging and app bundle
**Goal:** a `.app` that a teammate can install.
- Bundle the engine as a single executable (Node SEA or `bun build --compile`), registered as a Tauri sidecar (`externalBin`).
- First-run downloads of Playwright Chromium and the VS Code build go into `~/.tutorial-studio/`.
- Code signing and notarization notes.

**Done when:** a built `.app` runs on a clean macOS user account and records the reference tutorial.

### 8.3 Settings, secrets and onboarding
**Goal:** usable by teammates.
- **Settings screen:**
  - API keys (Keychain), default voice, workspace path, permission mode, cost limits per run.
  - Product registry (`products.json`) editor.
- **First-run checklist:** keys, workspace init, VS Code download, a test recording.

**Done when:** a new user goes from install to first recorded tutorial using only the UI.

---

## Phase 9 (later): Web console target
- Chromium launcher with a one-time manual login and saved `storageState`.
- `wso2-choreo` and `wso2-asgardeo` skills.
- `@playwright/mcp` for research on web targets.
- The same pipeline and editor, unchanged.

---

## Phase 10: Production quality

The goal is a video a viewer can't tell from a hand-made one. Every step is grounded in what the product really shows, the voice is right, the picture is sharp, and nothing distracting is on screen.

### 10.1 Research-first flow
**Goal:** nothing is written or reviewed before it's known. The order is research → script → dry runs → narration and the storyboard review → voice-over → aligning to the voice → record → post → retro.
- **Plan:** the agent researches what the skill doesn't cover (`inspect_ui`), then plans steps without narration. The old storyboard gate before scripting becomes the optional "plan review", off by default.
- **Dry runs:** they keep a screenshot of every step (`.studio/shots/<step>.jpg`).
- **Storyboard review (the narration gate):** each step shows its screenshot, what it does on screen and its narration. You edit, or tune with the agent.
- **Align:** after the voice-over, the agent gets each line's ElevenLabs word timings and length next to its step. It adjusts the script (cue words, holds, waits) so actions fit their words. A dry run then checks the cues.
- **Record:** if any cue is more than 150 ms off its word, the take is recorded again, once.

**Done when:** a new project runs research → … → retro with one review gate, the review shows dry-run screens, and the record stage reports every cue on time.

### 10.2 Pronunciation dictionary
**Goal:** product words are spoken right. `pronunciations.json` in the workspace maps written terms to spoken forms (`WSO2` → `W S O two`), edited in Settings. Only the voice-over requests use the spoken text; ElevenLabs' word timings are mapped back onto the written words, so cues, captions and docs keep the written form.

**Done when:** "WSO2" is voiced as set, and captions and cues still read "WSO2".

### 10.3 16:9 recording at 2×
**Goal:** the take fills the 16:9 frame and stays sharp under zooms. Record a fixed 1440×810 window at device scale 2 (2880×1620 frames) instead of the screen's own shape.

**Done when:** a new take is 2880×1620, and the Studio shows it without letterboxing.

### 10.4 Clean product window
**Goal:** nothing on camera varies between takes or distracts. Notification toasts are hidden while recording (`tut.showToasts()` brings them back for a step that's about them), the profile settings are checked, and the take is checked at the end for dialogs or toasts left on screen.

**Done when:** a take with a product notification shows no toast, and the run summary lists anything left on screen.

### 10.5 Final QA of the rendered video
**Goal:** problems are found before you watch. A `qa` stage after post-production renders frames at each step and cue, and the agent checks them:
- overlays covering the target
- captions over UI
- dialogs or errors in frame
- unmasked paths
- voice running into the next step
- cue drift

It fixes what it can with timeline patches and reports the rest.

**Done when:** the QA report lists each check per step, and a planted problem (an overlay over the click target) is found and fixed.

## Phase 11: Tutorial series

The user describes what a series is about. The agent proposes an outline of parts, the user edits it, and then the parts are made one at a time with the usual pipeline. Each part knows its place in the series: what came before, what comes next, and where its project starts.

### 11.1 Series model and screens
**Goal:** a series can be created, listed and edited by hand.
- `Series` in `packages/core/src/series.ts`: `{slug, title, topic, product, brief (shared brief fields), parts: [{id, title, goal, objectives, project: slug | null}], createdAt, updatedAt}`, stored at `workspace/series/<slug>/series.json`. `Project` gains an optional `series: {slug, part}`.
- `SeriesStore` (`apps/engine/src/series.ts`) and `series.list | create | get | edit | delete` RPCs. Deleting a series leaves its parts' projects as single tutorials; deleting a part's project turns the part back into an outline entry.
- The Projects screen has "Tutorial · Series" on the prompt. A series opens `#/series/<slug>`, and series cards are listed above the recent tutorials.
- The Series screen shows the title and topic, and the parts in order. Parts can be added, renamed, reordered and removed.

**Done when:** a series created on the Projects screen shows as a card, opens on its screen, and part edits are kept after a reload.

### 11.2 The agent writes the series outline
**Goal:** the outline comes from the agent, and the user reviews it.
- "Plan series" on the Projects screen creates the series and starts the agent at once (`SeriesPlanner`, `apps/engine/src/seriesPlanner.ts`). This is a one-off agent run in the workspace, with the planning model from Settings. It can only read (Read, Glob, Grep: the product skill and the tutorial-authoring skill) and save the outline with `save_series_plan`: 3–8 parts with a title, goal and 2–4 learning objectives each, a better title, and notes for the whole series. Anything else is denied without asking. The Series screen shows what the agent is reading and has a Stop button. The series keeps where its outline is (`outline`: draft, planning, review or approved) and why the last run saved nothing (`planError`). A run cut off by an engine restart goes back to review, with a note.
- "Revise" sends the user's feedback along with the current outline.
- "Approve outline" creates a project for each part. Each project gets the shared brief, and the part's goal and objectives become its goal.

**Done when:** a topic gives an outline of 3 to 8 parts, feedback changes it, and approving it creates the parts as draft projects linked from the Series screen.

### 11.3 Series context for each part
**Goal:** each part's agent knows the series.
- The part's `CLAUDE.md` gets a "Series" section (`apps/engine/src/seriesContext.ts`): "Part N of M", what earlier parts covered (their plan summaries once planned, else their objectives), the next part, and the series notes. It is rebuilt for every part when the series is edited or approved, and for the part itself right before its agent plans. It is removed when the series is deleted. A part keeps its part title: saving its brief doesn't retitle it from the goal.
- The plan and narrate instructions ask for a one-line recap of earlier parts where it helps, and a closing line that leads into the next part.
- The Series screen shows each part's status and has "Make next part", which opens the first part that isn't made yet. A part's project bar shows "Part N of M" with links to the previous and next parts.

**Done when:** part 2's `CLAUDE.md` names part 1's objectives and part 3, and "Make next part" opens part 2's brief.

### 11.4 Where each part starts
**Goal:** a part can continue from an earlier part's project, or start clean.
- Each part has `startFrom: {kind: 'part', part} | {kind: 'clean'}`. It defaults to the previous part, and the first part is clean. It is picked on the Series screen.
- After a successful recording, the fixture folder as it ended is saved to `series/<slug>/states/<part>/`.
- The script keeps the fixture the earlier part used. The engine (`SeriesStarts`, `apps/engine/src/seriesStarts.ts`) passes the recorder `startFrom`, and `launchFixture` copies the saved folder in as the fixture's folder instead of building it. This applies to dry runs, recordings and `inspect_ui`. The part's Series section tells the agent to export the same `fixture` as that part's script. Saved states leave out build output (`target`, `node_modules`) and are git-ignored (`series/*/states/`).
- A part whose start isn't recorded yet is blocked. Recording a part again marks the parts that start from it as stale.

**Done when:** part 2's dry run opens on part 1's finished project, a part set to clean opens on an empty one, and re-recording part 1 marks part 2 stale.

### 11.5 Series in the outputs
**Goal:** the exported parts read as a series.
- `tutorial.md` gets a series line at the top ("Part N of M in <series>", linked to the index) and previous and next links at the end, and keeps the part's title. Exporting any part also writes `series/<slug>/README.md`, with the parts in order and links to the docs and videos already exported (`apps/engine/src/seriesOutputs.ts`).
- The opening `core:TitleCard` keeps its look and gains an optional `eyebrow` prop: a small orange line above the title showing "Part N of M". Its unused `subtitle` shows the series name. The end card is the same TitleCard over the last few seconds, with the eyebrow "Up next · Part N+1 of M", the next part's title, and the series name as the subtitle. Both can be switched off, and their text changed (`{n}`, `{total}`, `{series}`, `{next}`), on the Series screen under "In the video and docs", along with the recap narration, the doc links and the index. The end card starts after the last action and after the title card, and is left out if there's no room. When the series changes, recorded parts get their cards rebuilt. In v1 these settings apply to the whole series: a part can't override them.

**Done when:** an exported part 2 has the series card, the end card and links to parts 1 and 3, and switching the card off removes it.

### 11.6 Explainers designed by the agent
**Goal:** explainers are designed for what they explain, not only picked from the seven built-in scenes. This applies to single tutorials and to series.
- **Brief:** the explainers checkbox becomes a choice of None, Built-in looks, or Designed by the agent (the default). It is part of the series' shared brief too.
- **Designed mode:**
  - The storyboard and build instructions (`explainers.ts`) and the explainer-authoring skill ask the agent to design and code a scene for the idea: `scenes/<Name>.tsx`, built on `SceneFrame`, the theme and the type scale, with built-ins used only as parts.
  - Built-in looks mode keeps today's "reuse first" rule.
  - The existing checks still apply: `check_scene` (frames for each beat, determinism) and the overlay lint rules.
- **Explainer review:** a designed scene shows a "Designed for this tutorial" badge with its file, plus "View code", "Save to library" (the 5.5 promotion) and "Use a built-in look instead".
- **Series:**
  - Scenes the agent writes for a series go in `series/<slug>/scenes/`, so later parts can reuse and extend them. The scene catalog lists them for every part.
  - An optional recap explainer at the start of each part (a series setting): one scene, designed once, such as a system diagram that gains a box per part.

**Done when:** in Designed mode a new explainer comes with its own scene file that passes `check_scene`, Built-in looks still picks a built-in, and in a series part 2's recap explainer reuses the scene part 1 wrote.

---

## Phase 12: Feed mode (record from the user's clicks)
Researching the product and writing the script are the slowest stages. In feed mode the user demonstrates the tutorial once in the product, and the script comes from what they did. The brief chooses: **Agent explores** (as now) or **I'll demo it**.

### 12.1 Capture and codegen
- **Brief:** a "How" row with Agent explores / I'll demo it (`brief.mode`, default `agent`). In feed mode the start button is **Demo it**, the "What the agent already knows" panel is hidden and "What happens next" describes the feed flow.
- **Capture** (`packages/recorder/src/capture/`):
  - `openCapture` opens the product on the project's fixture (or a series part's start) through `launchFixture`, without keeping it on top.
  - A listener injected into every frame (`inject.ts`, through `exposeBinding` and `addInitScript`) reports mousedowns, typing and special keys and chords. For each target it gives candidate locators (role and name, label, placeholder, test id, text, CSS) with their match counts, taken in the page while the element is still there.
  - Typing into a field becomes one action when the user moves on. It is marked `clear` when it replaced text and `insert` for Monaco. Password values are never sent.
  - Webview targets are tagged `webview` and their boxes moved into window space. A screenshot is taken after each action.
- **Codegen** (`codegen.ts`): `captureToScript` writes a draft `script.spec.ts`. All the actions go in one step, using the best locator (`.first()` and a comment when it wasn't unique). A click straight before typing into the same field is dropped.
- **Engine:** `Runner.startCapture/removeCaptured/finishCapture/discardCapture` hold the product window like a run does. RPC `capture.start|get|remove|finish|discard`, event `capture.changed`. Finish saves `.studio/capture/{trace.json,draft.spec.ts,shots/}`.
- **Capture screen** (`#/capture/<slug>`): opens the product right away and lists each action live, with its locator, a webview or "N matches" chip and × to remove it. Footer buttons: Cancel, Start over, Finish. After Finish it shows the draft's path and a "Show in Finder" button.

**Done when:** Demo it opens the product, each click and typed value appears in the list as it happens, × removes one, and Finish writes the trace and a draft script that loads.

### 12.2 The `from_capture` stage
- `pipeline.start` takes `entry: 'plan' | 'from_capture'`. The new `from_capture` stage gives the agent the capture (actions, draft and screenshots). The agent splits the actions into titled steps (`save_plan`) and rewrites the draft with the skill's page objects, keeping the step ids, then calls `stage_done`. It researches nothing except a single `inspect_ui` probe for a locator that fails.
- `script` is skipped. Next comes `storyboard_gate` if it is on, otherwise `dry_run`; `repair` handles what fails.
- Finish on the Capture screen starts the pipeline and goes to the storyboard.

**Done when:** Finish leads to a storyboard with steps the agent split, and the dry run passes.

### 12.3 Polish
- A password field's value is never captured. The `from_capture` instruction has the agent use the fixture's or the skill's test credentials, or ask the user (`stage_done` with `ok: false`), instead of leaving a TODO.
- The project card shows "Capturing your demo" and opens the Capture screen while a capture is open (`ProjectSummary.capturing`). Live labels the run stage "Capture your demo".
- (Done in 12.2: the run keeps `entry`, so Resume and storyboard revisions stay in feed mode.)

**Done when:** a feed-mode tutorial goes from Demo it to an exported video with no research turn.

### 12.4 Every interaction, with marked shots
- **More of what you do is captured:** besides clicks, typing and special keys, the capture now records:
  - where each click was pressed;
  - double-clicks and right-clicks;
  - drags (a press with the release 8 px or more away);
  - hovers (the pointer still for 0.7 s on something with a locator; once per element);
  - scrolls (one per gesture over the scrolled container);
  - letters typed outside a text field (`keys`).
- **`tut` replays them:** `tut.hover`, `tut.scroll` and `tut.drag`, and `tut.click` takes `button: 'right'` and `double: true`. They move the pointer along human paths like clicks do.
- **Marked shots:** the newest screencast frame before each action is saved as `shots/<id>-marked.jpg`, with the target boxed in steel blue and the pointer as an orange dot with a dark ring (ffmpeg `drawbox`; without ffmpeg the plain frame is kept). The after shot `<id>.png` is kept for clicks, typing and keys.
- **What the agent sees:** the draft keeps every action except clicks that typing or a click makes redundant. Actions that need judging are flagged `review` (`needsReview`: hovers, scrolls, drags, and targets found only by a CSS path, a position or several matches). The `from_capture` instruction lists each action's marked shot, has the agent open every REVIEW shot and locate what's under the dot when it's outside the box, and says when to keep hovers and scrolls.
- **Capture screen:** a thumbnail of the marked shot per action, which opens full size; hovers and scrolls are shown fainter.

**Done when:** a demo with a hover-only button, a scroll and a double-click shows each in the list with a marked thumbnail, and the agent keeps the hover the button needs and drops the incidental ones.

### 12.5 Saved demos, restarts and a real-browser test
- **Saved demo:** reopening the Capture screen after Finish shows the saved demo. You can remove actions from it with × (`capture.remove` rewrites `trace.json` and the draft) or **Make steps from this demo** without capturing again. Cancel leaves a saved demo as it is.
- **Restart stays in feed mode:** `pipeline.start` without `entry` follows the brief, so Restart on the Storyboard or in the Studio starts a feed-mode tutorial with a saved demo from the demo, not from research. Saved traces are parsed with the schema, so older captures get new fields' defaults.
- **Typing order:** typing in one frame is sent when its field loses focus, which happens after the press that moves focus to another frame. That click is put back after the typing.
- **First action's shot:** the first action gets a marked shot even when nothing has painted since the capture began; it falls back to a screenshot taken right away.
- **`attachCapture(page)`** holds the capture logic, and `openCapture` launches the product and attaches it. `captureBrowser.test.ts` drives headless Chromium with a workbench page, a webview host frame and its content frame, using real mouse and keyboard input. It checks clicks, webview typing (in order, and with window-space boxes), hovers, scrolls, drags, double-clicks, keys and the marked shots.
- **Guide:** a new "Demo it yourself" section, and the brief section explains the How row.

**Done when:** the browser test passes, and a saved demo can be trimmed and turned into steps from the Capture screen without opening the product.

---

## Phase 14: Demo video identity

Marketing's motion identity for demo and training videos (`docs/video-identity/SKILL.md`, visual reference `docs/video-identity/demo-video-kit.html`) replaces the video look: a flat Mist (light, default) or Blackout (dark) ground, the recording in a fixed card, Cobalt as the one accent and signal orange only as a small dot, Sora captions on a chip, calm text motion, and the kit's pointers, openers, transitions, explainers and chat views. The app chrome (Phase 13) is unchanged. When this plan and the kit disagree, the kit's SKILL.md wins.

This phase lives on the `video-identity` branch and uses its own workspace (`workspace-v2/`), so the earlier branch and its `workspace/` keep working unchanged.

### 14.1 Branch, separate workspace, phase doc
- The engine's default workspace is `<repo>/workspace-v2` (dev) and `~/.tutorial-studio/workspace-v2` (packaged; Settings key `videoIdentityWorkspace`). The watcher ignores it.
- On first start, `Workspace.importFrom` copies the old workspace's projects, series, overlays, scenes, products, pronunciations, settings, `CLAUDE.md` and product skills into it (APFS clones: no extra disk space), then initializes it. The design skills (`overlay-authoring`, `explainer-authoring`) come from the seed. The old folder is only read. `.studio/imported-from` records the copy, so it runs once.
- **Done when:** the app on this branch lists the copied projects, and the old `workspace/` is unchanged (same content hash, same git HEAD and status).

### 14.2 Tokens, fonts and motion library
- `videoTheme` (mist / blackout) replaces the midnight and orange-glow tokens in overlay-sdk `theme` and `packages/ui` `tokens`. Sora 400/600 is bundled, so export works offline.
- `overlay-sdk/src/motion/`: the kit eases (enter, exit, move, settle), text motion (line push, line + blur, word by word, soft rise) as pure functions of time, stagger, whole-pixel snapping, `fitTitle()` (142/120/96 ladder, 62% measure, balanced breaks) and layout constants (7% margin, 20 px padding, 32/12 px gaps, 24 px minimum).
- **Done when:** the Video kit page (`#/video-kit`, Developer pages) shows both grounds and plays the four text motions side by side.

### 14.3 Ground, recording card, camera, captions
- Timeline `ground` (`mist` default, `blackout`), set in the Studio (Video ground: Light / Dark). The recording card is 1690 × 883 at (115, 96), radius 23, 2 px border, one shadow; the recording settles into it once. No hold drift; Hold this frame (2 s freeze, 4% ease-in from the middle). Captions: Sora 400/600 34 px on a chip, 33 px from the bottom, one line of at most 42 characters.
- **Done when:** a copied project previews on Mist in the card with the new captions, and switching to Blackout restyles it all.

### 14.4 Pointing out (on the recording)
- Click ring, zoom, highlight box, focus, arrow, callout, hide something, 2× badge, skipped label, cut a part out and step pins, as the kit draws and times them. Old overlay ids stay as aliases. One pointer per target is checked in the editor.
- **Done when:** each can be added from the step panel's "+ Add" (or comes automatically) and matches its kit tile.

### 14.5 Openers, closers, name card
- Intro and outro logo sequence, part title with the dot-matrix numeral, section card, end card, So far (scroll and fade from part 5), name card. Automatic cards follow the series: intro and part title first, end card on every part but the last, which ends on the outro.
- **Done when:** a series part previews intro → part title → recording → end card, and the last part ends on the outro.

### 14.6 Transitions
- Brand wipe, match cut, push, and rise up, left and right, with the kit's timings; old transition ids map to the nearest one. No transition between two recording steps.
- **Done when:** each can be chosen in the editor and previews like its kit tile.

### 14.7 Explainers: diagram kit and the ten scene patterns
- Flat SceneFrame; diagram lines that are straight with rounded corners, touch both boxes and draw their arrowhead as they arrive; boxes appear when their line reaches them. Built-in scenes for the kit's ten explainer patterns; the old scenes map to them.
- **Done when:** each pattern previews beat by beat with the voice-over, and copied projects with old scenes still open.

### 14.8 Chat views and picture in picture
- A chat panel component, picture in picture by default, and views A to F (expand to split, swap places, bring to front, side by side, copy from source, two systems) as timeline cues.
- **Done when:** a recording with a chat panel can switch views in the editor.

### 14.9 Agent guidance and checks
- The seed skill `choreo-labs-demo-video-identity` (SKILL.md plus generated tokens and a map from each kit animation to our components); the authoring skills, templates and prompts point to it; the overlay and final video checks include the kit's checklist.
- **Done when:** an explainer the agent designs in `workspace-v2` follows the rules and passes the checks.

### 14.10 App surfaces, export, docs
- Library thumbnails and the Kit and Stage pages in the new look; a higher default bitrate and sharper text in export; CLAUDE.md and PLAN.md describe the new video look.
- **Done when:** a full series part exports to MP4 and matches the kit.

---

## Phase 15: Reusable script portions

Each product keeps a library of reusable portions of recording scripts, so later tutorials import proven code instead of writing (and debugging) it again. The agent manages it: it saves, publishes, retires and deletes portions as it learns.

### 15.1 Per-product script library
- Portions live next to the page objects in `.claude/skills/<skill>/scripts/<module>.ts`, one exported declaration each, catalogued in `scripts/library.json` (kind, summary, status, published and verified hashes); the workspace commits them with the product skill.
- A passing full dry run or recording verifies the portions its script imports, at their code then; only verified code is published; a change needs a new passing run to publish again. Delete is refused while a project imports a portion (retire it instead).
- Agent tools `list_script_portions`, `save_script_portion`, `publish_script_portion`, `retire_script_portion`, `delete_script_portion`; the script stage reuses first and puts reusable code into portions; repair fixes portions compatibly; the retro publishes, extracts repeated code and retires stale portions. The Knowledge panel lists each product's library.
- **Done when:** the Knowledge panel shows a product's script library, and a portion the agent saves becomes Verified after a passing dry run and Published after `publish_script_portion`.

---

## Phase 16: Brand check

Every video the tool makes follows the demo-video identity, so all of them look alike. After editing, the user runs a brand check on the whole video or a range they give: the engine measures every frame against the identity's rules, the report lists what breaks them (with the frame and a box), and the user picks items to send to the agent, keeping or undoing each fix.

### 16.1 Measured brand pass
- The render page measures every overlay and scene in batches of frames without screenshots or seeking the recording: text (size, colour, font, weight, box, half-pixel placement), fills and lines, and a scene's background.
- Rules (`BRAND_RULES` in core, `brandRules` in overlay-sdk): the text checklist, Sora 400/600, the ground's palette for text and fills, orange only as one small dot or rule, a flat ground with no gradients, the logo never typed; across frames, drift and text resting on half pixels; from the timeline, one pointer per target, callout length, the closing card and captions.
- The same problem in consecutive frames is one item with a fingerprint; the frame at its start is drawn with its box. The report (`.studio/brand-check.json`) keeps ignored fingerprints for later runs; a range check replaces only the items in its range. RPC `brand.get`, `brand.check`, `brand.stop`, `brand.ignore`; events `brand.progress`, `brand.changed`.
- **Done when:** a check of part 1 (v2) writes a report whose items are real problems.

### 16.2 Report panel in the editor
- A Brand check button in the editor bar opens the report: the whole video or a range (typed, dragged on the ruler, or from the playhead), progress with Stop, items grouped by rule with checkbox, time (seeks), picture, message, status and Ignore; out-of-date banner after edits.
- **Done when:** a check runs from the editor and clicking an item seeks to it.

### 16.3 Send picked items to the agent
- Picked items become rect notes (with the composited frame and the guideline line) sent like any note; Keep re-measures them and marks them fixed or open; Undo opens them again.
- **Done when:** two picked items are fixed by the agent and show as fixed after Keep.

### 16.4 Optional visual review
- A switch adds the agent's review by eye (contact sheets at steps, beats, transitions and overlays, against SKILL.md and the kit) through a review-only `report_brand_issue` tool; its items join the list as "By eye".
- **Done when:** with the switch on, the agent's items appear next to the measured ones.

### 16.5 One verdict everywhere
- check_video and check_scene use the same rules, QA runs the measured pass, the export dialog warns about open items, and the skills name the brand check.
- **Done when:** a video with an open item shows the warning at export.

---

## Phase 17: Locked identity

The brand check finds problems after they are made. This phase stops the agent from making the ones that matter most, so every video, by anyone, opens, closes, sits on its ground and is laid out the same way.

### 17.1 Locked timeline parts
- Agent changes to the timeline are refused when they add, remove, move or change an opening or closing card (intro, part title, So far, end card, outro), change a card's transitions, the ground or the freeze zoom. The user and the studio change them freely.
- The agent's file tools can't write `tutorial.json` or `.studio/`, so the lock can't be bypassed.
- **Done when:** an agent patch that changes the ground or moves the intro fails with a message, and the same change from the editor works.

### 17.2 One identity guide
- The agent can't edit `.claude/skills/choreo-labs-demo-video-identity/`; the app restores it from its own copy when the workspace opens, so every person's agent reads the same rules.
- **Done when:** an edited guide is back to the app's copy after a restart, and the agent's edit is refused.

### 17.3 Tokens-only lint
- `check_scene` and `check_overlay` refuse raw colours, font families, pixel font sizes and custom eases in agent code: values come from the SDK (`useGround`, `ease`, `layout`, `tokens.video`, `MotionText`, `SceneFrame`).
- **Done when:** a scene with a raw hex colour fails `check_scene` with the token to use.

### 17.4 Export needs a passing brand check (setting)
- A workspace setting (on by default) turns the export warning into a requirement: no open items and a check from the current timeline.
- **Done when:** with the setting on, export stays disabled until the brand check passes.

---

## Cross-cutting checklists

**Every step:**
- Types are strict, there are no `any` leaks across package boundaries, and zod sits at every I/O boundary.
- Unit tests for logic, and an integration test when the step crosses a process boundary.
- UI uses `packages/ui` components and tokens only: no raw hex values in app code.
- Accessibility: labels on every control, visible focus, keyboard reachable.

**Security:**
- Engine bound to `127.0.0.1` and token-authenticated.
- Agent-written code runs only in the sandboxed stage iframe or the export Chromium.
- The agent's tool permissions are an allow-list. Secrets never reach the agent context or logs.

**Performance budgets:**
- Preview: 60 fps at 1080p with about 20 overlays.
- Live screencast: under 200 ms delay.
- Export: at or above real time at 1080p30 with hardware encoding.

---

## Decisions log
Record any change from `PLAN.md` here as we build. Give each entry the date, the step, the decision and why.

| Date | Step | Decision | Why |
|---|---|---|---|
| 2026-10-16 | — | Added `packages/ui` (shared component kit) | Both windows reuse the design-system components from the mockups |
| 2026-10-16 | 0.1 | Vitest 4 rather than 5 | Vitest 5 needs Node 22, and the default Node here is 20.19 |
| 2026-10-16 | 0.1 | React 19, Vite 8, TypeScript 5.9 (not 7), Tauri 2.12 | Current stable versions. typescript-eslint supports TS below 6.1 |
| 2026-10-16 | 0.1 | 0.1 ships a minimal Tauri window that lists every linked package | Lets each step be tested end to end in the UI |
| 2026-10-16 | 0.1 | Packages export TS source (`exports: ./src/index.ts`). `tsc -b` only type-checks and emits declarations | No per-package build step needed while iterating. The engine gets a bundled build in 0.3 |
| 2026-10-16 | 0.2 | zod 4 with built-in `z.toJSONSchema` instead of `zod-to-json-schema` | One less dependency. zod 4 can output JSON Schema itself |
| 2026-10-16 | 0.2 | Steps store take-relative `from`/`to`; transitions overlap the end of scene A with the start of scene B and shorten the total | Steps survive retiming. Overlap is how crossfade-style transitions behave |
| 2026-10-16 | 0.2 | Dev shell with one page per step (left nav). The newest step opens by default | Each step can be tested in the UI. Replaced by real navigation in 3.8 |
| 2026-10-16 | 0.3 | WebSocket auth uses a `?token=` query parameter on `/rpc` (not a first message). Media URLs use the same parameter | Simpler, and `<video>` can't send headers anyway. The engine only listens on 127.0.0.1 |
| 2026-10-16 | 0.3 | Engine runs with `tsx` in dev (`pnpm engine` → port 4317, token `dev-token`). `@studio/engine`'s index stays browser-safe; the server lives in `src/server.ts` | No build step in dev. Keeps fastify out of the UI bundle |
| 2026-10-16 | 0.3 | The typed RPC client is in `@studio/core` and accepts a WebSocket constructor | Shared by the UI (browser WebSocket) and tests (`ws`) |
| 2026-10-16 | 0.4 | In dev, Rust starts the engine with `node --import tsx src/main.ts` in `apps/engine`, and the workspace is `<repo>/workspace`. The engine also exits when its stdin closes | No build step. Even a hard kill of the app never leaves an orphaned engine |
| 2026-10-16 | 0.4 | The Live window is created by a Rust command (`open_live_window`), not by JS | No webview-creation permission is exposed to the frontend |
| 2026-10-16 | 0.4 | In a plain browser (`pnpm dev:web`) the UI falls back to the dev engine (`pnpm engine`, port 4317, token `dev-token`) | The UI can be worked on without Tauri |
| 2026-10-16 | 0.5 | `@studio/ui` uses plain CSS classes (`ui-*`) plus CSS variables, a `tokens.ts` mirror for JS and canvas, and React components. No CSS-in-JS library | No runtime cost, and stage overlays can share the tokens |
| 2026-10-16 | 0.5 | Step pages from 0.1–0.4 keep a small legacy class set aliased to the ui tokens | Avoids rewriting throwaway dev pages. New screens use `@studio/ui` components |
| 2026-10-16 | 0.6 | Workspace templates are TS string constants (`apps/engine/src/templates.ts`), not files under `templates/` | Nothing extra to copy when the engine is bundled in 8.2 |
| 2026-10-16 | 0.6 | `project.create` initializes the workspace if needed and commits each new project. The workspace `.gitignore` excludes recordings, audio and output | Every knowledge change is a commit. Media stays out of git history |
| 2026-10-16 | 0.6 | Verified: `claude -p` started in `projects/<slug>` loads the workspace and project CLAUDE.md files. It also loads the user's global CLAUDE.md, so 3.1 must use `settingSources: ['project']` | Keeps personal instructions out of agent sessions |
| 2026-10-16 | fix | Timeline scrubbing uses `@studio/ui` `Scrubber` (playhead plus handle drawn on the lanes' own scale, drag or arrow keys), not a native range input | A native range thumb is inset by its radius and sits on a different scale, so it never lines up with the bars. 2.7 reuses it |
| 2026-10-16 | 1.1 | The default target is the installed **WSO2 Integrator.app** (VS Code fork 1.127.0 with WSO2 Integrator, MI, SI and Ballerina built in), launched from its own executable. The pinned VS Code 1.140 plus marketplace extension stays as the second product `wso2-integrator-vscode` | Requested by the user. It is the real product the tutorials are about |
| 2026-10-16 | 1.1 | Recordings must open a **valid project**. BI = root `Ballerina.toml` with `[workspace]` + one `[package]` folder per integration (same files as the product's own create flow), plus `.vscode/settings.json` `ballerina.isBI`. MI = `pom.xml` with `<projectType>integration-project</projectType>`. SI = `*.siddhi`. `createBIProject()` builds BI fixtures | An empty folder triggers a blocking native modal ("We couldn't detect the project type"), which is invisible in page screenshots |
| 2026-10-16 | 1.1 | Display is **full screen by default** (macOS simple full screen, no Space switch or animation), with `window.customTitleBarVisibility: auto` so the in-window title bar ("greeting-project — WSO2 Integrator") stays on camera. Theme **Default Light Modern**. A window mode (e.g. 1280×720 @ 1.5×) remains available | Requested by the user. Frames follow the screen shape (2268×1473 on this Mac), and the stage fits them into the 16:9 output |
| 2026-10-16 | 1.1 | `window.dialogStyle: custom` (dialogs drawn in the window, clickable by Playwright). Native message boxes are also logged from the main process and reported as problems | No invisible blocking dialogs during recording |
| 2026-10-16 | 1.1 | Known issue: WSO2 Integrator ignores `window.commandCenter: false`, so the title text appears inside the command-center box. `window.title` is set to `${rootName} — ${appName}`, so it still reads "greeting-project — WSO2 Integrator" | Cosmetic. Revisit if the product name needs a different placement |
| 2026-10-16 | 1.2 | Events store coordinates and boxes in **frame pixels** (CSS px × scale). The `start` marker carries mode, scale, product, version and viewport | Overlays anchor directly onto the video with no conversion |
| 2026-10-16 | 1.2 | Webview targets go through `webview(page)` = `iframe.webview.ready` → `#active-frame`. Playwright's `boundingBox()` is already in main-window coordinates, so no manual iframe offset is needed (verified visually) | WSO2 Integrator's editors are VS Code webviews |
| 2026-10-16 | 1.2 | Pointer paths and typing rhythm are seeded (deterministic). Failure reports include a screenshot plus window **and** webview ARIA snapshots, and name the missing target | Re-records move the same way. The agent needs webview structure to repair locators |
| 2026-10-16 | 1.3 | The live stream is JSON `live.frame` events (base64 JPEG, max 1600×1100, every 2nd frame), plus `live.action` (target box and label before each action) and `live.session`. Measured: ~40 fps, 10–13 ms from engine to window | Simple and fast enough locally. Binary frames are an option later |
| 2026-10-16 | fix | In dev, Tauri runs the engine under `tsx watch` with a fixed port and token, so engine code changes reload it and the windows reconnect. The engine exits (and stops its watcher) when the app's process is gone (`STUDIO_PARENT_PID`) | Before this, a running app kept the stale engine ("unknown method recorder.launchCheck") |
| 2026-10-16 | 1.4 | Takes are recorded from the **CDP screencast at full resolution** (JPEG q90, every frame, Chromium timestamps), not Playwright `recordVideo`. They are encoded with ffmpeg (ffconcat with per-frame durations → `fps=30`, `crop` to even size, libx264 CRF 18, GOP 15, faststart) plus `poster.jpg` | Higher quality than recordVideo. Exact alignment because frames and the tut start share the wall clock (`epoch` in the start marker), so no marker-frame detection is needed. Verified: frames pulled at event times show the logged boxes exactly on the elements |
| 2026-10-16 | 1.4 | While recording, the same screencast feeds the Live window at 15 fps | Chromium runs one screencast per target |
| 2026-10-16 | 1.5 | Script format: `script.spec.ts` exports a `fixture` (BI project spec) and a default `TutorialScript(ctx)`, where `ctx = { tut, page, webview }`. Page objects live in the skill (`pages/*.ts`) and take the same `ctx`. Scripts and page objects only *type*-import `@studio/recorder/node`, so they load from the workspace without its own node_modules | One runner (`runTutorial`) for samples, reference and agent scripts |
| 2026-10-16 | 1.5 | Seed knowledge is kept as real files in `apps/engine/seed/workspace/**` (the `wso2-integrator` skill and the `demo-http` reference project). `workspace.init`/`ensure` copy only missing files, then commit. This partly replaces the "templates as TS strings" decision for code-heavy files | Page objects are code and need real files. Agent-updated skills are never overwritten |
| 2026-10-16 | 1.5 | Reference tutorial (5 steps, ~35 s): Artifacts → HTTP Service `/greeting` → GET `hello` → Return `"Hello, World!"` → service overview. "Try It" was left out (it needs a running service and a notification action) and is recorded as a gotcha in the skill | Keep the reference deterministic |
| 2026-10-16 | 1.5 | `tut.type(..., { insert: true })` enters text in one go, for code/expression editors whose auto-closing quotes would garble per-key typing | WSO2 Integrator expression editor |
| 2026-10-16 | 1.5 | Dev engine watcher excludes `workspace/**` | Scripts and skills are imported at run time, and the agent edits them; that must not restart the engine |
| 2026-10-16 | 1.6 | Live window layout matches the mockup: a pipeline stepper driven by `live.stage` (fixture → launch → load → run → encode, plus failed/stopped), the live view with the action box and step progress, and an agent console (Readable with tags / Raw JSON). Pause and steer are present but disabled until the agent arrives (3.5) | The real layout now, so Phase 3 only adds data |
| 2026-10-16 | 1.6 | **Stop take** (`recorder.stop`) aborts through an `AbortSignal`: it closes the product window, and the run ends as "Stopped by user" with no take. Temporary profiles are removed with retries, and stale ones are swept at launch | Electron keeps writing briefly after close |
| 2026-10-16 | 2.1 | `<Stage t>` gives `useStageTime()`/`useFrame()` on a fixed surface (scaled to fit in preview, unscaled in export). `createPlayer` owns preview time (rate, loop, seek) and gets its raf/now injected for tests. `installVirtualClock` fakes Date, performance.now, raf and timers for export | Rendering is a pure function of t, so preview, scrubbing and export agree |
| 2026-10-16 | 2.2 | Coordinates: source px (recorded frame) → stage px via `fitSource` (letterbox) → camera (`zoom` around `focus`, clamped to the video). `<Scene3D>` is one R3F canvas (orthographic, `frameloop` demand/never, `flat`, sRGB, no tone mapping) with `resize.offsetSize` and a manual frustum. `<DomLayer follow>` applies the same camera transform to HTML | The CSS scale-to-fit transform otherwise shrinks the canvas (seen and fixed). The same camera drives both GPU and DOM layers |
| 2026-10-16 | fix | Engine sends CORS headers (`*`, range and token headers allowed, content-range exposed) and answers OPTIONS without a token | The UI origin (tauri://localhost or Vite) differs from the engine. fetch and WebGL video textures need CORS |
| 2026-10-16 | 2.3 | Overlay SDK: `useOverlayTime`, `useAnchor` (stage px, before the camera), `useGsap` (a paused timeline rebuilt on deps and seeked to local t in a layout effect, TextPlugin registered), `ThreeLayer` (a tunnel into the stage's single R3F canvas that carries the overlay context), `DomLayer`, `useStageToScene`, `theme`, `OverlayRenderer` + `OverlayBoundary` (time window and error isolation), and re-exported R3F JSX types | The stable API agent-written overlays target. Verified: same DOM at the same t when scrubbing both ways (jsdom test and in Chrome) |
| 2026-10-16 | 2.4 | Core overlays: Cursor and ClickRipple read the recording through `useRecording()` (events, fit, sourceTime). Zoom renders nothing; hosts turn Zoom instances into camera moves (`zoomMove`). Blur uses CSS `backdrop-filter` over the camera-following layer instead of a custom shader | backdrop-filter composites over the WebGL canvas in WebKit and Chromium, and export captures composited frames (7.2). It avoids a shader per blur |
| 2026-10-16 | 2.4 | Known limitation: Callout `side` is fixed. When zoomed onto wide elements the card can fall outside the view; choosing a side automatically from the camera's final view is left for agent-authored overlays (5.3) | Seen in the gallery check |
| 2026-10-16 | 2.5 | The engine runs its own Vite dev server (separate localhost port, `cors`, no HMR client), rooted at the workspace. A transform plugin rewrites overlays' imports of shared packages (React, jsx-runtime, zod, gsap, three, R3F, @studio/*) into reads from `globalThis.__STUDIO_SHARED__`, which the app fills; other bare imports are rejected. File changes are pushed as `overlays.changed` over the RPC socket, and the preview re-imports cache-busted | Guarantees one React/three/GSAP instance (hooks and contexts work). A separate port is simpler than mounting Vite inside Fastify. Measured edit→preview ~80–100 ms |
| 2026-10-16 | 2.5 | Error boundaries reset only when the overlay **module** changes (StageHost keys instances by module identity). Compile errors show Vite's message, not "Failed to fetch" | An earlier reset-on-children loop blanked the page on a runtime error (found and fixed) |
| 2026-10-16 | 2.5 | Deferred: running overlays in a sandboxed iframe | The agent that writes overlays already runs locally with file and shell access, so an iframe adds little security now. It also complicates the shared singletons. Revisit in 8.x |
| 2026-10-16 | 2.6 | `TimelineStore` in the engine: per-project serialized ops, validated patches, atomic saves, versioned `timeline.changed` broadcasts, and server-side undo/redo where consecutive patches with the same `group` (a drag, an agent run) form one entry. Windows use `useTimeline` (optimistic apply; skip broadcasts while their own patch is in flight; the reply is authoritative; gaps reload) instead of zustand | One shared history for every window and the agent. A tiny hook was enough for the sync, so no new store library |
| 2026-10-16 | 2.6 | Rust `open_studio_window(label, route)` opens extra Studio windows (`studio-*` capability) | To test multi-window sync, and later to pop out panels |
| 2026-10-16 | 2.7 | Registering a take now derives one recording scene and the steps (source ranges plus the first click/type box as the step's `primary` anchor) from `events.jsonl` (`withTake`, keeps overlays). Older projects get a "Build from take" banner (`timeline.rebuildFromTake`) | The Studio needs scenes and steps, and anchors resolve through step boxes |
| 2026-10-16 | 2.7 | The Studio is a full-window route `#/studio/<slug>`. A resolver maps the timeline to stage instances (time map, anchors → stage px). The timeline panel packs overlays into rows; drag/trim send grouped patches snapped to 1/30 s; S splits the segment under the playhead. Shortcuts: Space, J/K/L, ←/→, S, ⌫, ⌘Z/⇧⌘Z. "Add overlay" (left column) stands in for library drag-and-drop until 2.8 | Usable editing now; the library and inspector come next |
| 2026-10-16 | 2.8 | The inspector form comes from `z.toJSONSchema(meta.props)` (string/textarea, number with range, boolean switch, enum segmented/select, string arrays, colour). Consecutive edits to one field are one undo step (group `field-<id>-<name>`). The library is draggable tiles (HTML5 drag-and-drop onto the Overlays lane, or click to add at the playhead). The on-canvas manipulator moves/resizes the selected overlay in the camera-following layer; dropping near the current or next step's target re-anchors it, otherwise it becomes a free `rect`. Selecting an overlay outside the playhead seeks into it | Covers the done-when in the real app. Thumbnails are glyphs until `check_overlay` renders real ones (5.3) |
| 2026-10-16 | 3.1 | `AgentSession` (one per project, `apps/engine/src/agent`) wraps Agent SDK 0.3.301 `query()` with a streaming-input queue, `cwd = projects/<slug>`, `settingSources: ['project']`, `resume` from `.studio/agent.json`, model `claude-opus-5-5`, `permissionMode: 'default'`. Isolation from the user's own setup also needs `strictMcpConfig`, inline settings `disableClaudeAiConnectors` + `disableBundledSkills`, and `skills` = the workspace skill folders (account-synced skills are otherwise visible); outer Claude Code session env vars are stripped, `CLAUDE_CONFIG_DIR`/`ANTHROPIC_*` kept | Verified live: a fresh session sees only `wso2-integrator`, both CLAUDE.md files and the `studio` MCP server |
| 2026-10-16 | 3.1 | Messages become `agent.event`s (user, init, text, tool_use, tool_result, result, permission, status, error), numbered per project and logged to `.studio/agent-log.jsonl` (git-ignored; existing workspaces get the rule on `ensure`) so a window opened later replays the conversation. Claude Code repeats `init` every turn; the UI shows it once per start. A thrown generator emits an error and the next message restarts with `resume`. `canUseTool` auto-allows the in-process `studio` server and surfaces anything else as an Allow/Deny card | Robust, observable sessions; permission prompts never block silently |
| 2026-10-16 | 3.1 | Studio agent panel (chat, inline tool calls, permission cards, Pause, New conversation, session id and cost). The Live console shows agent lines; Pause agent and the steer box are wired to the latest active session | Pause and steer were placeholders; they only need the session slug |
| 2026-10-16 | 3.2 | `studio` MCP tools: `get_project`, `get_timeline` (summary with output-time step spans and overlay indexes, or full; optional range), `apply_timeline_patch`, `list_steps`, `get_events(stepId)` (mouse paths condensed), `capture_frame(t, region?)` (ffmpeg JPEG of the take at the mapped source time, ≤1280 px wide, no overlays yet), `list_overlays`/`list_scenes` (with JSON Schema props and a word filter). Patches are dry-run first: unknown components (with the available list), props that fail the component's zod schema, and anchors to missing steps are rejected with actionable text; agent-added overlays get `author: "agent"`; every patch in one agent turn shares the undo group `runId` | The agent edits only through validated tools, and one ⌘Z undoes a whole agent turn |
| 2026-10-16 | 3.2 | The engine now builds the component catalogue itself: core overlays are imported directly, workspace/project files through the overlay server's Vite `ssrLoadModule` with `globalThis.__STUDIO_SHARED__` filled in Node (imports run one at a time; three.js breaks on parallel CJS/ESM loading). The engine gained React/three/GSAP/R3F and the stage/SDK/overlays packages as dependencies for this | Same compile as the preview, so a component that validates here renders there |
| 2026-10-16 | 3.3 | `run_script({mode})` runs script.spec.ts through a new engine `Runner` (one product window at a time, streamed to Live; the RPC handlers use it too). Failure results carry the step, the error plus Playwright's call log (`errorDetail`, new on `StepFailure`), a ≤1280 px JPEG screenshot and the window/webview ARIA snapshots. `fromStep` is deferred: later steps depend on UI state from earlier ones, so partial runs need their own design | Enough for the agent to repair without research when the snapshot already shows the answer (seen live) |
| 2026-10-16 | 3.3 | `inspect_ui({uptoStep?, actions?, probes?, restart?, snapshot, screenshot, close?})`: the recorder's new `openInspector` opens the product on the script's fixture (or the reference fixture), replays steps before `uptoStep` at dry-run pace, then stays open (5 min idle, or until a run takes the window). `actions` are Playwright statements with `page`/`webview()`/`tut`; `probes` are locator expressions returning count, visibility, text and frame-pixel boxes | Verified live: replay to s3, click Add Resource → GET, probe `/Resource Path/i` (1 visible) vs the broken `/Endpoint Route/i` (0), fix, 5/5 |
| 2026-10-16 | 3.3 | `loadScript` now bundles the script and its relative imports with esbuild into a fresh module on every load (under the recorder package's `node_modules/.cache`, so package imports resolve). Node caches ES modules per process, so the old cache-busted import kept running page objects the agent had already fixed | Found live: a broken locator still passed until the engine restarted |
| 2026-10-16 | 3.3 | Sessions get `additionalDirectories: [workspace]`, so reading skills above the project folder no longer prompts. Still prompting: edits under `.claude/skills/` (Claude Code guards `.claude/`) and compound `cd … && git …` commands; these are handled with the unattended repair loop in 3.6 | Keeps 3.3 focused; the Allow/Deny cards cover it meanwhile |
| 2026-10-16 | 3.4 | Seed skills (copied into workspaces without overwriting): `tutorial-authoring` (workflow, script template, the `tut` API table, pacing, narration style), `skill-maintenance` (research only after a failed dry run; failure output first, then `inspect_ui`; locator preference; front matter `product_version`/`last_verified`; dedupe; structured commits, git run from the project folder without `cd`), `vscode-platform`, `overlay-authoring` (contract, SDK table, determinism, WSO2 motion), `explainer-authoring` (placeholder). The workspace CLAUDE.md template now maps tools and skills; an untouched older workspace CLAUDE.md (no lessons or gotchas) is upgraded on `ensure`. The project brief gained Outline and Notes | Verified live: a fresh session in a new project loaded `tutorial-authoring` + `wso2-integrator`, wrote a script from the page objects, and passed its first dry run (5/5) without `inspect_ui`, for $0.16 |
| 2026-10-16 | 3.4 | `canUseTool` now approves file edits inside the workspace (skills, scripts, overlays, CLAUDE.md), except `.claude/` outside `skills/` (the agent must not change its own permissions), `.git/` and `.env*`. Claude Code otherwise asks for every new file and every edit under `.claude/` | The repair and retrospective loops need to edit skills unattended |
| 2026-10-16 | 3.5 | `PipelineManager` (`apps/engine/src/pipeline`) runs plan → storyboard gate → script → dry run (⇄ repair, capped at 3 then a "Agent needs help at step N" gate) → record → post → retro. State lives in `projects/<slug>/.studio/pipeline.json` (not project.json, which only gets the status chip: storyboard → recording → edit). Agent stages send a `[Pipeline · …]` message and wait for the `stage_done` tool plus the end of that turn; a turn that ends without it gets one nudge, then a help gate. Dry runs and recordings are run by the engine, so their outcome never depends on the agent's report. The plan is saved with a new `save_plan` tool (steps with action + draft narration, proposed explainers). Post writes step narration for now; retro is skipped until 3.7. A gate survives an app restart; a running stage becomes "stopped" | Verified live from the Studio: plan (5 steps) → gate → Approve → script → dry run 5/5 → take-1 (37.6 s) → narration, in 151 s with no permission prompts |
| 2026-10-16 | 3.5 | UI: a Pipeline panel in the Studio (stepper with stage summaries, storyboard gate listing the plan, Approve / Revise with agent, Start from brief with a storyboard-review switch, Stop). Live shows the agent pipeline stepper above the current recorder run, a gate with Approve, and pipeline elapsed / cost / session counters | The real Brief and Storyboard screens replace the panel's gate list in 3.8 |
| 2026-10-16 | 3.6 | The repair loop itself (capped repair stage, "Agent needs help at step N" gate) shipped with 3.5. 3.6 adds knowledge commits: after every agent stage the engine commits changed skill files only (`WorkspaceGit`, `apps/engine/src/workspaceGit.ts`) as `skills(<product>): <knowledge line> [<product version from the run's start marker>]`. `stage_done` gained a `knowledge` field for that line; in pipeline stages the agent no longer commits itself (it used `cd … && git` and heredocs, which prompt). The commit hash and subject are appended to the stage summary | Verified live: a deliberately broken locator was restored and committed as `skills(wso2-integrator): …` (one file), and the next run passed its dry run with no research |
| 2026-10-16 | 3.6 | `Workspace.commit` now takes the paths to commit: seed commits cover only the seed files `ensure()` added (plus `.gitignore`/`CLAUDE.md` upgrades), take and project commits only `projects/<slug>`. Before, every dry run's `ensure()` ran `git add -A` and swept the agent's skill edits into "workspace: add seed knowledge" commits | Found live: the first repair test produced no skills commit because of this |
| 2026-10-16 | 3.7 | Retro stage: the agent gets the run's stage log and updates product skills, adds at most 3 one-line lessons/gotchas to the workspace CLAUDE.md (merge, don't repeat; 8 KB budget, current size given), and names overlays worth promoting in its summary (promotion itself is 5.5). Retro edits are not auto-committed: the machine collects the uncommitted knowledge diff (CLAUDE.md + `.claude/skills`, new files via intent-to-add) and opens a `knowledge` gate showing it. Commit → one `lessons: <line> [<version>]` commit; Revise → the agent redoes it with the feedback; Discard → changes reverted. No diff → no gate | Verified live: after a run whose script stage fixed a broken locator, the retro proposed measured timings in the skill plus two lessons and a gotcha; Commit produced `lessons: …` visible in the Knowledge panel |
| 2026-10-16 | 3.7 | Knowledge panel in the Studio: the last 15 `skills(...)` and `lessons:` commits (via new `workspace.show`), each expandable to its diff. Commit subjects strip any commit-style prefix or version the agent put in its knowledge line | The agent wrote "skills(x): …" inside its line, producing doubled prefixes |
| 2026-10-17 | 3.8 | The main window's home is now the Projects screen (`#/projects`). `main.tsx` routes by hash without reloads: `/projects`, `/brief/<slug>`, `/storyboard/<slug>`, `/studio/<slug>`, `/live`; anything else is a developer page ("Developer pages" in the header). "Set up tutorial" creates a draft project right away (title from the goal's first sentence), so the Brief always has a slug for references and Draft cards appear on Projects. Cards route by state: a running or waiting pipeline → Storyboard, a take → Studio, a draft → Brief | One code path for drafts; no special "unsaved" brief state |
| 2026-10-17 | 3.8 | The brief is `brief.json` (zod `Brief` in core: goal, starting workspace, audience/length/style, voice, explainers, gates, notes, references). `brief.save` renders the Goal, Audience, Constraints and References sections of the project CLAUDE.md and keeps the rest (Outline, Notes, the agent's own sections). References are copied into `references/` (Tauri drops give paths; the browser and the file picker send contents, ≤5 MB) or kept as links. The plan instruction follows the explainers switch | The agent keeps reading the brief from CLAUDE.md as before |
| 2026-10-17 | 3.8 | Not wired yet, shown disabled: the voice picker (4.1), and the "After recording" and "Before export" gates (only the storyboard gate exists). The cost and time estimate in "What happens next" is left out until there are enough past runs to base it on | Avoids controls that look like they work but don't |
| 2026-10-17 | 3.8 | Skill coverage (`skills.coverage`) lists the product skill's component notes with `last_verified`, and marks notes that share words with the goal as "likely used". There is no list of the steps a goal needs before planning, so "needs research" is a sentence, not a per-step chip | Honest with the data that exists |
| 2026-10-17 | 3.8 | Storyboard edits go through `pipeline.editPlan` with validated `PlanEdit`s (step narration, explainer idea), only while the storyboard gate is open, sent on blur and before Approve/Revise. They change the plan in `pipeline.json`, not `tutorial.json`: steps reach the timeline only after recording. Post-production now gets the reviewed narration in its instruction. Durations are estimates (narration at 150 wpm, at least 5 s a step; 20 s an explainer) until voice-over timing (4.3) | The spec said "sends patches"; the plan is not the timeline yet |
| 2026-10-17 | 3.8 | `project.list` returns `ProjectSummary`: duration (timeline, or the take for older projects), a poster frame extracted once with ffmpeg into `.studio/poster-<take>.jpg`, and the pipeline status/stage for the chip and routing | Cards need real thumbnails and state |
| 2026-10-17 | fix | Permission prompts: the Live console and the Storyboard screen now show Allow/Deny for waiting tool calls (before, only the Studio's agent panel did, so a prompt during planning had no button). `canUseTool` also auto-allows read-only shell commands that stay inside the workspace (`cd`, `cat`, `ls`, `grep`, `find` without -exec/-delete, `sed -n '…p'`, read-only git; no redirects, substitutions or background jobs) | Found in the 3.8 UI test: the plan stage stopped on `cd <skill>; cat components/*.md; ls …` |
| 2026-10-17 | fix | Auto mode per project: the brief has an "Auto mode" switch (on by default). Sessions start with Claude Code's `permissionMode: 'auto'` (a safety classifier approves tool calls; `canUseTool` and the Allow/Deny cards only see calls it can't decide), and saving the brief switches a running session with `setPermissionMode`. The permission bar on the Storyboard has "Turn on auto mode". Off = `default`, as before | Asked for during the 3.8 UI test. Verified live: in auto mode `ls /usr/bin` outside the project ran without a prompt |
| 2026-10-17 | fix | The recorded pointer is visible now (part of 4.4 pulled forward). Playwright already moved the mouse along human paths and clicked the real elements, but the screencast has no cursor and nothing drew one, so takes looked like elements activating on their own. Registering a take now adds `auto-cursor` (core:Cursor) and `auto-click-ripple` (core:ClickRipple) over the whole take, replaced on the next take; older takes get an "Add the cursor" banner in the Studio (a patch, so step narration is kept, unlike Build from take). The recorder streams `live.pointer` (frame px, every other path point and each click) and the Live window draws the cursor and a click ring over the screencast | Raised in the 3.8 UI test. 4.4 still adds the per-click zooms and the other rules |
| 2026-10-17 | 4.1 | `@studio/tts` (browser entry: schemas; `@studio/tts/node`: client and cache). `synthesize` posts to `/v1/text-to-speech/<voice>/with-timestamps` (`eleven_multilingual_v2`, `mp3_44100_128`, optional previous/next text for flow) and returns MP3 plus `{chars, starts, ends}`; `listVoices` pages through `/v2/voices`. Retries 429/5xx/network errors with exponential backoff (Retry-After wins), at most 2 requests in flight, errors never contain the key. The cache is `projects/<slug>/audio/<sha256 of text, voice, model, settings, neighbours, format>.mp3` + `.json` alignment, sharing in-flight requests | Done-when checked with a fake ElevenLabs in tests; the live check needs the user's key |
| 2026-10-17 | 4.1 | The key lives in the macOS login Keychain (service "Tutorial Studio", written through `security -i` on stdin so it never appears in a process list); `ELEVENLABS_API_KEY` overrides it; other platforms use a 0600 file under ~/.config. `tts.setKey` checks the key by listing voices before storing it. RPCs report only whether a key is set and where from. `agentEnv` drops `ELEVENLABS_*`, so the agent never sees it. The Brief's voice picker is live once a key exists. (This is the Keychain part of 8.3, pulled forward) | Secrets rule in CLAUDE.md |
| 2026-10-17 | 4.2 | `Voiceover` (`apps/engine/src/vo.ts`): one line per step with narration (`vo-<step>`), synthesized with the brief's voice and the neighbouring narrations as previous/next text, written as one `replace /voice` patch (one undo). `VoiceLine.start` is relative to its owner (as the time map already treated explainer lines): 0.25 s after the step's first shown frame; `voiceSpans`/`ownerStart` in core place lines in output time. Words come from the character alignment (`wordsFromAlignment`, split on whitespace, punctuation kept). Regenerating some steps keeps the other lines | Lines follow their step when the timeline is cut or held |
| 2026-10-17 | 4.2 | `generate_voiceover({stepIds?})` agent tool, `vo.generate` RPC and "Regenerate VO" in the Studio timeline toolbar; the pipeline voices the narration right after post-production when the brief has a voice and a key exists (otherwise its summary says why not). Waveform peaks: ffmpeg decodes to mono f32 at 4 kHz, max-abs per 1/50 s, cached as `audio/<hash>.peaks.json`; the lane scales each line to its loudest peak. Added `VoicePlayer` so the preview plays the voice-over in sync (not in the plan, needed to review it) | Checked with a fake ElevenLabs (real MP3s from ffmpeg); the live check still needs the user's key |
| 2026-10-17 | 4.3 | `fitTiming` (`apps/engine/src/timing.ts`) rebuilds each recording scene's segments from the source ranges it currently shows (so cuts survive; earlier holds and speed changes are recomputed, i.e. the fit owns holds/speeds in recording scenes). Per step: needed = lead-in + line + 0.35 s tail; longer voice → a `hold` of the step's last frame; longer action → event-free stretches ≥1.2 s (no pointer, click, typing or key activity) sped up uniformly, at most 1.5×; otherwise the action just runs on. Lead-in is ≥0.25 s and ≥0.6 s after the previous click. Back-to-back pieces are compacted. The patch replaces segments and `/voice` and stretches the automatic Cursor/ClickRipple to the new length. Runs automatically after voice-over generation (same undo group) and from "Fit timing" | Verified on the demo-http take with test voice lines: 1 freeze, 3 sped-up stretches, no line runs into the next step |
| 2026-10-17 | 4.3 | Not guaranteed: "total within ±10% of the storyboard estimate". The estimate counts narration only; steps whose action is still longer than the voice after 1.5× keep their extra length (silence), as the plan prefers over faster playback | Reported instead of forced |
| 2026-10-17 | 4.4 | `autoOverlays` (`apps/engine/src/autoOverlays.ts`): Cursor + ClickRipple over the whole video; one Zoom per cluster of clicks/typing in the same step less than 3 s apart (0.7 s before the first action to 1 s after the last; typing lasts length/14 s; overlapping zooms merge; zoom 1.25–1.8× so the target fills about half the frame); a Blur over each `tut.mask` box from its time to the end; a TitleCard with the project title over the first step. Zoom and Blur use `rect` in stage px (`STAGE_SIZE` now lives in @studio/stage). All are `author: "auto"`, ids `auto-…`. They are rebuilt when a take is registered, on Build from take, after every timing fit (they are in output time) and from "Auto overlays" | Verified on the reference take: 9 overlays, the zoom frames the base-path field while it is typed |
| 2026-10-17 | 4.4 | A user edit to an automatic overlay (move, trim, props) also sets its author to "user" (`claimAutoOverlays` in the timeline store), so rebuilds keep it and skip its fresh twin. The reference script has no `tut.mask` yet (nothing sensitive in its title bar); the Blur rule was checked with a mask event added to a copy of the take | Rebuilding never throws away the user's edits |
| 2026-10-17 | 4.5 | `cuesFromVoice` (core `captions.ts`): words of each placed voice line (from the alignment, or spread by length when there is none) packed into cues of ≤2 balanced lines of ≤42 characters and ≤6 s, ending a cue at a sentence end once it is ≥1 s; short cues stretch into the following gap up to 1 s. Captions are rebuilt inside every timing fit (they are in output time) and by `captions.build`; cues edited by hand carry `edited: true` and survive rebuilds (generated cues overlapping them are dropped). An `auto-captions` Captions overlay spans the video whenever cues exist; it reads the cue at t through a new SDK `CaptionsContext`/`useCaptions` (a fixed `text` prop still wins). On the Captions lane, click seeks, double-click or Enter edits in place (Enter saves, Shift+Enter second line, Escape cancels) | Export (7.5) reads the same `timeline.captions`, so an edit changes the preview and the SRT/VTT together |
| 2026-10-17 | fix | Camera: moves become shots. A zoom pivots about the one stage point that stays put between the two views (zoom in log space), so the target grows in place instead of sliding; cubic ease-in-out (default ease 0.9 s); a 3% push-in while holding; shots less than 1.5 s apart glide target to target (a same-zoom pan dips out slightly) instead of zooming out and back in; targets are clamped before blending. Auto zooms start 1 s before the action and end 1.2 s after, zoom 1.25–1.55×; actions share a shot only when their targets are close (union ≤2.5× the largest box), a shot holds when the next target is already in view, and far-apart shots meet end to start. The auto title card ends before the first action | Raised in the Phase 4 UI test: the zoom felt mechanical (linear zoom+pan, a full zoom-out between every pair) |
| 2026-10-17 | fix | Frame: the recording sits inset 44 px on its tighter side on a light WSO2 backdrop, with 18 px rounded corners (alpha mask on the video plane) and a soft shadow (`FrameShadow`, behind the canvas, follows the camera); `FRAME` and `fitSource(src, stage, inset)` in @studio/stage. Zooming clamps to the video, so the backdrop slides away once zoomed in | Raised in the Phase 4 UI test: black bars at the sides, because MacBook screens record at about 3:2, not 16:9 |
| 2026-10-17 | 5.1 | Annotations are drawn by an `AnnotationLayer` over the preview, outside the composition, so they can never reach an export; shapes are stage px as seen at `t` (after the camera). Tool rail V/P/R/T/Z/B (keys too): P click = pin, R drag = region (a click makes a pin), T click = TextLabel, Z/B drag = Zoom/Blur overlay (the area is converted back through the camera at `t`). A new note opens its popover (Save ⌘↵, Resolve/Reopen, Delete; closing an empty new note discards it). They show in the left-column list (open first, with time and step), as pins on the Annotations lane, and on the preview within ±0.6 s of the playhead in "With annotations" (choosing P or R switches to it). All changes are timeline patches (undo, multi-window sync). Files live in `apps/desktop/src/studio/` next to the rest of the Studio, not `routes/studio/` | Matches the Studio's existing layout |
| 2026-10-17 | 5.2 | `annotationMessage` (`apps/engine/src/agent/annotationContext.ts`) builds one turn per batch ("Send to agent" in the popover saves then sends one; "Send open annotations (N)" sends all open): per annotation the instruction, the marked area on screen, as an overlay `rect` (stage px before the camera, by inverting the camera at t) and in take px, the take time and segment (freeze/speed), the step with its primary target, the narration of the step and its neighbours, recorder clicks/typing within 4 s with target names and boxes, nearby overlays (automatic ones summarised), plus two JPEGs: the full recorded frame with the mark outlined and a 16:9 close-up. `AgentSession.send` now takes images (content blocks). Sent annotations become `status: "sent"` with the run id. The frames are the recording without overlays until the headless stage exists (5.3) | Verified live on the reference take: "Add a callout here explaining the base path" on the field → a Callout with that rect at 6.7–9.6 s, sitting right above the field, in 6 turns for $0.31 |
| 2026-10-17 | 5.3 | Headless stage pulled forward from 7.1: `HeadlessStage` (`apps/engine/src/render.ts`) drives the app's `#/render/<slug>?engine=<port>&token=<token>` page (`RenderScreen`) in headless Chromium (one warm page per project). `window.__studioRender({t, timeline?})` resolves once the components are loaded, the video has seeked (`videosSettled()` in @studio/stage) and three animation frames have drawn; the engine screenshots the 1920×1080 stage surface. In development the page comes from Vite (`STUDIO_UI_URL`, default http://localhost:1420); serving the built UI from the engine is left to 7.1/8.2 | Frames match the preview exactly (same components, camera and frame); verified byte-identical on re-render, ~0.6 s per frame warm |
| 2026-10-17 | 5.3 | `check_overlay({file, times?, instanceId?})`: `tsc --noEmit` on the file (a generated tsconfig maps `@studio/*` to package sources and other imports to the desktop app's packages, types first), ESLint with the new `@studio/overlay-sdk/eslint-plugin` (no-clock, no-random, no-timers, no-network, no-css-motion), bundle through the overlay server (after registering the shared modules), render the first instance (or a temporary test instance with default props on the first step) at start/25/50/75%/end/exit, re-render the middle frame and compare bytes, and return a labelled 3-column contact sheet. The seed `overlay-authoring` skill (and this workspace's copy, committed there) makes running it required | Verified live: a PointerArrow 640 px off its target with `Date.now()` → the first check reported the lint error and a determinism failure with the frames; the agent fixed position, clock and exit, and the second check passed with the arrow at Create |
| 2026-10-17 | 5.4 | `RunManager` (`apps/engine/src/runs.ts`): every user turn (chat, annotations, follow-ups; not pipeline stages) is a run. At its start and end the project folder plus shared `overlays/` and `scenes/` are committed to the workspace branch `runs/<slug>` with git plumbing and a temporary index (the checked-out branch and working tree are untouched; `.studio`, recordings, audio and output are dropped from the index). The run records the summary, `check_overlay` first lines, its own cost, the changed files (numstat), readable timeline changes and, for annotations, composited before/after frames rendered at the annotation time when the turn starts and ends (so old component code is shown exactly). Runs that changed nothing but annotation statuses are "empty" and hidden. Accept → annotations resolved; Reopen → open; Revert → changed files written back from the before snapshot (or deleted) and the timeline restored through one undoable patch, annotations reopened. Follow-up sends a new run on the same annotations | Verified live: "Arrow pointing at Create…" → run #1 with core:Arrow and a narration change, before/after close-ups at the annotation, $0.25; Revert left every timeline section identical to the before snapshot |
| 2026-10-17 | 5.4 | Agent fix screen `#/agentfix/<slug>?run=N` (`apps/desktop/src/routes/agentfix/`): annotations with run status (All/Open), run list, before/after frames with a Close-up (around the annotation) / Full frame toggle, file diff and timeline changes, summary (minimal markdown), checks, cost and duration, follow-up, Accept / Reopen / Revert (confirmed). The Studio shows a "ready for review" banner and a "Review agent changes" link. `check_overlay` also takes component ids (`core:Arrow` renders without code checks) | Found live: the agent reused core:Arrow and could not check it |
| 2026-10-17 | 5.5 | `Library.promote(slug, "project:Name")` (`apps/engine/src/library.ts`): refuses relative imports, name clashes and components failing `check_overlay`; renders the check's middle frame into `overlays/thumbs/Name.jpg` (480 px); moves the file to `overlays/Name.tsx`; rewrites this project's instances to `workspace:Name` with one patch; writes an `overlays/index.json` entry (name, description, `name: type = default` props summary, thumbnail, source project, date); commits `library: promote Name from <slug>`. The Library panel shows thumbnails for library components (served at `/library/thumb/<Name>`) and a Promote button on project components. Suggestions stay in the retrospective's summary (3.7). `Workspace.commit` now commits exactly the staged files, since a given folder may match nothing git knows | Verified: PointerArrow promoted from demo-http appears with its thumbnail in another project's library and renders there with different props |
| 2026-10-17 | 6.1 | `insertExplainerScene`/`removeExplainerScene` (core `scenes.ts`): inserting at output time `at` splits the recording scene there (a transition after it moves to the second half) and moves user overlays, captions and annotations from `at` on later by the scene's length so they stay on their content; voice lines already follow their owners. Removing joins the halves again (contiguous pieces merge) and restores the timeline exactly. `scenes.insert`/`scenes.remove` apply one patch and then rebuild captions and automatic overlays. The resolver's `layersAt(t)` gives the recording's weight and the explainers (with transition weights); `StageHost` draws explainers full frame in an `ExplainerLayer` (screen space, navy fallback backdrop, opacity = weight) above the recording, sets the recording context to null while the recording is off screen, and hides overlays placed on the recording (anchored or with a rect) then. Props are now parsed with the component's schema defaults at render time | Hand-made HelloScene inserted at step 3 plays; the recording resumes after it with its overlays |
| 2026-10-17 | 6.1 | Scenes lane: orange explainer blocks (× removes), navy diamonds for transitions, recording segments as before; "+ Insert explainer" (X) with a scene picker in the timeline toolbar. Files are in `apps/desktop/src/studio/` and `packages/stage/src/Scenes.tsx` (no separate ScenesLane file) | Same layout as the rest of the Studio |
| 2026-10-17 | 6.2 | Beats: `resolveBeats(scene, voice, defaults)` (core `beats.ts`) turns cues (`vo:N`, `word:x` after the previous beat, seconds) into scene-local times from the scene's voice lines, or from the narration text at 2.5 words/s before it is voiced; scenes without explicit beats put the component's `meta.beats` on lines 0, 1, 2… An "auto" explainer lasts its voice-over + 0.8 s, or its estimated narration + 0.8 s. SDK: `SceneContext`, `useBeat()` (current, index, progress, since, at, word, reached), `tween()`, `useGsap` passes `beatAt`/`wordAt` and rebuilds when beats move, `<SceneFrame theme>` (backdrop, edge accent, 84 px safe area, eyebrow, footer mark, `sceneType`, `scenePalette`), `<RecordingFrame time>`/`useRecordingFrame(time)` (a hidden video seeked to take time, drawn to a canvas, waited for by `videosSettled`). Voice-over generation now voices explainer narration line by line inside the scene. Built-ins in `@studio/scenes-core`: DiagramFlow, ConceptCards, CodeWalkthrough, ArchitectureZoom (registered as `core:` scenes in the app, catalog, check and shared modules; project scenes may import them). Explainer inspector: narration lines, beat times, length, props JSON. The `explainer-authoring` seed skill is written (and committed in this workspace) | Verified: a RequestFlow wrapping DiagramFlow lights one box per beat; lengthening line 1 moved the later beats by 2.8 s with no code change |
| 2026-10-17 | 6.2 | Scene timing changes now keep items on their content: `outputRemapper(before, after)` maps output times through what they show (take time for recordings, offset for explainers) and the timeline store applies it to user overlays, captions and annotations for any patch that changes scenes, transitions or voice without placing those items itself; the timing fit applies it too | Found while testing: an explainer growing with its narration left later overlays behind |
| 2026-10-17 | 6.3 | Transitions are pure style functions, not React components (`@studio/scenes-core` `coreTransitions`): `frame(u, {from, to, target, stage})` returns the outgoing and incoming layers' styles and which is on top. Crossfade, Push, ZoomThrough and FreezeMorph (recording → explainer: the frozen frame scales into the scene's `meta.morph` box, default a centred 42% box, while the scene fades in, then fades into the layout; explainer → recording: the reverse). The stage paints scene layers in order: the recording layer (shadow, video canvas and the overlays on the recording, i.e. anchored ones plus Cursor/ClickRipple, so the pointer and camera carry across) and explainer layers, with screen overlays (titles, captions, labels) above. During a freezing transition the resolver holds the recording at its edge frame (the last frame before cutting away, the first one coming back). Scene boundaries on the Scenes lane get "+"/diamond controls to add, change or remove a transition; inserting an explainer next to the recording adds FreezeMorph in and out (1 s), with later items remapped for the overlaps | Verified: FreezeMorph into and out of RequestFlow renders cleanly frame by frame; playing through it in the Studio held 60 fps (16.7 ms average, 16.8 ms worst) |
| 2026-10-17 | 6.4 | Explainer jobs (`apps/engine/src/explainers.ts`, `.studio/explainers.json`): `start` inserts a placeholder (core:ConceptCards) with FreezeMorph in and out and asks for a storyboard (or `insert_explainer` returns that request to the agent); `save_storyboard` (title, approach, 3–6 beats with narration and visual) writes the narration and `vo:i` beats onto the scene and opens the review; `set_explainer` sets component/props/narration/beats, validated against the catalog (scene components only, props against their schema); `check_scene` frames become the review cards; `approve` sends the build request (final props, check_scene, voice-over or a noted skip, `explainer_done`); `revise` re-asks with feedback; `cancel` removes the scene. Triggers: "Ask the agent…" on the timeline (brief at the playhead), `insert_explainer` (annotations such as "explain this", per the skill) and the plan's proposed explainers in post-production. The Studio shows an Explainer storyboard panel under the preview (cards with rough frames, editable narration, Approve and build / Ask for changes / Cancel). Splits within 70 ms of a segment edge snap to it | Verified live: "explain how a request reaches /greeting" before step 3 → storyboard (4 beats with frames) in 20 s → approved → built from the project's RequestFlow with FreezeMorph in and out in 56 s total, no manual coding. Found and fixed: a rounded insert point left a 4 ms sliver of step 3 (and its voice line) before the explainer; builds now finish without a voice when none is set |
| 2026-10-17 | 6.4/6.5 | `check_scene({sceneId})` (most of 6.5): code checks for scene files (as check_overlay), frames just after each beat plus start and end in a labelled contact sheet, a determinism re-render, and an alignment report (each beat's time, narration line and word; warnings for missing lines or words, beats under 0.5 s apart or after the end) | Needed for the storyboard's rough frames |
| 2026-10-17 | 6.5 | Library promotion covers scenes: `project:Name` in `projects/<slug>/scenes/` moves to `scenes/` (index `scenes/index.json`, thumbnail `scenes/thumbs/Name.jpg` from the frame at its second beat) after `check_scene` passes on an explainer that uses it; this project's explainer scenes switch to `workspace:Name`. Library entries carry `kind` and declared `beats`; thumbnails are served at `/library/thumb/<Name>?kind=scene`. The Library's Explainers tab lists built-in, library and project scenes (glyphs for the built-ins, thumbnails for library ones); clicking inserts one at the playhead; project scenes have Promote | Verified: RequestFlow promoted from demo-http, then used in another project with path /orders and port 8080 |
| 2026-10-17 | fix | The Studio header has a Brief link, and the "Choose a voice in the brief first" error offers "Open the brief": projects with a take always open in the Studio, so the brief (and its voice picker) was unreachable. The Brief's voice picker shows ElevenLabs' actual error when the stored key is rejected, instead of asking for a key | Raised after the Phase 6 test: voice-over failed with no way to set the voice; the stored key returned 401 |
| 2026-10-17 | fix | Default voice: the voice last chosen in any brief is remembered in the workspace (`.studio/settings.json`, git-ignored); voice-over uses a tutorial's own voice or that default, and new briefs start with it | The voice is per tutorial; picking one on a draft left the recorded tutorials without one |
| 2026-10-17 | fix | `VoicePlayer` seeks only when a line starts or playback (re)starts, then corrects drift over 0.3 s at most once a second (a jump over 1 s, e.g. scrubbing while playing, right away), and waits for metadata before seeking. It used to re-seek whenever `currentTime` looked 0.15 s off; WebKit's audio clock lags after a seek, so in the app it restarted the line every frame and nothing was heard (it played only while the window was hidden and frames stopped). Measured in Playwright WebKit: 12 seeks in 2 s before, 2 in 4 s after | Raised after the voice-over test: silent in the app, audible when switching Spaces |
| 2026-10-17 | fix | `VoicePlayer` no longer corrects small drift at all (each seek was an audible break in WebKit): it seeks when a line starts, when playback starts, and when the playhead jumps by more than 1 s; a line plays to its end instead of being stopped at its span's end (the audio starts ~0.35 s late, so stopping clipped the last words). WebKit: one seek per line, full line length | Raised: "the voice breaks every few seconds" |
| 2026-10-17 | 7.1 | The render host moved to `RenderHost` in `@studio/exporters/node` (`HeadlessStage` in the engine extends it); it launches Chromium with `--use-angle=metal --enable-gpu --enable-gpu-rasterization --ignore-gpu-blocklist`, reads the renderer via `WEBGL_debug_renderer_info`, and with `requireGpu` (export) throws `GpuUnavailableError` on SwiftShader/llvmpipe. No separate `/export.html`: the existing `#/render/<slug>` page takes `?export=1` and mounts `<Stage mode="export">` (the canvas stays on demand in both modes; each capture waits for its frame). The engine serves the built app (`apps/desktop/dist`, token-free for `/` and `/assets/*` only), and the host uses Vite on :1420 when it's running, else the engine (`STUDIO_UI_URL` overrides). `videosSettled()` now waits two animation frames before checking and treats a video without a `src` as not ready: the canvas commits in its own React root, so a cold first frame could be captured before the video plane had set its source. `diffFrames` (ffmpeg-decoded RGB) compares frames | Headless was SwiftShader before; now "ANGLE Metal Renderer: Apple M1 Pro". GPU export frames against Playwright WebKit stills of the same page: mean diff 0.02–0.6/255, 0.02–0.17% of pixels over 24 (text antialiasing), cold first frame included |
| 2026-10-17 | 7.2 | Export mode (`#/render/<slug>?export=1`): `FrameProvider` (`packages/stage/src/frameProvider.ts`) demuxes the take with mp4box.js (BSD-3) and decodes one GOP at a time with WebCodecs (software decode); `VideoPlane` puts the exact frame on a `VideoFrameTexture`, and `RecordingFrame`/`useRecordingFrame` draw exact frames too. Sample times apply the edit list (libx264 B-frames shift presentation by 2 frames; without it every frame was 2 early). The SPS's VUI colour description is passed as the decoder's `colorSpace` (`h264.ts`): our recordings are full range with only the SPS saying so, and Chromium's software decoder otherwise stretched them (#F8 greys came out white). The canvas uses `frameloop="never"` in export; `exportFrameReady(t)` (`exportDriver.ts`, not separate GSAP/clock steps: overlays and scenes are already pure functions of the stage time) waits until every canvas has committed at time t, the decodes are done and fonts and images are loaded, then `advance()`s once; a timeout fails the frame instead of capturing a stale one. Capture is CDP `Page.captureScreenshot` (`optimizeForSpeed`, clipped to the stage; `StageCapture` in `capture.ts`), via `RenderHost.frame()` and `renderFrames()` (stops at the first frame with an error). The host now rasterizes page layers on the CPU (`--disable-gpu-rasterization`; WebGL stays on Metal): GPU raster dithered a gradient pixel ±1 in about one run in four. Also fixed: overlays compiled in dev mode called `jsxDEV`, which React's production build leaves undefined, so they failed in the engine-served UI | Frames 0–300 byte-identical across 8 runs (and 320–800 through an explainer and its transitions across 8 runs); against the `<video>` preview path the mean difference is 0.003–0.06/255. ~45 ms per frame on recording, ~65 ms on explainers (the previous path took ~600 ms) |
| 2026-10-17 | 7.3 | Export pipeline in `@studio/exporters/node`: `FrameEncoder` pipes PNG frames into ffmpeg (`h264_videotoolbox`, 12M target, High, no B-frames so chunks concat cleanly, converted and tagged BT.709 limited range; libx264 when VideoToolbox is missing); `mixAudio` places each voice line sample-exactly (`adelay` in samples at 48 kHz), mixes, and normalises to −16 LUFS in two passes (measure, then linear loudnorm) into AAC; `exportVideo` splits the frames into ~4 chunks per worker (CPU cores / 2 workers, each its own export-mode GPU host) taken from a queue (frames differ in cost, equal shares left one worker finishing alone: 31 s → 24 s), mixes audio meanwhile, concats without re-encoding, muxes, and replaces `output/<slug>.mp4` only when complete. Engine: `Exporter` (one job per project) with `export.start/cancel/status`, `export.progress` events (throttled to 4/s) and `project.reveal` (Finder). There is no music in the timeline yet, so the mix is voice-only. The Studio header's Export button starts an export, shows progress with Cancel, then Reveal in Finder (the full Export screen is 7.6). No 2:41 reference with clap markers exists, so sync was checked on demo-http by comparing each voice line's onset in the MP4 with its timeline start plus the clip's own lead-in | demo-http (48.4 s, 1451 frames) exports in 24.4 s (2× real time); ffprobe: 1451 frames, 30 fps, H.264 High BT.709 tv, AAC 48 kHz, full decode clean, −16.0 LUFS integrated; voice onsets within 0.4 ms of their timeline times (±1 frame is 33 ms). VideoToolbox lands under the 12M target on mostly static screens (~3.5 Mb/s here). Cancel stops the workers and encoders and removes the work folder, leaving no processes behind |
| 2026-10-17 | 7.4 | Skipped. The canvas → `VideoEncoder` fast path applies only to ranges with no active DOM layer, and the stage never has one: the recording always carries its DOM frame shadow, cursor and captions, and explainer scenes are HTML/SVG animated with GSAP, which a canvas can't capture. Profiled instead (export host, per frame): render 13–21 ms, capture 33–53 ms; PNG encoding in `Page.captureScreenshot` is the bottleneck (gradient-heavy explainers compress slowest). JPEG q100 capture is ~35% faster but lossy; with export already at 2× real time, the lossless PNG path stays | Revisit if scenes gain a canvas-only mode, or if export speed becomes a problem (JPEG q100 capture, or a fourth worker per chunk queue) |
| 2026-10-17 | 7.5 | Export writes the written outputs after the video (phase `docs`, the last 4%): `captions.srt` and `captions.vtt` from the timeline's cues (or cues from the voice-over when there are none; overlaps trimmed, `-->` in text spelled `→`; `validateVtt` checks header, timestamps and order); `tutorial.md` with the brief's title and goal, links to the MP4 and captions, and per step its title, instruction and a still (`images/step-NN.jpg`, 1600 px); `script.spec.ts` with a README on re-recording. Stills are exact export-mode frames 0.3 s before the step's first click or typing, rendered with a temporary `core:Box` anchored to the step's target and without captions. Instructions: the agent rewrites the narration in one tool call (`save_doc_instructions`, asked by a `[Export · doc]` message), cached in `.studio/doc.json` by narration so it is asked again only for edited steps; if the agent is unavailable or silent for 3 minutes, the narration is used and the export notes it. `ExportState` gained `outputs` and `notes` | demo-http: all outputs written in 44 s (agent rewrite ~20 s, cached afterwards); both caption files parse in ffmpeg and pass `validateVtt`; the stills box the right target |
| 2026-10-17 | 7.6 | Export screen (`#/export/<slug>`, opened by the Studio's Export button, which shows "Exporting N%" while one runs): the frame being rendered (a 960 px JPEG of the newest frame via `export.frame`, ~2/s) with the scene at that frame and a frame counter; percentage, time left and speed (from this run's own frames), progress bar and sub-step chips (voice-over mix, frames, encode, mux, captions, Markdown doc, script); settings (resolution 720p/1080p/4K, frame rate 24/30/60), output checkboxes, and a specs box from `export.plan` (encoder, bitrate, size, frames, an upper size estimate, scenes); Cancel, Back to Studio, Start/Resume export, Export again, Reveal in Finder. Resume: a cancelled (or failed) export keeps its finished chunks under `output/.export` with a fingerprint (timeline, fps, resolution, and the overlay/scene files' mtimes); the next export with the same fingerprint reuses them, and the screen offers "Resume export". 720p renders 1080p frames and scales them in ffmpeg (lanczos); 4K renders the page at device scale 2 (the canvas follows `devicePixelRatio` in export mode, and the CDP clip scale matches) for native 3840×2160. `Segmented` gained `disabled` | Verified in the UI: start, cancel at 363 frames, resume (363 reused), done in 21 s, outputs and Reveal. ffprobe: 720p24 → 1280×720, 1161 frames; 4K30 → 3840×2160, 1451 frames (75 s for 48 s of video); 1080p30 as before |
| 2026-10-17 | fix | Voice-over sync in the preview: `VoicePlayer` keeps one preloaded <audio> per voiced line, cued while paused, and starts each line early by the measured start latency (play() to the `playing` event, ~0.2 s in WebKit); while a line plays, the audio is the master clock and the playhead follows it when they drift over 40 ms (at most every 250 ms), so the audio is never re-seeked except on a scrub; the playback rate applies to the audio. Before, each line loaded at its start (~0.35 s late) and drift was never corrected. Measured in Playwright WebKit: lines start within 10 ms of their time; after the first half second, audio and picture stay within ±20 ms | Raised: "the audio and visual doesn't sync properly" |
| 2026-10-21 | 7.7 | Voice-first recording, a new step: the final narration is written after the dry run (when the agent knows the UI), voiced before recording, and the recorder paces the take to it. Cues are words of the narration, not timestamps, so the agent never guesses times; they follow the narration's order. A cued click shortens its pointer move (to 150 ms at least) when its word is close, and pointer paths now run on the clock instead of fixed 16 ms sleeps. Line starts use the timing fit's rule (lead-in, or 0.6 s after the last action), so the fit finds nothing to change. The fit doesn't speed up paced takes (that would move clicks off their words). If voicing fails, the pipeline records without pacing and says so. Narration edited later in the Studio is fitted at step level as before; re-recording paces to the new narration only after the pipeline voices it again | Raised: "the video button clicks and audio not aligned properly". demo-http recorded in WSO2 Integrator with a hand-made pace: 3 cues landed 8–13 ms after their words, every step at least as long as its line |
| 2026-10-21 | 8.1 | `pnpm test:parity` and `pnpm test:recorder` documented in `docs/Testing.md`. Parity: the WebKit preview could draw the wrong video frame. Over 15 runs about a quarter failed, always the cold first frame (frame 0 where 0.6 s was asked for), plus an occasional session with no video at all. Fixed in `VideoPlane`: the `<video>` now sits in the page (invisible, 1 px), because WebKit didn't reliably refresh a detached video's frame for WebGL uploads after a seek. The texture is also marked for update on `seeked` and `loadeddata`, because three's `VideoTexture` otherwise waits for `requestVideoFrameCallback`, which WebKit doesn't fire for paused seeks. And `videosSettled()` waits for the canvas's root and for each video to reach the time it was asked for. The same bugs could leave the app's own preview on a stale frame. Recorder regression: `reference.e2e.test.ts` dry-runs the seeded demo-http in the pinned VS Code with the extension, and in the installed WSO2 Integrator app. `.gitignore` now ignores only `/workspace/`: the unanchored `workspace/` also hid `apps/engine/seed/workspace`, so the seed skills and reference tutorial had never been committed | 15 of 15 parity runs pass (mean differences 0.01–0.98/255); `pnpm test:recorder`: 3 of 3 |
| 2026-10-21 | 8.2 | The engine ships as a folder of app resources, not a single executable (Node SEA or `bun build --compile`). It needs real packages at runtime: Vite and esbuild compile overlays and scripts, TypeScript and ESLint check agent overlays, Playwright drives Chromium, and the agent SDK runs its native Claude binary (239 MB). So the bundle carries the Node runtime, the esbuild-bundled engine at the same depth as `apps/engine/src` (so its repo-relative paths still resolve), the seed, the built UI, package sources for the overlay type-check, and an npm-installed `node_modules` (no install scripts, legacy peer resolution, because npm 10's peer-set resolver crashes on this tree). The app is about 500 MB. Release builds start it with its own Node. Per-user state lives in `~/.tutorial-studio`: workspace, Chromium (downloaded on first use by the engine), VS Code, logs, sign-in profiles. Homebrew is added to the PATH for ffmpeg. The bundle resources are in a separate Tauri config, so `pnpm dev` doesn't copy them. Signing and notarization notes are in `docs/Packaging.md`. Also added: **signed-in product profiles**. Recordings used a new empty profile each time, so products that need an account started signed out. Brief → "Sign in to <product>" opens the product as an ordinary window on `~/.tutorial-studio/signin/<product>`; every launch after that starts from a fresh copy of it, without caches, logs or locks. A clean-account test can't be run from here: making an account needs admin rights, and faking HOME makes Electron apps ask for their Keychain items | The staged engine started with an empty home folder and downloaded Chromium on its own. The `.app` builds (497 MB) |
| 2026-10-21 | fix | UI cleanup. The Studio is one window high, with the timeline docked under the preview (resizable) and the side columns scrolling on their own. The left column was a stack of Steps, Annotations, Add overlay, Pipeline, Agent and Knowledge that pushed the timeline about 5,000 px down; it's now tabs, and "Add overlay" is gone (the Library adds at the playhead). Explainer storyboards moved to a review tab in the centre. Live is a screen of the main window (`#/live/<slug>`); the second window and its Tauri command are removed, and every header shows a Live chip while a run streams (`live.status`, sessions now carry the project). Header: Library/Settings no longer link to developer pages, "Developer pages" only shows in dev builds, and the engine chip is short. The Brief's action bar is docked, the storyboard's narration boxes fit their text, gate banners clamp long text, and Re-record records the project instead of linking to a developer page | Raised: "UI has bugs… I need to scroll looooong to the bottom and find the timeline". Checked in WebKit at 1440×960 and 1280×800 |
| 2026-10-21 | 8.3 | Settings screen (`#/settings`, the header's Settings icon) with four parts. **Accounts:** the ElevenLabs key (checked with ElevenLabs, kept in the Keychain by the engine); the Claude sign-in is checked only on request (`agent.signInStatus` runs the agent SDK's own `claude auth status` with the agent's environment), because it reads the login item. **Defaults for new tutorials:** voice, auto mode, and a cost limit per pipeline run; before each agent stage the pipeline compares the run's agent cost with the limit, waits at a help gate when it's over, and approving lets the run finish. **Workspace:** the packaged app saves the folder in `~/.tutorial-studio/app.json` and restarts. **Product registry:** `products.json` is now what the recorder launches (`configureProducts`); an entry's `app` or `extensions` sets its launch, and entries without them keep the built-in launch, so existing files that list WSO2 Integrator as an extension don't change how it records. Saves keep unknown fields and are committed. A Get started checklist (`setup.status`: Claude sign-in, ElevenLabs key, workspace, ffmpeg, product app, Chromium, first recording, each with its fix) is in Settings, and on Projects while anything is still missing. `STUDIO_NO_KEYCHAIN=1` and `STUDIO_SECRETS_FILE` keep test engines out of the Keychain | Checked in WebKit against an engine with the Keychain switched off |
| 2026-10-21 | 7.7 | Narration review gate (on by default; "Before voice-over" in the brief's review gates). After the narrate stage the pipeline waits with the final script on the Storyboard screen. The lines can be edited in place (`editPlan` now works at this gate too). Approve, and if lines were edited, the agent first re-matches the script's cues to the new wording (narration unchanged), then the voice-over runs. Feedback sends the agent a revision request (narration and cues), and the gate opens again. A gate restored after a restart doesn't narrate again; on approval it has every step's cues checked, because the edits made before the restart aren't known | Raised: "Before voice over show the script to confirm and allow to modify or tune (with agent)" |
| 2026-10-21 | 7.7 | Narration is written only after the research. The plan stage first researches, with `inspect_ui`, every part of the task the product skill doesn't cover, and records it in the skill. It then plans steps and on-screen actions with empty narration. The script stage researches any step still not covered before scripting it. The narrate stage (after a passing dry run) writes each step's narration from what it saw, keeping only wording the user typed into the storyboard. Without voice-first pacing, post-production writes it from the take. The storyboard estimates timing from the actions until there is narration, and the seed tutorial-authoring workflow follows the same order | Raised: "The narration should be written only after the agent does the research for all the steps" |
| 2026-10-21 | 10.1 | The pipeline is now: research and plan → (optional plan review, off by default) → script → dry run ↔ repair → narrate → **storyboard review** (the narration gate, with each step's dry-run still from `.studio/shots`) → voice-over → **align** → dry run (cues) → record → post → retro. Align is an agent stage that gets each line's length and ElevenLabs' word timings (`word@seconds`) and fits the script to them (cue words, holds, waiting for slow screens) without touching the approved narration. A recording whose cues miss their words by more than 150 ms is recorded again, once; both takes' cue reports stay in the stage summary. Existing briefs keep the gates they were saved with | Built from the user's flow: "research → write script → dry runs … → narration (storyboard review) → voice-over → script aligned with the voice → record → post → retro" |
| 2026-10-21 | 10.2 | Pronunciations are in the workspace's `pronunciations.json` (term → spoken form; new workspaces start with `WSO2` → `W S O two`), edited in Settings. Our own replacement rather than ElevenLabs pronunciation dictionaries: it works with every model and request, and the word timings can be mapped back onto the written words. Only the requests get the spoken text (line and neighbours); `writtenWords` gives each written word the time span of the spoken words that say it, so cues, captions and the pace keep the written form. Text without a match is sent exactly as before, so cached audio still matches | Unit-tested: terms (also multi-word and with punctuation) become spoken forms, timings map back onto the written words, and both the pace and the voice-over send the spoken text |
| 2026-10-21 | 10.3 | Takes are recorded in a fixed 1440×810 window at device scale 2, giving 2880×1620 frames, instead of full screen at the screen's shape (2268×1472 here, letterboxed in 16:9). That fits a 1512-point laptop screen and stays sharp at 1080p and under 1.5× zooms. The window stays on top with background throttling off, because macOS stops painting windows it sees as covered. Also fixed: copying a saved sign-in profile failed on the IPC socket a running VS Code leaves in it (`*.sock`); the copy now takes only folders and regular files | demo-http recorded at 2880×1620, 30 fps; cues 10–37 ms after their words |
| 2026-10-21 | 10.4 | Camera hygiene (`packages/recorder/src/camera.ts`). Notification toasts are hidden during every run, by a style the recorder adds; `tut.showToasts()` and `tut.hideToasts()` are for steps about a notification. A product can hide more with `products.json` → `hide: { workbench: [...], webview: [...] }`, added to the workbench and to each webview as it loads. At the end of every step the recorder looks for an open dialog, quick pick, menu or visible notification, and the dry-run and record summaries list them (`left on screen at step end: s2: quick pick`). WSO2 Integrator's Copilot button isn't hidden by default: the same button is the Copilot logo on the integration overview, which is real product UI | demo-http dry run in the 2× window: 5 steps, nothing left on screen, a still per step. Camera behaviour unit-tested in Chromium |
| 2026-10-21 | 10.5 | Final QA is a pipeline stage (`qa`, between post-production and the retrospective) with a `check_video` tool. It reports what it can find from the timeline and the take: voice running into the next step, narrated steps without a voice line, clicks more than 150 ms off their words, things left on screen, captions over 2 lines or 42 characters or shown for under 0.8 s, and overlays that fail to render. It also returns contact sheets of composited frames at the start and end of every step and at every click and key press. The agent looks at each frame (an overlay over the target, captions over the UI, error dialogs, unmasked paths, zooms that cut off their target), fixes what timeline patches can, runs it again, and its summary is the QA report; anything needing a new take or a script change is left for the user | On the scratch demo-http take: 23 frames in 2 sheets, and the sheets show a label overlay over the form being filled in step s3, the kind of problem the stage is for. Unit test: overlap, late click, leftovers and both caption problems found; one frame per step start, end and input |
| 2026-10-23 | fix | Smooth zooms. Sampled at 60 fps, a 2-minute take's camera path had 51 one-frame jumps in speed, in the preview and the export alike. Three causes: (1) each zoom eased to its target, then the hold's 3% push-in started from a value measured from the shot's start, a 1–1.5% pop; the ease-in now blends towards the drifting hold, and the ease-out starts from it. (2) The camera was clamped to the video every frame; with the framed margin, the clamp switched from centring to edge limits around ×1.1, a 400–900 px/s change in pan speed in one frame. Only the shots' own states are clamped now; the pivot path between a clamped shot and rest stays inside the stage. (3) `blendCamera` switched between its pan and pivot formulas at a zoom ratio of 0.02, which a glide between two drifting holds crosses; the two now cross-fade between 0.01 and 0.05. Result: no jumps. The Studio also stopped re-rendering everything on every frame: `usePlayerController` holds the player without following the time, `usePlayerValue` follows one derived value (the current step changes a few times per video), and `<Timed>` re-renders only the stage, annotations, transport, the timeline's playhead and timecode, and the voice player | Raised: "Zoom is not smooth. It feels laggy." `camera.test.ts` fails on the old path and passes on the new one. Playback in WebKit: worst frame 104 ms → 20–90 ms, slow frames 7 → 0–5 in 6 s |
| 2026-10-23 | feature | Explainer looks. Three polished built-in scenes, first shown to the user as an animation to pick from (they chose all three): `core:BlueprintFlow` (stops drawn on a grid, a glowing request runs along the wires while the request builds from each stop's part), `core:LayeredPanels` (one panel per stop stacked in depth, lifted as the request reaches it, with a rail of stops) and `core:CodeTrace` (code types out, then each step lights its lines and its part of the request). The flow looks share `FlowProps` with `DiagramFlow` (plus `part`, `request`, `reply`) and CodeTrace extends `CodeWalkthrough`'s props, so the Studio's explainer inspector has a Look picker that only swaps the component (one undoable patch). A closing `reply` lands on the beat after the last step (`afterSteps`). The explainer skill tells the agent to fill every look's props and default to Blueprint and Trace | The user wanted more polished explainers and to choose the look per explainer |
| 2026-10-23 | change | The Classic explainers are gone: `core:DiagramFlow` and `core:CodeWalkthrough` were removed. Timelines that use them open with `core:BlueprintFlow` and `core:CodeTrace` (`REPLACED_SCENES`, applied when a scene is parsed), whose props are a superset, so existing content carries over. The Look picker now offers Blueprint and Panels for flows; CodeTrace has no alternative look | The user asked to remove the older looks |
| 2026-10-23 | feature | Concept and architecture looks, picked from an animation the user reviewed: `core:CardDeck` (cards dealt from a stack, one flipping face up per beat) and `core:TermSpotlight` (one big term at a time, earlier ones tucked into an index strip) share `ConceptProps`; `core:BlueprintDive` (a map on a grid; the camera dives into each box in focus and it opens to show its `inner` parts) and `core:DepthLayers` (stacked tilted layers, each turning face-on on its beat) share `ArchitectureProps` (adds `inner` and `links`). Both pairs are in the Look picker. `core:ConceptCards` and `core:ArchitectureZoom` are removed; old timelines open with CardDeck and BlueprintDive (`REPLACED_SCENES`). The agent's placeholder explainer is a CardDeck. A shared `span()` treats a moment that never comes as 0, after an infinite time leaked NaN into styles (caught by checking rendered frames; a test now fails on NaN in any frame) | The user wanted polished concept and architecture explainers and asked for all four looks |
| 2026-10-23 | fix | Picture and voice stay together. In the math-tutor project three steps ran 26–268 s past their lines in silence (s6: 289 s of video for a 21 s line): paced takes were never sped up, other takes only to 1.5×, and nothing checked a step's action time against its line. Now: (1) a passing dry run saves each step's estimated recorded length (`.studio/timing.json`: measured product time plus the pointer, typing, pause and hold pacing a dry run skips) and its product waits; `run_script` returns them, and the narrate and align stages size lines from them (talk through a wait or end the line before it; a repeated flow is narrated once and summed up). (2) The timing fit keeps a line's voiced part and 1 s more as recorded (a paced take's clicks stay on their words), then fast-forwards the rest: product waits to about 0.8 s (up to 16×), unnarrated action at 2–4×, with a `core:FastForward` badge from the automatic overlays; the preview plays the video at the segment's speed instead of seeking. (3) `check_video` flags more than 3 s of silence after a line and more than 12 s of fast-forward. On the math-tutor project the fit alone takes the video from 9:21 to 4:42 | The user saw the voice finish while the picture ran on for a long time |
| 2026-10-23 | feature | Reliable runs for new tutorials. (1) Run safety: a run cut off mid-stage is closed as "Interrupted" and can be resumed from that stage (`pipeline.resume`, a Resume button in the Pipeline panel; a repair resumes from its dry run). Under the dev watcher a code change sends SIGTERM and kills the engine 5 s later, so the engine marks running pipelines (`resumeOnStart`) and the reloaded engine resumes them by itself; a normal quit never restarts work on its own. The earlier lost voice-over was a dev reload during a run, not terminal input. (2) Length budget: after the first passing dry run, an estimate more than a quarter (and 30 s) over the brief's length sends the script back to the agent once to shorten it before narration. Scripts can now `export const setup`, run after the product loads and before the take starts (at dry-run speed, same page objects), so extra items and repeated rounds happen off camera. (3) The narration review shows each step's time on camera from the dry run next to its line's length, with a note when they differ by more than a quarter (fast-forwarded after the line, or the screen holding still); the timing schema moved to core (`project.timing`) | The user asked what makes any new tutorial come out right; these were the top three gaps |
| 2026-10-23 | feature | (4) Late cues are fixed, not re-rolled: a paced take with actions after their words goes back to the agent once (`[Pipeline · align, late cues]`) with each late cue, how late, and what came before it (`lateCues`). It moves the cue to a word spoken after a slow screen is ready, or lengthens the line (new narration is voiced and aligned again); then the script is dry-run and recorded again. Before, the take was simply recorded again, which lands a cue on an early word late every time. (5) Recordings check the dry-run estimate: steps whose action outlasted their line (the only ones that show real action time in a paced take) are compared with the estimate; the recording's summary says how far off it was, and the ratios feed a per-workspace calibration (`.studio/timing-calibration.json`, median of the last 40, kept within 0.7–1.6, used from 3 samples) that scales later estimates | Items 4 and 5 of the reliability list |
| 2026-10-23 | feature | Feedback while the pipeline runs (first two parts of the proposal). A project bar on Brief, Storyboard, Live and Studio: the project's name, links between its screens (an orange dot on the one that needs the user), what the pipeline is doing, Resume for a stopped run, and at a gate an orange banner with the request and a button to the screen that answers it. The Studio header's Brief button went (the bar has it). Live: a `pipeline.progress` event reports the voice-over line by line (voicing, then length and whether it was cached), shown in the Live view while nothing records, with a Play button per line; it stays up while the agent aligns to the lines. Recording shows each cued action under its step as it lands ("✓ Create 12 ms", "✗ Run +2.5 s") | The user asked for visible feedback at every stage and an easy way between Live and the Storyboard |
| 2026-10-23 | feature | Click and typing sounds. `sfxCues` turns the take's events into output-time cues: a click per click, a key sound per key press and per typed character (at the recorder's 14 characters a second); cut moments make none and typing inside a fast-forward is left out. The sounds are synthesised in code (`synthSfx`: a mouse press and quieter release of high-passed noise with a short tone; a softer low-passed key tick over a low thump; four seeded variants), so there are no audio assets to license and preview and export sound the same. The Studio plays them with Web Audio a few seconds ahead of the playhead (rescheduled on seek, pause or speed change); the export renders them to one WAV mixed under the voice, and skips loudness normalisation when there is no voice. `Timeline.sfx` {enabled, volume 0.5} with a Sounds on/off toggle beside Captions | The user asked for click and typing sound effects |
| 2026-10-23 | change | Click sounds only: typing and key-press sounds are removed (`sfxCues` makes one cue per mouse click; the key sound and typing-pace ticks are gone). The toggle reads "Click sounds on/off" | The user asked to keep only the click sound |
| 2026-10-23 | fix | Cheaper failures. The math-tutor run took about 3 hours ($3 of agent time, most of the rest dry runs at 5.6 min each): a dry run the user stopped was sent to repair three times ("nothing to repair"); a passing dry run reset the repair count, so a recording failing at s5 cycled record → repair → dry run → record; and code edits in dev reloaded the engine 28 times in 50 s, each auto-resume restarting the recording. Now: the repair limit is a setting (`maxRepairs`, 0–5, default 1, read live); on its last repair the agent is told not to guess but to stop with what it tried, what it thinks is wrong and one question; the help gate shows the failure, the agent's words and the failure screenshot, and a suggestion goes back to the agent ("Send suggestion"). A run the user stopped asks Try again or what to change, never repairs. The repair count resets only when a take is recorded. A stage auto-resumes after a reload at most once in 2 minutes | The user found runs too costly and asked for a configurable repair count that asks them for help |
| 2026-10-23 | fix | Live keeps its state across screens: it is mounted from app start and only hidden elsewhere (its log, frames, steps and stage progress lived in the component and were lost on every switch); it also follows a run before it is first opened. The pipeline stepper (Studio, Live, Storyboard) has an icon per stage (new line icons in `@studio/ui`) with a done or failed badge, and each stage's summary is collapsed until its row is opened (`Stepper collapsible`) | The user asked for collapsed steps with icons, and found Live lost what it showed when switching screens |
| 2026-10-23 | feature | Cheaper repairs and off-camera planning. `run_script` takes `until` (stop after a step: `stopAfter` in tut ends the run there, passed, without saving timings or stills) and a `rehearse` mode (recording pace, no video), so a repair checks its fix up to the failing step only, and a step that fails only while recording is checked at that pace. The repair instruction says so and asks for steps to wait for their screen first. The plan stage shows a repeated slow flow once and marks the rest as off-camera setup; the script stage puts that in `export const setup` | In math-tutor-agent a flaky three-tool flow on camera failed in s6 and surfaced 120 s later in s8, and one repair spent 24 minutes on full dry runs |
| 2026-10-23 | feature | A faster flow. In math-tutor the agent's turns took 31.6 min, of which 23 were product runs it started itself (run_script, inspect_ui) and 8.5 the model; the pipeline's own dry runs took 30 min. Now: (1) the script stage doesn't dry-run (the pipeline does straight after); (2) the cue-check dry run after the voice-over is skipped when the script differs from the last one that passed a full dry run only in cues and holds (`normalizeScript`, saved as `.studio/dry-script.txt`) and every cue is a word of its voiced line in order (`cueProblems`, the recorder's own rule): about 5–6 min per run; (3) per-stage models (`agentModel` setting, default balanced: Opus 5.5 for plan and repair, Sonnet 5.5 for script, narration, align, post-production, QA and retro; `setModel` on the running session) | The user wants the whole flow to take very little time |
| 2026-10-23 | feature | The rest of the feedback proposal. Progress rows can carry a picture (`ProgressItem.image`, cache-busted by `PipelineProgress.version`). Repair: a failed run's screenshot is kept (`.studio/shots/failure.png`) and Live shows a card with the step, the error, the screenshot and "attempt N of M". Narration: each line on Live shows its step's end screen from the last passing dry run. Align: the stage summary says what the agent changed (`scriptOutline`: each step's cues and holds before and after, e.g. "s2 cues Create → service; s2 holds +1.2 s"); a list on Live would vanish as the dry run starts. QA: `check_video`'s issues and contact sheets go to Live as the agent gets them (sheets saved under `.studio/qa/`). Post-production and the progress list already landed | Finishing the feedback UI the user asked for |
| 2026-10-21 | fix | Voice-over model: Eleven v4 (`eleven_v4`, released 2026-09-28) instead of Multilingual v2. Checked against the with-timestamps endpoint: character alignment and `previous_text`/`next_text` work. v4 has no style or speed controls, so it gets only stability and similarity | Raised: "voice sounds too robotic" |
| 2026-10-17 | fix | Captions can be turned off: `Timeline.showCaptions` (default true), toggled from the Studio's play bar ("Captions on/off", undoable). When off, the Captions overlay isn't drawn in the preview or burned into the export; the cues stay, and SRT/VTT are still exported. A timeline flag rather than deleting the overlay, because rebuilding the auto overlays would add it back | Raised: "allow to toggle off captions" |
| 2026-10-24 | feature | Dark mode for the app only, in the "Navy, sharper" palette the user picked from five options (the first navy try was hard to read; Slate was tried next). Settings → Appearance picks System (default, follows macOS), Light or Dark; saved per Mac in localStorage (`studio.theme`), synced across windows, and applied as `data-theme` on `<html>` plus the native title bar (`setTheme`, permission `core:window:allow-set-theme`). `@studio/ui` keeps the token names and redefines the colour tokens under `[data-theme='dark']`; navy-filled states invert. New constant tokens `--ui-on-fill` (white text on orange/steel fills) and `--ui-fill-dark`. The video never changes: the Stage surface is `data-theme="light"`, the `#/render` route never applies the theme, and overlays and scenes use their own theme constants | Raised: "Add dark mode to the UI only. Not to the video" |
| 2026-10-24 | feature | Studio preview: the V/P/R/T/Z/B tool rail folds away behind a ‹ button and comes back with › (the keys still work; remembered per Mac as `studio.tools`). Full screen from the play bar's button or F: the preview and its play bar cover the window and the window goes full screen (`setFullscreen`, permission `core:window:allow-set-fullscreen`; the Fullscreen API in a browser). Esc, the button or leaving full screen another way exits | Raised: "Allow toggle hiding V P R T ... short cuts in the video with < and > buttons; allow to put video in full screen" |
| 2026-10-24 | feature | Seek in the Studio preview: the progress line under the video is a seek bar (`studio/SeekBar.tsx`). Click or drag to seek (playback pauses while dragging and resumes after), hover shows the time, and with focus ←/→ move 1 s (Shift 5 s), Home/End jump to the ends. Step ticks stay on it | Raised: "Allow seek in video player" |
| 2026-10-24 | fix | Speed segments go up to 16× (was 4×). The timing fit plays product waits up to `MAX_WAIT_SPEED` (16×) and the preview and export already follow that, but the schema capped `rate` at 4, so any fit with a long wait was rejected as a whole: no holds, no fast-forward, no rebuilt overlays (math-tutor stayed at 1× throughout). A test now checks a fitted timeline with a wait past 4× still validates | Raised: "4x speed up doesn't work, why?" and the "rate: Too big: expected number to be <=4" error |
| 2026-10-24 | feature | Manual editing, part 1: recording pieces. Pieces on the Scenes lane are buttons; selecting one opens a piece inspector (speed 0.25–16× with presets, freeze at the playhead, freeze length, remove off camera, back to automatic). Cuts between pieces show a ✂ mark that restores them. Edits go through `timeline.editPiece` (engine), which applies `editPiece` from `@studio/core`, then remaps overlays, captions and annotations and rebuilds automatic overlays like the fit does (shared `saveTiming`). Edited pieces carry `manual: true` and `fitTiming` keeps them as they are (they count toward their step's time; automatic ranges split at hand-made freezes). Delete removes the selected piece, Esc deselects | Raised: manual editing tools the agent can also use; step 1 of 3 (voice lines and agent tools next) |
| 2026-10-24 | feature | Manual editing, part 2: voice lines by hand. "+ Voice line" in the timeline toolbar writes a line that is voiced (project voice and pronunciations) and placed at the playhead under the step or explainer showing there (`vo.addLine`). Lines on the Voice-over lane can be selected (edit text and voice again, move to the playhead, delete: `vo.editLine`, `vo.removeLine`) and dragged along the lane. Edited or added lines carry `manual: true`: generating the voice-over again keeps them, and the timing fit keeps their start. A step can have several lines; the fit sizes it to its last line, so footage under a hand-written line plays at normal speed. Captions are rebuilt after each change | Raised: insert voice-over from a script written by hand; step 2 of 3 |
| 2026-10-24 | feature | Manual editing, part 3: agent tools. `edit_recording(from, to, action: speed|normal|remove|auto, rate?)`, `freeze_frame(at, seconds)`, `restore_cut(at)`, `add_voice_line(text, at)`, `edit_voice_line(id, text?, at?)`, `remove_voice_line(id)`, all in output seconds (core `splitPieceAt`, `editRange`, `pieceAt`; engine `RecordingEdits`). `get_timeline` now lists `pieces`, `cuts` and `voiceLines` with ids. The tutorial-authoring skill (workspace and seed) says when to use them: on the user's request or for unnarrated stretches, not for routine timing, and never undoing the user's manual edits | Raised: the editing tools should also be usable by the agent when the user asks; step 3 of 3 |
| 2026-10-24 | feature | Overlapping voice lines are flagged: red on the Voice-over lane, a warning in the voice line panel naming the other line, and `playsOver` on each line in `get_timeline` (core `voiceOverlaps`, 0.05 s tolerance) | Raised: "add all" (overlap warning, 1 of 5) |
| 2026-10-24 | feature | Piece edges can be dragged on the Scenes lane to trim or extend a piece in the take, snapping to clicks, key presses, typing and step starts (8 px); the piece panel has "Starts at / Ends at" fields for the keyboard. New `trim` edit in core: it can't overlap the neighbouring pieces or run past the take's end, and marks the piece manual. Trim and line-move errors show in the Studio's status line | Raised: "add all" (drag piece edges, 2 of 5) |
| 2026-10-24 | feature | A "skipped" badge at cuts: new `core:Skip` overlay (pure function of time, fades in and out), added by the automatic overlays for 1.6 s where the recording jumps after a cut of 1 s or more, showing how many seconds were cut. It starts where the next recorded piece starts, after any freeze in between. Like the fast-forward badge, it is rebuilt with the automatic overlays after every timing change | Raised: "add all" (cut badge, 3 of 5) |
| 2026-10-24 | feature | "Loop this piece" in the piece panel: playback starts at the selected piece and jumps back to its start when it reaches the end (or leaves it), until turned off or the piece is deselected | Raised: "add all" (loop playback, 4 of 5) |
| 2026-10-24 | fix | A failed timing fit is reported, not lost: `vo.generate` keeps the saved lines and returns `fitError` instead of throwing. The pipeline marks "Voice-over and timing fit" failed on Live with "the lines are saved, but the timing fit failed, so picture and voice are out of sync: …"; the agent's `generate_voiceover` returns an error telling it not to report the voice-over as done; Regenerate VO in the Studio shows the same message | Raised: "add all" (failed fit on Live, 5 of 5); math-tutor's fit failed silently and the agent called the voice-over done |
| 2026-10-24 | feature | Post-production fills silent stretches. After the voice-over and fit, the engine lists every stretch of 2 s or more with no voice (core `findSilences`: step, speed, freezes, hand edits, the clicks and typing shown with output times, hints `idle` and `repeats`). If there are any, the agent gets a "[Pipeline · silent stretches]" turn and decides for each, like an editor: narrate it (`add_voice_line` at the first action), speed it up (`edit_recording`), take it off camera, or leave it; then `fit_timing` and `find_silences` again, two rounds at most. Live shows it as "Silent stretches (narrate, speed up or cut)" with how many were handled and what is left. New agent tools `find_silences` and `fit_timing`; QA and the tutorial-authoring skill point to them | Raised: let the agent edit with the new tools so there are no silent stretches and the voice follows the actions; "agent should intelligently decide" |
| 2026-10-24 | fix | After a take is recorded, the Storyboard shows each step's narration from the timeline (falling back to the plan), read-only with a pointer to the Studio. Without a voice at recording time the pipeline skips the narration stage and the post-production agent writes narration straight onto the timeline's steps, so the plan's narration stayed empty and the Storyboard showed nothing | Raised: "why the narration not shown in storyboard?" (creating-an-ai-agent) |
| 2026-10-24 | feature | In-app user guide at `#/guide` (Guide icon in the header): setup, the pipeline screens, the Studio and every editing tool, the agent, export and shortcuts, with screenshots bundled in `routes/guide/shots/`. Sections open from `#/guide?s=<id>`; the timeline toolbar links "How editing works", and the brief's voice field links "Why it matters". The brief's voice hint now says why to choose a voice first, and its key links go to Settings instead of the developer Voice page | Raised: user docs with pictures, linked from the app (reviewed first as an artifact) |
| 2026-10-24 | feature | The guide's "How it's built" section (for the curious): a three-column diagram of the app, the engine and the outside services over the workspace; an SVG of the agent loop (stage in, think / call a studio tool / read the result until done, and what each tool group touches); an SVG of the pipeline with its loops (revise at the gates, repair, silent-stretch polish, QA, and the learning loop from the retrospective to the next plan); the stage table; and a "Built with" list of the stack by package. Diagrams are inline SVG coloured from the theme tokens | Raised: an architecture explainer with the agent's loops, for developers curious how it is built |
| 2026-10-24 | feature | `pnpm dmg` (`scripts/build-dmg.mjs`) builds the .app and a .dmg: checks the tools, builds the UI, stages the engine, runs `tauri build --bundles app,dmg`. Ad-hoc signed by default with macOS 11 as the minimum (`tauri.bundle.conf.json`), so it runs on other Macs of the same architecture after Open Anyway; with `APPLE_SIGNING_IDENTITY` it also signs every executable in the engine folder with the hardened runtime (`engine.entitlements`) for notarization. Checked: no links or paths outside the bundle, and the bundled engine starts from a copied app with a bare environment, seeds a workspace and runs its setup checks. New README with requirements, dev modes, file locations, checks, building, signing and troubleshooting | Raised: a script to build a DMG that works on other machines, and a README |
| 2026-10-24 | change | Claude Code is no longer shipped: the packaging drops the agent SDK's native binary (DMG 180 → 77 MB) and the agent runs the Claude Code the user installed (Settings path, else the PATH, `~/.local/bin`, `~/.claude/local`, Homebrew, `/usr/local/bin`; `claudeCode.ts`). Without one a session fails with install instructions, and the setup checklist has a "Claude Code installed" item. Settings → Agent model gains "Custom models": a model id or alias for research/planning/repairs and one for the rest (`customModels`) | Raised: "don't bundle claude, users install it"; "allow to configure model in the settings" |
| 2026-11-02 | 11 | Added Phase 11, tutorial series, from UI mockups reviewed first (https://claude.ai/artifact/NBeVxk4EYarK3ZfxbJM54s). Parts are made one at a time, not as an autopilot queue. Each part starts from an earlier part's finished project (by default the previous one) or from a clean project. The part number goes on the existing TitleCard as a new `eyebrow`, and the series name in its `subtitle`. 11.6 makes "Designed by the agent" the default for explainers, in single tutorials as well as series | Raised: "allow generating a tutorial series"; "Part 3 of 5 can go above the main title"; "dynamic explainer slides… agent comes up with it and code it"; "keep designed as default" |
| 2026-11-02 | 11.6 | Explainers have three modes in the brief: None, Built-in looks, and Designed by the agent (the default). Briefs saved with the old checkbox still load: true reads as designed, false as none. In designed mode an explainer is always a new scene file, with built-ins only as parts inside it. The instructions say this themselves, because existing workspaces keep their copy of the explainer-authoring skill. The seed skill and this repo's workspace both have the new "Designed scenes" section. Series scenes live in `series/<slug>/scenes/` (id `series:<Name>`), are listed for every part, and are copied, not moved, when saved to the library | Raised: "dynamic explainer slides… agent comes up with it and code it"; a first real run picked a built-in until the wording required a new file |
| 2026-11-02 | 11.6 | Explainer edits that change a scene's length now move what follows it and rebuild the automatic overlays (`editScene`, through `sceneEdit`). Before, later overlays stayed where they were. The end card sits on the last recorded piece, never over an explainer | Found in the UI test: the end card showed over a recap explainer whose narration had made it longer |
| 2026-11-02 | note | `check_scene` contact sheets and `videoCheck` use ffmpeg's `drawtext`, which this Mac's ffmpeg build lacks. That's why its two `videoCheck` tests fail, and on this machine an explainer review shows "No frame yet". Installing an ffmpeg built with libfreetype fixes both. It isn't caused by Phase 11 | Seen in every test run of the phase |
| 2026-11-02 | feature | Context with the title: "+ Add context" under the Projects prompt opens an optional field (up to 4000 characters) for both modes. A single tutorial saves it as the brief's "Notes for the agent" (rendered into Constraints in CLAUDE.md). A series saves it as its notes, which the outline agent reads and every part's Series section carries (`series.create` takes `notes`). Both can be edited later in the same places | Raised: "Allow to add context, with the title, for series and normal project" |
| 2026-11-03 | fix | The series outline agent follows the user: the topic, notes and revision feedback are instructions (exact part count, titles and order; 3 to 8 parts only when unsaid). With parts on the outline, planning keeps them: the agent sees each part's id, changes only what is asked (or only fills gaps when there's no feedback), and `save_series_plan` takes an `id` per part so kept parts keep their id and start (a start from a dropped or later part goes back to the previous part). The agent's notes go below the user's after a `--- Shared across the parts (from the agent) ---` line and never replace them; the agent names the series only in its first outline. Outlines hold up to 20 parts (was 12, which made it merge topics) | Raised: the agent ignored a requested number of parts and titles, and a revision replaced parts added by hand |
| 2026-11-03 | change | No length cap on context: the Projects context, the brief's notes, the series notes (and the agent's notes added to them) and outline/gate revision feedback have no 4000-character limit. "+ Add .md files" (`routes/ContextFiles.tsx`) next to the Projects context, the brief's Notes for the agent and the series notes reads Markdown or text files in the window and adds their text to the field, one file after another | Raised: "why put a cap on context? allow to upload md files no context cap" |
| 2026-11-05 | 12.1 | Added Phase 12, feed mode. The user demonstrates the tutorial and a draft script is generated from it, skipping research. Targets are named on mousedown, in the page, because menus and quick picks act and disappear before a click or a probe from Node could see them. Locator uniqueness is counted with an approximation of Playwright's role and name rules; the dry run and the 12.2 agent pass catch where they differ. The agent splits the steps after capture rather than the user marking them while recording. The capture window is not kept on top, so the user can come back to Studio to finish | Raised: "recording and exploring takes more time… feed the clicks so it generates the Playwright script"; chose codegen plus an agent tidy pass, with the agent splitting the steps |
| 2026-11-05 | 12.2 | Feed mode is stored on the run (`PipelineState.entry`), not read from the brief each time. A resumed run, or a storyboard revision, stays in feed mode and doesn't research, even if the brief changes meanwhile; this was planned for 12.3. The engine copies the draft into `script.spec.ts` before the stage, unless the agent has written it since, and the agent rewrites that file in place. `from_capture` runs on the writing model (Sonnet by default), not the deep one: it splits and tidies, it doesn't research. The capture locators were reworked after the first real demo in the WSO2 webviews: CSS paths stopped at shadow roots and left out generated classes, stable ids ranked high, a web component counted once, and positions used when nothing else is unique | Raised: the first UI test showed icon buttons sharing one wrong "unique" locator |
| 2026-11-05 | 12.4 | Feed mode captures every interaction, not only clicks, and the agent cleans up. Pointer movement isn't stored as a stream: a hover is recorded only when the pointer rests (0.7 s) on something with a locator, and a scroll once per gesture, so the list stays readable. Drags and double-clicks are turned into actions from the click before them, because the target has to be named on mousedown. Marked shots come from the screencast frame that arrived before the action, since a screenshot taken at that moment already shows the click's effect. They are drawn with ffmpeg's `drawbox` (this Mac's ffmpeg has it, though not `drawtext`), so there are no labels on the image; the id is in the file name | Raised: "are we attaching screenshots with pointers?"; "capture all screen interaction… later agent can clean up" |
| 2026-11-05 | 12.5 | The capture is tested in headless Chromium, not in the product: launching the product from tests could touch the macOS Keychain, and a page with nested iframes reproduces what matters (trusted input, frame depth, webview offsets, the screencast). The end-to-end check of 12.3 (demo to exported video) stays with a manual run in the app | Raised: "complete the feature" |
| 2026-11-06 | feature | Late cues can be fixed in the edit instead of recorded again. `planCueFixes` (`apps/engine/src/cueFix.ts`) brings each action of a paced take that landed after its word onto it by speeding up the event-free stretches since the previous action in its step (at most 4×), then freezes before the next action so that one stays on its word. `fitTiming` applies these inside the voiced part (only within one untouched piece of recording, so cuts and hand edits win) and adds the time saved to the voiced length. After a paced recording with late cues, the pipeline stops at a `cues` gate (stage `align`, so a decision restored after a restart continues from there) that lists each late action and what the edit does with it: **Fix in the edit** (carry on to post-production), **Record again** (the existing align → dry run → record, once) or notes for the agent (record again with them). "Don't ask again for this project" saves the choice as `gates.lateCues` (`ask`/`edit`/`retake`). A second take that is still late is fixed in the edit. Gates can now carry `choices` (`pipeline.approve` takes `choice` and `remember`) and `cues` | Raised: "instead of re recording can't we voice align in post production? using freeze and speed up, cut etc", and to ask the question while the pipeline runs rather than in the brief |
| 2026-11-18 | 13 | Added Phase 13, a UI redesign from the UX review (`docs/ux-review/index.html`) and prototype v2 (`docs/ux-review/prototype-v2.html`). The app chrome moves from the WSO2 Slides look to a neutral, TUFFUI-style theme (borderless layered surfaces, pill buttons, blue accent); the video keeps the WSO2 look. Brief, Storyboard and Live become one Making screen; the Studio is organised by step with a Fix this moment sheet and an always-visible agent dock | Raised: "we don't have to follow the wso2 design theme for the UI of the tutorial maker. But the video should follow those theme"; "do the proper implementation of UI end to end in a separate branch" |
| 2026-11-18 | 13.4 | Making (`#/making/<slug>`, `apps/desktop/src/routes/making/`) is one screen for a run: a status bar with the 13 engine stages folded into Planning, Check the steps (only when that gate is on), Testing the steps, Check the script, Recording and Finishing; the live view; "What it did", built from the stage history (tool calls, cost and session under each line), permission answers and your requests; amber cards for permissions, the script and steps checks (editing the plan in place), late cues, help and knowledge gates; failure with Try this step again / Change the brief and start over; a done card. "About N min left" adds typical stage lengths (`stages.ts`) to what is left of the current one. "Allow safe actions for this tutorial" on a permission turns on the brief's auto mode, because the engine has no per-tool "always". The explainer storyboard stays in the Studio, where explainers are built. `runRoute` sends unfinished runs here; Brief, Capture and the old Projects list still link to the Storyboard until 13.10. Dev builds take `?preview=planning, testing, permission, script, steps, cues, help, knowledge, recording, failed, stopped or done` | The redesign merges Storyboard and Live into one place to follow a run |
| 2026-11-18 | 13.3 | Home (`routes/home/`) replaces Projects at `/` and `/projects`. The composer saves the brief basics (length, voice, notes, check the steps, explainers on or off, who clicks through) and starts the run at once: agent mode goes to Making, "I'll show it once" to the capture. Series mode's episode count becomes a line in the series notes ("Make it N episodes."), which the planner treats as an instruction. Tutorials are tiles; a series is a stacked tile that opens into its episodes. "Add to series" needed an engine call: `series.addProject` adds an existing tutorial as the last part (an empty series then counts as approved), so "New series starting with this" is `series.create` plus `series.addProject`. Export series is a toast for now. The setup notice shows the one most important unfinished item; a missing ElevenLabs key is said not to block | Phase 13 plan |
| 2026-11-18 | 13.5 | The Series outline (`routes/series-outline/`) replaces the Series screen at `/series/<slug>`. While the agent drafts, `AgentStatus` shows its activity and time (counted from the series' last change, as the series stores no start time) with Stop. "Make episode 1 now" approves the outline and starts that episode's run, then opens Making. There is no "Make all, one after another": the engine has no queue, so the card says episodes are made one at a time and offers "Approve and keep all as drafts" instead. Shared settings show length, voice, title-card number, "Previously" and "Up next" (the narration recap and the end card together), explainers and the steps check; audience, style, notes, card texts, recap scene, doc links, index, auto mode and Delete are under More options, and each episode's objectives, start and out-of-date actions under its own disclosure. `?preview=drafting|review|approved|empty` shows sample data in dev, with edits applied in the page only | Phase 13 plan |
| 2026-11-18 | 13.8 | `export.plan` also returns the output `folder` and the `previous` files in it, so Export can say where it saves and warn that it replaces the last export. Frame rate moved under Details (30 fps by default). Export finish/failure toasts and system notifications come from `RunNotifier` (skipped while that export's screen has focus). Dev-only fixtures: `#/export/<slug>?preview=running\|done\|error` | E-01, E-05, E-07 in the UX review |
| 2026-11-18 | 13.9 | The spending limit (`maxCostPerRun`) defaults to $5 when unset; a limit cleared in Settings is saved as null and means no limit, so settings files written before (which store null) keep no limit. Settings checks the Claude sign-in once when it opens (`agent.signInStatus`, shared with Accounts through `useSetup`). "Ask me before it runs commands outside the tutorial folder" is auto mode turned off. What the agent learned is read-only (the knowledge summary in plain words) with Open the workspace folder (new `workspace.reveal`), since the engine has no per-lesson undo. The Claude login folder and program, the workspace path and the products editor (now validated) moved under Advanced. When every check is done, Get started folds away | SE-01 to SE-11 in the UX review |
| 2026-11-18 | 13.6 | The new Studio (`apps/desktop/src/studio/edit/`) replaces the old one at `#/studio/<slug>` (the old one stays at `#/studio-classic/<slug>` in dev builds). The chapter scrubber became a compact three-track timeline (Steps, Voice-over, On screen) with a ruler, zoom and "More tracks…" for the old full timeline. Pace maps onto the recording's pieces: Faster speeds everything shown in the step to 2×, Skip cuts it, Normal hands it back to the timing fit (a skipped step comes back by restoring its cut). Trimming a step's edge cuts recording at that edge; dragging outwards restores the neighbouring cut. Two small engine additions: `timeline.editRange` (the agent's output-time range edit, now an RPC, with an optional undo label) and `timeline.history` (the undo and redo labels with author and time, for Undo tooltips and Changes). Every write goes through one backend; dev previews (`?preview=edit|agent-working|agent-approval|agent-result|saving|empty`) use an in-memory copy of the timeline, so the workspace is never written while testing | Matches prototype v2 and the timeline design change; undo labels and range edits had no RPC; tests must not write to the workspace |
| 2026-11-18 | 13.7 | The Studio's agent dock sits under the timeline, always visible: the composer (Enter sends) with "Point at the video" (a click adds a note, an annotation, sent with the message through `annotations.send`; without notes it's `agent.send`), `AgentStatus` with the current action in plain words from the agent's tool events, elapsed time, the last steps and Stop (`agent.interrupt`); amber approval cards for pending permissions (Allow / Not now, the tool behind Details), so a request is never hidden (ST-01); the latest run waiting for review as a result card with Keep (`runs.accept`), Undo this (`runs.revert`), Tell it more (`runs.followUp`), Before/After when the run rendered frames, and files, checks and cost behind Details with a link to the old review screen. The step the agent works on (from its tool input or "step N" in the message) gets "Agent editing" and a shimmer, and a scanning outline on the video when the step has a target box. Changes lists `timeline.history` (You / Agent) and the agent's runs, with Undo on the latest. The old full timeline is behind "More tracks…" and the ⋯ menu's Timeline, not a drawer of its own, because the compact timeline is always shown. The code shipped with 13.6's commit (one screen) | Phase 13 plan; the agent can't be run while testing, so its states have dev previews |
| 2026-11-18 | 13.10 | Cleanup: `/storyboard/<slug>` and `/live/<slug>` now open Making (`openLive` and `liveRoute` too), and Brief, Capture and the old screens start runs into Making. The old Storyboard, Live, Studio and long guide stay reachable in dev builds only (`#/storyboard-classic/<slug>`, `#/live-classic`, `#/studio-classic/<slug>`, `#/guide-classic`). Help (`routes/help/`) is short: three steps to a video, editing, the glossary, the keys and setup. The project bar on Brief and Capture is Brief / Making / Studio. The Brief screen stays for drafts and "Change the brief and start over". CLAUDE.md's styling convention now describes the new app theme; the video keeps the WSO2 look | Phase 13 plan |
| 2026-11-18 | Rebrand | WSO2 is now Choreo Labs (brand deck: midnight `#050A1C`, blue `#1F4FFF`, orange `#FF4600`, Sora). Video tokens (`tokens.ts`, overlay-sdk `theme`) keep their old names (`navy`, `steel`, `gray*`) pointing at the new palette, so saved overlays still render, and add `midnight`, `blue`, `blueLight`. On-screen highlights (callouts, pointers, arrows) stay orange so they stand out on the blue VS Code UI; explainer scenes use brand blue as the accent. Scene themes are `choreo-dark` / `choreo-light`; `sceneThemeSchema` still accepts the saved `wso2-dark` / `wso2-light` (zod `.catch`, so the props JSON Schema keeps the enum). The logo is drawn in code (`ChoreoLogo`, `ChoreoMark` in overlay-sdk; `Logo` in ui): nine SVG ellipses measured from the deck plus the wordmark as a CSS mask. App chrome: accent is Choreo blue, display titles are Sora 600. New workspaces get `theme/brand.ts` (existing `theme/wso2.ts` is left alone). Product names (WSO2 Integrator, `wso2-integrator` skill, app paths) and the Tauri identifier `com.wso2.tutorialstudio` (it sets the app's data folder) are unchanged. |
| 2026-11-18 | Rebrand | Video visuals follow choreolabs.com (~80%): flat midnight with a dot grid and soft blue glow (SceneFrame and explainer backdrops; the recording sits on the slides' flat off-white `#F4F6FA`, at the user's request); headings are eyebrow → orange `SceneRule` → Sora 600 at −0.04em (no trailing dot); cards and diagram nodes are hairline tiles (`p.node`, `p.line`/`p.nodeLine`, radius 18) with blue status dots, lit ones with `p.litFill`/`p.litLine`; orange (`p.signal`, `p.signalGlow`) marks only what is happening now (current node, moving request, current code line). Title card, callout and label overlays became midnight cards. The left orange edge stripe and the blueprint line grids are gone. |
| 2026-11-18 | Rebrand | (The app-chrome orange of be44403 was reverted: the request was about the video.) Video orange "here and there" like choreolabs.com: the card the narration is on gets an orange edge and under-glow over its blue fill (`nowBorder`, `nowShadow`); travelled request paths are orange; LayeredPanels' step list has an orange connector up to the current stop; TermSpotlight's strip has orange corner ticks; closing replies are orange pills with midnight text (`resultFill`, `resultInk`); Callout and TitleCard overlays get an orange under-glow. |
| 2026-11-18 | change | Voicing is parallel: the pipeline's voice stage (`voicePace`) and `vo.generate` (Update voice-over) start every line together instead of one after another. Each line is its own ElevenLabs request with its neighbours sent only as text, so nothing depends on order; the TTS client's limiter (2 in flight by default) and its 429 retry keep within the plan, and cached lines return at once. Results are put back in script order, and explainer line starts are worked out after their lines are voiced. Progress now reads "Voicing N lines together · k done" | Raised: "voicing step can be parallelized" |
| 2026-11-18 | fix | A help gate restored after an engine restart now uses the user's answer: out of repairs it repairs again (with their suggestion, or once more on Try again), "You stopped the dry run" with a change repairs with it, and a stuck agent stage gets it as a steer. Before, the decision was dropped, so the run asked again or ignored the text. On the Making screen a failed Send is reported instead of confirmed | Raised: "The agent needs your help - after I send, the pipeline is not resuming" |
| 2026-11-18 | change | Studio: **M** drops a pin whose main button is **Send now** (Enter): only that note goes, straight away (`annotations.send` with its id). **N** still adds to the batch; in either popover the other action is the second button, and ⌘Enter always sends the one note now. |
| 2026-11-18 | change | Studio: you can keep sending while the agent works (message, batch or one pin). The engine already queued them (`session.send`, `runs.begin` joins the running run); the UI no longer blocks it. The live stream keeps the whole request: messages sent mid-turn join the turn that began after the last finished one. |
| 2026-11-18 | fix | TTS: each ElevenLabs attempt (request and body) times out after 60 s and counts as a retryable error. A request that never answered held its concurrency slot, and the cache's in-flight join made a retried `generate_voiceover` for the same lines wait on it, so voicing a 5-line explainer hung for minutes. |
| 2026-12-08 | 14.1 | Added Phase 14, the demo video identity from marketing (`SKILL.md` and `demo-video-kit.html`), on the `video-identity` branch. The skill's `reference/` and `assets/` files were not available, so exact values come from the HTML kit. This branch uses its own workspace (`workspace-v2`, Settings key `videoIdentityWorkspace` in packaged builds), started once as an APFS-clone copy of the old one, so switching back to the earlier branch keeps its workspace and look unchanged. Components are referenced by unversioned id, so sharing a workspace would have changed how old projects render. The old design skills are not copied; the agent's product skills and lessons are | Raised: "implement these in a separate branch; don't touch anything in the project workspace"; the full kit, Mist by default as the guideline says |
| 2026-12-09 | 14.2 | The new tokens (`grounds`, `videoTheme` in overlay-sdk `identity.ts`; `tokens.video` in ui, kept equal by a test) sit beside the old `theme` for now: overlays, scenes and the agent-written components in the workspace still import `theme`, and each moves over in its own step (14.3–14.7); the old names are retired or remapped in 14.10. Sora comes from `@fontsource/sora` (OFL) rather than the kit's embedded font, which is a subset. The motion library (`overlay-sdk/src/motion/`) ports the kit's eases and text motion exactly; `segment` and the text styles snap float residue so a finished move lands exactly on its value. "50 px between the lines" is read as the gap between the parts of a text block (tag and title), as the kit's title tool does; a title's own lines use line height 1.06. Where the kit's demo tiles differ from its written rules (its text-motion tiles use a 127 px title and an 8% margin), the rules win, as SKILL.md says. The tiles live on a new Video kit dev page rather than the app's Design kit page, which shows the app chrome | Step 14.2 |
| 2026-12-09 | 14.3 | The ground is a top-level timeline field, `ground` (like `showCaptions`), not `look.ground`; the Studio's toolbar switches it with a validated patch (Video ground: Light / Dark, the guideline's Mist / Blackout). The recording card replaces `FRAME`: `fitSource` covers the card edge to edge and returns the card as `fit.card`, which the video mask, the shadow, the new 2 px border and the camera clamp use (`fit.rect` stays the whole source frame, so every source→stage mapping is unchanged). All 19 copied recordings are 2880 × 1620 (16:9) and the card is 1.91:1, so the cover crops 7.1% of the height, about 29 px of the product window at the top and bottom (VS Code's title bar and status bar); recording new tutorials at the card's shape would remove the crop. The settle into the card is a camera move (the kit does it the same way): the rest camera goes from the card filling the frame to the card in place, 18 frames after the recording first appears, over 18 frames (move ease). Hold drift is gone. Hold this frame uses the existing freezes (hold segments of 1 s or more): the camera eases in 4% from the middle over the hold, then eases back out over 0.6 s; both are in overlay-sdk `recordingMotion` so they're tested. Captions are one line of at most 42 characters (`CAPTION_RULES.maxLines` 1); cues saved as two lines play their lines in turn (`captionLineAt`). Scripts mark no stress, so captions set capitalised words that don't start a sentence (UI and product names) in 600 (`captionEmphasis`). Explainer layers sit on the ground; the built-in scenes still paint their own dark look until 14.7. The engine's dev script also ignores `workspace-v2` | Step 14.3 |
| 2026-12-09 | 14.4 | Pointers keep their component ids (`core:Box` is the Highlight box, `core:Highlight` is Focus, `core:Blur` is Hide, `core:ClickRipple` the Click ring, `core:FastForward` the 2× badge, `core:Skip` the Skipped label), so saved tutorials keep working without a migration; only their names, look and timing change. New: `core:StepPin` and `core:Cut` (the plain dip). All timing is in overlay-sdk `motion/pointing.ts` as pure functions of time (no GSAP timelines), tested against the kit's values. Where a tile's chip and its code differ, the chip wins (highlight box draws in 6 f, click ring 10 f, step pins 0.42 s). Pointers always use the ground's accent: the old `color` props still parse (two copied arrows were orange) but are ignored, and the step panel no longer offers a colour. Zoom's default is the kit's 190% over 1 s; automatic zooms keep their stored 1.55×. Every camera move now uses the guideline's move ease (the Bézier moved into `@studio/stage`). The arrow comes from the top-left diagonal by default (old `from` sides still work). The callout has a step number (new callouts take the step's) and sets its title in 600; the kit's four-word limit is left to the agent guidance (14.9). Hide blurs for the whole overlay with no fade, so a secret never shows while fading in; only the "Hidden" tag eases in, at 24 px (the guideline's minimum, larger than the kit's 15 px tag). Focus drops the kit's 2 px backdrop blur: a masked backdrop-filter over the video plane repeats the picture in Chromium. Every cut now gets a dip, and cuts of 1 s or more also get the Skipped label (1.7 s). The editor flags "one pointer per target" (`pointerClashes` in overlays-core): two pointers on the same target at once, or a pointer inside a zoom added by hand or by the agent; automatic zooms follow every click, so they don't count | Step 14.4 |
| 2026-12-09 | 14.5 | Openers and closers are explainer scenes with the kit's fixed lengths (`core:Intro` 4.2 s, `core:PartTitle` 6.5 s, `core:SoFar` 8 s, `core:SectionCard` 4.5 s, `core:EndCard` 6 s, `core:Outro` 4.4 s), not overlays over the recording: the guideline gives each its own time with nothing else on screen, and scenes already move the voice-over, captions and overlays later when inserted. `withCards` (core `cards.ts`) replaces them each time it runs, so the Studio's ⋯ → "Add opening and closing" also updates; it runs on its own after the first take, and series changes update the cards' words in place (`refreshCards`). The automatic `auto-title` / `auto-end` TitleCards are gone, along with their text settings (`titleText` / `endText` stay in the schema so files load, unused). The series gains `outputs.link` for the end card's pill; "Recap explainer" becomes the So far card (its short line is the part goal's first sentence when that's 40 characters or less), and the agent is told not to design its own title, recap or closing scenes. The logo sequence is drawn (the mark's plates turn in Cobalt, resolve to ink, the wordmark wipes in, all fade into the ground): marketing's rendered intro and outro files aren't in the repo, and the scene keeps their lengths so the files can replace it later. The dot-matrix digits are Sora 600 rasterized on the kit's 10 px grid (29 rows; `dotDigits.ts`), which matches the kit's "05" dot for dot; numbers pad to two digits like the kit's. Old TitleCards draw as a section card over the ground (title only; eyebrow and subtitle aren't drawn). New `core:NameCard` (name, designation, company) sits on the left margin above the caption zone. The explainer menu hides openers and closers (section cards stay). The Video kit page shows every card on both grounds, with a "Hold at second" field for frame checks | Step 14.5 |
| 2026-12-09 | 14.6 | The transitions are the kit's: `core:BrandWipe` (0.9 s, the Cobalt panel with dot-matrix edges drawn over both scenes), `core:MatchCut` (1.4 s), `core:Push` (0.85 s, thin Cobalt seam, motion blur only at speed) and `core:RiseUp` / `RiseLeft` / `RiseRight` (1.2 / 1.4 / 1.4 s), timed from the kit's script (its out, in and ease values) and played faster or slower when a transition's length is changed. Transitions can now draw over both scenes (`Overlay`). They move whole layers: the kit staggers the pieces of its sample explainer (headline, then boxes) and lags the product's sidebar behind its window, which a transition can't reach inside an arbitrary scene, so each layer keeps the timing of the kit's first piece and the push has no parallax. The match cut grows the product from 105% around the explainer's morph target; the kit's chip that turns into the real node needs the scene to name both, so it waits for the explainer kit (14.7). Old ids open as the nearest new one (Crossfade → Rise up, ZoomThrough → Push, FreezeMorph → Match cut). The default is chosen by job (`pickTransition`): the brand wipe out of the opening cards into a recording, rise up after a section card and into the end card or outro, push for every other explainer, never between two recordings or two cards; inserting an explainer (engine and preview) uses one shared helper (`withTransitionsAround`). The editor no longer offers a transition between two recording scenes (an old one still shows, so it can be removed). Removing a scene with transitions moved later overlays back by its whole length; it now moves them by the time the video actually lost. The agent's skills still name FreezeMorph; they're rewritten in 14.9 | Step 14.6 |
| 2026-12-09 | 14.5 (fix) | The logo sequence now moves like marketing's logo animation, measured frame by frame from their recording: the plates sit on a ring of ten slots (the logo's nine and a hidden one in the gap on the right), and each tick slides every plate one slot clockwise (up the left, down the right), the plate above the gap fading and thinning into it while a new one comes out below; after a whole tick the ring is the logo again. One tick takes 0.16 s with a least-squares-fitted ease (0.2, 0, 0.4, 1); the intro ticks three times, 0.46 s apart, in ink on either ground, then the wordmark lands. It replaces the plates turning in place in Cobalt (and a first try at a sphere spin, which was the wrong motion) | Review of step 14.5 |
| 2026-12-09 | 14.7 | `SceneFrame` is the flat ground (Blackout for the dark theme, Mist for the light; no dot grid, glow, eyebrow, footer or logo) with the 7% side margins; it keeps the 84 px top and bottom so the 40 agent-written scenes in the copied projects keep their layout, and its old palette names (`node`, `wire`, `lit`…) now map onto the ground's colours, with no glows. The diagram kit is in overlay-sdk `motion/diagram.tsx`: `route` (one straight run when boxes line up, otherwise right angles out of the facing side, ending exactly on both edges; `turnX` for a shared trunk, `offset` for the second line of a two-way pair), `linePath` (14 px rounded corners), `DiagramLine` (draws from the sender over 12 frames, the arrowhead drawn last as part of the line; live dashes only between `live` times; an optional pulse), `DiagramBox` (name only, 20 px padding, rises 10 px over 0.55 s, dims to 40%) and `cameraAt` (holds each framing, moves 0.8 s with the move ease). The ten patterns are built-in scenes (`core:ShortExplainer`, `HowItFits`, `PartSwitchesOn`, `ChatMemory`, `ApiToTools`, `BeforeAfter`, `TableRows`, `PickExplain`, `CodeCloseUp`, `AgentAtWork`), timed from the kit's tile tokens, one step per beat (spread over the scene before there's a voice-over); typing and streaming speed up when needed so the picture is whole before the scene ends. They draw on the video's ground, not a theme prop. The seven old scenes are deleted: their ids open as the nearest pattern (flow looks → Short explainer, code → Code close up, concept cards → Pick and explain, architecture → How it fits together) and each pattern's schema migrates their props. No copied project uses them (all 40 explainers are agent-written), so this covers older timelines. The patterns don't share props, so the look switcher has nothing to offer for now. The explainer placeholder is a Short explainer. The seed skill lists the patterns; its full rewrite is 14.9 | Step 14.7 |
| 2026-12-09 | 14.3 (fix) | The product keeps its earlier size and place, as before 14.3: the whole recording fits inside the frame 44 px from its tighter side (a 16:9 recording is about 1763 × 992 at (78, 44)), and nothing is cropped (the kit's 1690 × 883 card at (115, 96) cut about 29 px of VS Code's title and status bars). Only the identity's styling stays: 23 px corners, the 2 px border in the ground's line colour and the one shadow. `fitSource` returns the recording's own rect as the card, `RECORDING_CARD` holds the 16:9 card for things placed before a recording is known, and the settle into the card starts from that card filling the frame | User review of step 14.3 |
| 2026-12-09 | 14.8 | Chat views follow the kit's "which one when": `core:ChatPanel` (messages with `at` times; a question rises in, a reply streams word by word, a tool chip only when there is a tool) sits in picture in picture by default, and `core:ChatView` is a cue on the timeline (like Zoom) that makes the chat larger while it runs: A split, B swap, C front, D side by side, E copy from source, F two systems. Geometry and timings are the kit's `pvE`…`pvL`, in cqw; the kit's product rect is the card's top-left and width, so a view keeps the card's shape and works with any recording size. The product's place in a view is a scale and offset after the camera, composed into one camera (`afterLayout`), so the video, its shadow and border, and every overlay that follows the camera move together, and zooms still work inside a view; only the product fades in C (22%) and F (hidden). The kit's PiP card has 18 px text, under the 24 px minimum, so it is 480 × 380 with 24 px text (the written rules win). PiP stays still in the first free corner of the product, clear of the caption zone, and glides 18 frames (move ease) to the next free corner before a pointer's target lands under it (`pipPlan`, from the anchors of Zoom, Focus, Highlight box, Arrow, Callout, Step pin and the click ring). E's value travels from the source card into the cue's anchored field and blurs if `secret`. The Edit screen's add menu has a Chat group, and a chat view's panel picks the view (A–F) with the guideline's "use it when" line. Messages, the source card and the other system are edited by the agent for now (no form for lists of objects). The kit's view tiles draw their own sample product UI; ours draw the recording | Step 14.8 |
| 2026-12-09 | 14.9 | The seed skill `choreo-labs-demo-video-identity` is marketing's SKILL.md as issued, plus `reference/tokens.json` generated from overlay-sdk (`pnpm --filter @studio/engine tokens`; a test fails when the file and the components disagree) and `reference/components.md`, which maps every kit tile to the built-in and props that draw it. The skill names `reference/delivery.md` and `assets/`, which marketing didn't send: components.md says where the Studio covers them (export, bundled Sora, `ChoreoLogo`, `core:Intro`/`Outro`). The overlay and explainer skills' contract, SDK and look sections are rewritten for the identity (ground colours from `useGround`, the four eases, `MotionText`, ≤ 4-word labels, nothing under 24 px, 134 px margins, the caption zone, Cobalt, no orange text, the diagram kit); a test type-checks and lints both skills' examples as written. The built-in explainers' pieces (`AREA`, `Frame`, `Headline`, `spread`, `stack`, `typed`, `streamed`, `useExplainer`) are exported from scenes-core for the agent's own scenes. `SceneFrame` without a `theme` now sits on the video's ground (scenes that pass a theme keep it), and `sceneType`'s 22 and 18 px sizes are 24. `TextLabel` and `Keystroke`, still in the old look, are restyled (ground colours, no GSAP; the orange tone opens as Cobalt; keys sit above the caption zone), and the chat panel's tool chip is 24 px at least. The starter overlay and `theme/brand.ts` (now the identity's tokens) follow the identity; the workspace CLAUDE.md lists the identity and explainer skills and states the video look. Seed refresh: `ensure()` rewrites the design skills, the identity skill and `theme/brand.ts` when the seed is newer and only the app has ever committed the workspace's copy (an agent or user edit wins), and adds the two skills to an older CLAUDE.md's list (`workspace: update seed knowledge`). It only runs in workspaces made for the identity (imported, or `.studio/video-identity` from a new init), because the old `workspace/`'s design skills also carry only the init commit. The checks: the render page measures the visible text of the overlays and scenes a check asks about (`data-overlay-id` on each overlay, size after transforms, colour, box; text fading in, clipped by a scroller, or off the stage is skipped) and overlay-sdk `guidelineIssues` reports text under 24 px, orange text, text in the caption zone or off the frame, and in explainers text outside the 7% margins or within 5% of the top; text magnified by a camera focus move is held to size and colour only. `check_overlay` and `check_scene` add these as `guideline` problems; `check_video` adds them for every overlay and explainer in its frames, plus one pointer per target (the editor's `pointerClashes`), callouts over four words, and a video that doesn't end on the end card or outro. All 31 built-ins pass. The agent's four existing explainers in a copied project (old look) are flagged (20–22 px labels, orange text, margins, caption zone). Prompts (brief constraints, explainer storyboard and build, series context, QA) point to the identity skill. The remaining FreezeMorph mentions are gone (the replaced-ids map keeps the old id). The "Done when" agent run (an explainer designed in workspace-v2) is the UI test: it wasn't run here, since the build half waits on a storyboard approval in the Studio | Step 14.9 |
| 2026-12-09 | 14.9 (fix) | Captions are off by default (`showCaptions` defaults to false): new projects, and older timelines that never stored the flag, show no captions until turned on (Captions on/off in the Studio and Edit screens). Saved projects keep the flag they stored. The cues are still made, and SRT/VTT export is unchanged | User request |
| 2026-12-09 | 14.10 | Export bitrates follow the resolution (10 / 20 / 45 Mbps at 720p / 1080p / 4K; before, every export got the encoder's 12 Mbps default whatever the plan said). A new "Sharper text" export setting, on by default, draws each frame at twice the stage size (the render host's scale 2) and lets ffmpeg scale it down with lanczos: supersampling for text and lines. It is part of the resume fingerprint; 4K is always drawn at 2×, and the Details line says "drawn at 2×". VideoToolbox treats the bitrate as a ceiling: the test export of a series part averaged 7.6 Mbps on the flat grounds. That export (part 8 of the agent-builder series, copied to a temporary project with its opening and closing added, 5:37 at 1080p, 10,109 frames in about 3 min) found an older bug: a first export with click sounds wrote `sfx.wav` into the work folder, which the export then cleared, so the audio mix failed; the click track is now written beside it (`output/.sfx.wav`). Its frames match the kit: logo intro, part title with the dot numeral, So far, the recording card, zooms and the end card, on Mist. The part title's series line was cut off by the numeral when long; it now wraps to two balanced lines in its column. The agent's own explainers from before the identity (this part's `series:SeriesRoadmap`, on midnight with orange) keep their old look until the agent redoes them; `check_video` flags their orange and small text. The Library's built-in previews are drawn in the identity on Mist from `tokens.video` (no raw hex), the Stage page's test card is on Mist, and the Kit page shows the video colours (both grounds and the signal orange). CLAUDE.md's video bullet and layout, and PLAN.md (decisions, SceneFrame, transitions, export quality), describe the identity | Step 14.10 |
| 2026-12-09 | 14.10 (fix) | The 2× tag (`core:FastForward`) and the skipped tag (`core:Skip`) sit in the recording card's top-right corner by default again (the guideline's allowed alternative; `place: "canvas"` keeps the kit spot near the bottom). Both are listed under a step's On screen and on the timeline as "Speed-up tag" and "Skipped tag", each with a Show in the video switch (`props.show`): hiding one keeps the speed-up or cut, the switch doesn't make the tag the user's, and rebuilding the automatic overlays keeps it hidden. The 2× tag ids name the sped-up piece (`auto-ff-<scene>-<index>`) so that holds when other timing changes. Remove/Delete on an automatic tag hides it. Hide (`core:Blur`) gets a Show the "Hidden" tag switch (`props.tag`); the area stays blurred. All three tags share one size (`POINTER.badge`: 24 px text, 6/14 px padding, 24 px icon, the "Hidden" tag's size); the 2× tag was 31 px with 13/25 px padding, larger than the kit chip needed. The tags are light chips (`tagStyle` in overlays-core: card fill, 2 px line border, ink text, one soft shadow in the ground's shadow colour) instead of the kit's ink chip, which read as a heavy dark block over the product; captions keep the kit's ink chip | User request |
| 2026-12-09 | 14.10 (fix 2) | The kit's chat-bubble blue (solid Cobalt `--acc`, white text) is used for the recording tags (replacing the light chips) and for what an explainer is on: `boxColors(colors, lit)` (overlay-sdk) draws a lit `DiagramBox` and the lit cards, rows and options of the built-in scenes as solid Cobalt with `videoTheme.onAccent` text instead of the soft tint with a Cobalt edge; the part-switches-on chip flips to white with Cobalt text on it. The guideline audit also measures layout: text spilling out of or within 10 px of its box's sides, cut off by a clipping container or shortened with an ellipsis, and text over text (more than 15% of the smaller run); text is measured by its own glyph box (a Range) rather than its element. All built-ins pass (So far's PART label was inline, so its gap to the name was ignored; now 14 px). Explainers end with a review: `check_scene` takes `frames: "all"` to send every frame at full size with a checklist (overflow, alignment, lines meeting boxes, margins, beats); `explainer_done` refuses until a full review of the scene as it is now (a fingerprint of the scene, its voice lines and its file) has passed, or the agent states in `unresolved` what can't be fixed (shown to the user). The build instructions and the explainer-authoring skill describe the step. The Edit screen's ground switch says Mist / Blackout (was Light / Dark), the kit's names | User request |
| 2026-12-09 | 14.10 (fix 3) | Explainers are always good motion graphics, relevant and relatable: a "Motion graphics" section at the top of the explainer-authoring skill (show the idea happening with the tutorial's own names and real data, a picture the viewer already knows, the motion carrying the meaning, one change per beat, within the identity, and a muted test: a beat that would work as a still slide is redesigned). The brief's constraints, the storyboard request (each beat's visual says what moves and what it stands for), the build step, the full-frame review checklist and the workspace CLAUDE.md template say the same | User request |
| 2026-12-09 | 14.10 (fix 4) | The agent never speeds the recording up to fit or sync: a sped-up picture ran away from the voice. The timing fit plays everything as recorded: voice overrun still freezes, unnarrated action after a line plays at 1×, and dead time (product waits with nothing moving) is cut down to about 0.8 s (0.4 s kept at each end, with the dip and the skipped label). A paced take's late clicks are brought onto their words by cutting dead time before them (`CueOp` `cut` replaces `speed`; `LateCueFix.rate` became `cut`, seconds). New `check_sync` tool (`syncCheck.ts`): every click, key and typed value on the output clock next to the word that names it (cue word, else a word of its label), its offset, what is being said, lines running into the next step and sped-up stretches, with a contact sheet of the frames at the actions. A new post-production pass ("Voice and picture in sync") has the agent go step by step, frame by frame, and fix with freezes, cuts of dead time, moved or shortened lines and restored cuts, re-checking until in sync. `edit_recording` "speed" is for an explicit user request only; narration, align, silent-stretch and QA instructions and the tutorial-authoring skill no longer offer speed-ups | User request |
| 2026-12-09 | 14.10 (fix 5) | The "Choreo Labs" wordmark (intro, outro, end card, `ChoreoLogo`, `ChoreoWordmark`) was a 590 × 80 PNG alpha mask, stretched about 3.6× in a 4K export and visibly pixelated. It is now one vector path (viewBox 590 × 80, even-odd), traced from that PNG with potrace at its native size (smoothing on), so it is sharp at any resolution. No vector original is in the repo or the kit (the kit's intro is a video); swap in marketing's vector when available | User report |
| 2026-12-09 | 14.10 (fix 6) | The click ring is a light ripple: it was hard to see (a 26% disc gone in 10 frames), and a stronger disc and outline read as a solid blue stamp that hid the target. After several rounds of review it is one thin Cobalt ring (3 px on screen, soft glow) at 25% that grows from the click to 76 px over 0.6 s, decelerating like a ripple, and fades as it goes; nothing else is drawn. Three rings, a centre drop and a strong first ring with a faint echo were each tried and rejected as too much (`POINTER.ring.rings` still allows an echo ring, off by default, never more than two). Deviation from the kit tile (a filled 26% disc over 0.5 s), at the user's request | User request |
| 2026-12-09 | 15.1 | The library's unit is a portion (one exported function or constant), not a whole script: tutorials share parts (setup off camera, service and key checks, flows shown in several parts), and the existing scripts duplicate exactly those (7,112 lines over the projects, with helpers such as `openAiKey` copied into 8 scripts). Portions live in the product skill's folder, so the workspace's skill commits version them and scripts import them by relative path like page objects. A portion's hash covers its own code plus its module's imports and private declarations, so a change to a helper it may call counts as a change. Verification is automatic: any passing full run (dry or record, not rehearse or a partial run) marks the imported portions verified at their code then; publishing requires that, and editing published code keeps it in use but needs a passing run to publish again. Exported code no one catalogued is listed (as a draft) and catalogued when a run uses it. The workspace-v2 tutorial-authoring skill is the agent's edited copy (not app-managed), so the seed changes (no speed-ups, frame-by-frame sync, script library) were merged into it three-way, and its self-written "Aligning picture and voice" section, which told it to fix sync with speed changes, now says to use check_sync, freezes and cuts | User request |
| 2026-12-09 | 15.1 (library seeded) | A passing run also verifies the library code its imported portions call (exported names of the same module and names a module imports from a sibling, transitively): that code ran in the same run. The agent builder's library was seeded from the series scripts: 15 portions in five modules (`env`: secret, openAiKey, OPENAI_PLACEHOLDER; `runtime`: findUp, productJre, productBal; `hr-mocks`: HR_URLS, mcpIsUp, urlIsUp, ensureHrLeaveMcp, ensureHrCalendar, serviceIsListening; `project-files`: integrationDir, pinWebsocket; `configurables`: setConfigurable), each reconciled from the copies that had drifted (e.g. only some `ensureCalendar` copies set the JAVA_HOME the product's `bal` needs; the portion always does) and parameterised. They were verified by a dry run of a small `script-library-check` project (starting from the knowledge-base part's end state; 23 s) and published. The tutorials' own scripts keep their copies; new scripts import the portions | User request |
| 2026-12-09 | 15.2 (redo post-production) | A recorded project can redo its post-production under the current rules without recording again: pipeline entry `redo_post` (Pipeline panel → Redo post-production) keeps the approved plan and the take, reopens every explainer for a new storyboard (the user approves each; the agent builds it with the full-frame review), asks the agent to play every sped-up piece as recorded, then runs the voice-over fit, silent stretches, the sync pass, QA and the retrospective. Used for a v2 copy of the agent-builder series (`agent-building-in-choreo-agent-builder-v2`, its 15 projects copied with a `-v2` suffix and APFS clones of the media; the copies drop the original's agent session), redoing part 1 first | User request |
| 2026-12-09 | 15.2 (fix) | A redo keeps the run going while it waits for explainer storyboards, so the app shows the run screen, not the Studio, where storyboards were the only place to approve them. The run screen now shows the storyboards waiting for review in place of the live view, with the same Approve and build, Ask for changes and Cancel | User feedback |
| 2026-12-09 | 15.2 (fix 2) | A redo that restarts (resume, engine reload) reopened every explainer again, sending storyboards waiting for review back to storyboarding; the agent saw them saved and did nothing, so the run waited for ever. Now only finished explainers are reopened; those waiting for review or being built stay as they are, and the agent is skipped when nothing needs a storyboard or a speed fix | Bug found redoing part 1 |
| 2026-12-09 | 14.10 (fix 7) | Text leaving with blur showed hard-edged rectangles: each `MotionText` line pushed through an `overflow: hidden` box, which cut the blurred glyphs at its top and bottom and clipped the blur at its sides. The line mask is now feathered (fades over 0.3 em above and below the line box) with 0.7 em room at the sides; negative margins keep the layout, and settled lines stay fully opaque | User feedback |
| 2026-12-09 | 14.10 (fix 8) | The hold-frame zoom (4% ease-in over each freeze of 1 s or more) is now a per-video setting, off by default: timeline `holdZoom` (default false), the "Freeze zoom" button in the editor's bar next to Captions. With no speed-ups the sync pass freezes often, and a zoom on every freeze was too much; the user turns it on per video | User request |
| 2026-12-09 | 16.1 | The brand pass measures every frame (the user's choice) without screenshots: the render page measures 30 frames per call and skips the recording's seek (only overlays and scenes are judged), so part 1 (v2, 2:19, 4,178 frames) takes 76 s and its 8 items take a second to draw. Noise found on the first run and removed: the cursor and click ring keep their own colours (the guideline leaves the cursor as it is), a moving shape is one item (its key is kind and colour, not position), the ground colour is allowed as text on Cobalt, and layout rules (cut off, overlap, box, margins, caption zone) skip text that moved since the previous frame, as they judge the resting layout. What it found on part 1 was real: Sora 500, an idle `bob` on five roadmap labels (drift), a bar growing under its label, and the video ending on `core:Intro` instead of the outro. The report's out-of-date check uses a hash of the timeline without notes, since the timeline version resets when the engine restarts. "Moves that don't end on their final value" is covered by the drift and half-pixel rules, not a separate rule | Plan (Phase 16) |
| 2026-12-10 | 16.2 | The brand check opens in the editor's side panel (in place of the step panel) from a Brand check button in the bar. A range reuses the timeline's range band (the Cut tool's): start from the playhead or typed, end by click or drag on the timeline, typed, or the playhead. The out-of-date banner compares a hash of the timeline with sorted keys (the app's copy and the engine's list keys in a different order). Sending to the agent comes in 16.3, so the panel has no Send button yet. The full test suite timed out in a few slow browser and git tests while a virtual machine loaded the Mac; each failing file passed when run alone | Plan (Phase 16) |
| 2026-12-10 | 16.3 | A sent item becomes a note with a `brand` field (item id, rule, component, image) instead of the planned `source`, and goes through the same send path as notes (`sendNotes`, shared with `annotations.send`), so the run, Keep and Undo work unchanged. The agent gets the frame as it plays (overlays and scenes drawn, the problem boxed) instead of the raw recording, the rule and its guideline quote, and the component's file. After Keep the engine measures each item's own range again in the background and marks it Fixed or To fix; Undo and Reopen set it back to To fix. A re-check is skipped while a full check runs, since that check measures the items anyway. Tested with a message unit test and the panel in the browser; no live agent run on part 1 (v2), so the video under review stays as it is | Plan (Phase 16) |
| 2026-12-11 | 16.4 | The review by eye is a one-off agent run (like the series planner) that may only Read, Glob, Grep and call `report_brand_issue`; it doesn't use the project's session, so it never touches the timeline. It looks at contact sheets of up to 54 key moments (each explainer's start, middle and end, overlays coming in, step starts, then one every 5 s), written to `.studio/brand/eye/`, and is told to read SKILL.md and reference/ and to Grep the kit's HTML (425 KB, too big to read whole). The kit is found next to the engine (`docs/video-identity/`), and is left out when it isn't there. Its items are rule `visual`, marked By eye; a measured-only run keeps them (a review costs a run), and a review run replaces those in its range. After Keep a sent By-eye item counts as fixed, since there is nothing to measure. Model: the QA stage's. On part 1 (v2), 0:00–0:30: 900 frames plus 7 moments reviewed in 50 s; 3 fair findings (descriptions inside diagram boxes, dashed chips, a dense diagram with no camera move) | Plan (Phase 16) |
| 2026-12-11 | 16.5 | `check_video` runs the whole measured brand check (`BrandCheck.checkNow`) and saves it, so after pipeline QA the editor and the export screen show the same list. Its open items replace the identity lines `check_video` made from its few sampled frames; items the user ignored or already sent are left out. `check_scene` measures every frame of its scene with the same rules (`measureOpen`, leaving out ignored items) and fails on its items, as before on guideline problems; `check_overlay` keeps the text checklist (an overlay is checked before it is on the timeline at its final place). The export screen shows Brand check not run, n to fix, or passed, marked as before the last edits when the timeline changed; it warns, never blocks. The identity SKILL.md is marketing's text and stays as it is; the explainer skill (seed), the QA instruction and CLAUDE.md name the brand check. The seed only adds missing files, so workspace-v2's explainer skill keeps its old wording | Plan (Phase 16) |
| 2026-12-11 | 16.5 fix | Export warns when the brand check hasn't run, is from before the last edits, or has open items: a warning pill, a line under Export with a link that opens the editor's brand check (`?brand=1`), and the first click turns the button into Export anyway. A second click exports: it asks again, never blocks (user request: every video consistent, warn at export) | User |
| 2026-12-11 | 17.1 | The lock is a core check (`identityLockIssue`) run in `TimelineStore.patch` on every agent change, so every agent tool (patches, insert_explainer, fit_timing, voice edits) goes through it. Cards are compared with their props, length and place (openers counted from the start, closers from the end), so the agent may insert scenes between the opening and the closing; a card's transitions are compared by side and kind, not neighbour, since the studio's own pick (wipe out of the opening, rise into the closing) holds whatever is next to it. The agent's file tools are refused `projects/*/tutorial.json` and `.studio/` outright, without asking the user. The brand check's wrong-ending item now tells the agent to leave the cards and ask the user to click Add opening and closing | User (Phase 17) |
| 2026-12-11 | 17.2 | The identity guide is a locked skill: whenever the workspace is checked (engine start, and before each message to the agent) the app rewrites its files from its own copy and removes extra ones, even if someone edited them, and commits `workspace: restore the identity guide`. Only identity workspaces (made for the new look, or imported), so the old `workspace/` is never touched. The agent's file tools are refused the folder outright, pointing it at CLAUDE.md or another skill for lessons; a shell write still asks the user, like any other. The explainer and overlay skills stay managed as before (the app updates them until someone edits them), since product and lesson notes belong there. workspace-v2's copy matched the app's, so nothing changed there | User (Phase 17) |
| 2026-12-11 | 17.3 | Four identity lint rules sit beside the determinism rules in the overlay ESLint plugin, and `check_overlay` and `check_scene` run them on agent files: raw colours (hex, rgb, hsl in any string), typed fonts (fontFamily or font as a literal, also in SVG and CSS strings), typed eases (a string `ease`, any cubic-bezier), and spacing outside the kit's `layout` tokens (padding, margin and gap in 0, 10, 12, 13, 20, 27, 32, 50, 54, 64, 134; negative of those allowed). A min-text-size rule exists but is off: a size in a scaled container renders larger, and the measured brand check judges the size on screen. `eslint-disable` comments are ignored (`allowInlineConfig: false`). Fixed on the way: the cached linter took the first file's folder as its base, so files elsewhere (another project, the workspace) were skipped as outside the base path. On workspace-v2, 86 of 92 agent-written scenes and overlays break the new rules (907 spacing, 287 colour, 33 font, 8 ease), so the next change to each makes the agent rewrite its values with tokens | User (Phase 17) |
| 2026-12-11 | 17.4 | Settings → Video → "Export only videos that pass the brand check" (`requireBrandCheck`, off by default) lives in the workspace settings like the others, so it holds for everything made in that workspace. On, the engine refuses `export.start` (not only the button) when there is no check, the check is from before the last edits, or items are open or still with the agent; the export screen disables Export with the reason and a link to the brand check, and offers no Export anyway. Off, export warns and asks once more as before | User (Phase 17) |
| 2026-12-11 | 17.4 fix | "Export only videos that pass the brand check" is on by default (user request); turning it off brings back the warn-and-ask export. workspace-v2's settings held an explicit false written while testing 17.4, so it was set to true | User |
| 2026-12-11 | 15.2 fix | Redo post-production was only in the old Studio (`#/studio-classic`, dev builds), so the app had no way to start it. It is now in the editor's More menu (shown when the project has a plan and no run is going), behind a confirm that reminds the user to add the opening and closing first, and opens the run screen for the storyboard reviews | User |
| 2026-12-11 | 15.2 fix | Part 2's redo came back with four storyboards pointing at the unchanged old scenes and no drafts: the agent skipped set_explainer and check_scene and called stage_done, so the review cards showed the old look. Explainer jobs now keep the last check_scene result of the draft (`draft`, cleared by save_storyboard, set_explainer and a redo's reopen, which also drops the old frames). After a redo's stage_done the pipeline sends the agent back (`[Pipeline · redo drafts]`) until each reopened storyboard has a passing draft; after two tries it asks the user. The redo instruction says the look is new (don't reuse the old scene files unchanged) and lists the scene files of series parts that already have the opening and closing cards, to match | User |
| 2026-12-11 | 15.2 fix | Starting part 2's redo again changed nothing: the storyboards from the first run were waiting for review, and the redo reopened only finished explainers (so a resume keeps unseen storyboards). A new redo (`pipeline.start` with `redo_post`) now also reopens storyboards waiting for review; the run itself and a resume still keep them | User |
| 2026-12-11 | 17.1 fix | The locked opening is only the intro (the brand reveal). The part title and So far are the agent's: "Add opening and closing" puts in only the intro and the end card or outro (keeping series cards already there), and the new agent tool `series_card` puts the part title or So far right after the intro (part title first) or takes it out, with props from the series (`cardPlan`) and the kit's length; `withSeriesCard` in core moves the brand wipe to the end of the opening. The identity lock guards the intro, the closing card, the wipe out of the opening and the rise into the closing card, but not the series cards. The series section of CLAUDE.md and the redo instruction say so | User |
| 2026-12-14 | 17.1 fix | Videos were titled with homemade cards: series parts with a `project:PartTitleOpener` overlay or a centred `core:TitleCard` ("Part N of 15"), single videos with a centred `core:TitleCard`. The guideline opens every part with the part title (series line, title, dot-matrix numeral, on the 134 px margin) and keeps the centred section card for beats between steps. The cause was a lesson in the workspace CLAUDE.md from the older layout (rewritten). Now `series_card part_title` works on single videos too (title only); the post and redo instructions, the series section and the identity skill's components reference say every video opens with the part title; the TitleCard description says it is a section beat only; and the brand check has three rules from core `openingProblems`: no intro (the user's fix), no part title after it, and a homemade title (a TitleCard within 12 s of the opening or saying "Part N"/"Up next", or a project/series component named as a kit card, or a TitleCard in the last 10 s before the closing card, which is the end card's job: NEXT · PART with the next part's dot-matrix numeral) | User |
| 2026-12-14 | 13.x fix | Settings → Products can remove the built-in products too. Removing one hides it from the product lists (new tutorials, series, setup); `products.json` keeps a `removed` list, projects and series made with it keep working, and Edit products offers to add it back. `products.save` changes the removed list only when it is sent, so a save that leaves a product out never removes it by accident | User |
