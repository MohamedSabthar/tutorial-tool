/**
 * Files written by `workspace.init` and `project.create`. The workspace is the agent's
 * knowledge base: Claude Code sessions run in `projects/<slug>/` and load the workspace
 * CLAUDE.md, the project CLAUDE.md and every skill under `.claude/skills/`.
 */
import type { Project } from '@studio/core';

export const WORKSPACE_CLAUDE_MD = `# Tutorial Studio workspace

This folder is the knowledge base for recording Choreo Labs product tutorials. Each tutorial is a
project under \`projects/<slug>/\`; you run inside one project at a time, and its \`CLAUDE.md\`
is the brief.

## Names
- The company is **Choreo Labs** (formerly WSO2). Say "Choreo Labs" in narration, titles,
  captions, overlays and explainers; never call it WSO2 or a product "a WSO2 product".
- Call a product by the name it gives itself: the product name the pipeline gives you (read from
  the installed app), or else the name in the product's window title. Don't use older names from
  skills or lessons, and don't invent new ones.
- Labels you click are the product's on-screen text: match them exactly, even when they still
  say WSO2 (e.g. "Default WSO2 Model Provider"). Skills quote them as the product shows them.
  Narrate such a label only when the viewer must find that exact text.

## How you work here
- Change the tutorial only through the \`studio\` MCP tools: \`get_timeline\`, \`list_steps\` and
  \`capture_frame\` to read it, \`apply_timeline_patch\` to change it, \`run_script\` to dry-run or
  record, \`inspect_ui\` to research the live product. Never edit \`tutorial.json\` by hand.
- Skills under \`.claude/skills/\`:
  - \`tutorial-authoring\`: planning steps, writing \`script.spec.ts\` with \`tut\`, pacing, narration.
  - \`skill-maintenance\`: when to research the UI and how to update product skills.
  - \`vscode-platform\`: generic VS Code workbench automation.
  - \`choreo-labs-demo-video-identity\`: marketing's motion identity for every video: the rules
    (SKILL.md), exact values (\`reference/tokens.json\`) and which built-in draws each animation
    (\`reference/components.md\`). Plan every overlay, explainer beat and transition against it.
    It is the same for everyone and read-only: the app restores it, so never edit it.
  - \`overlay-authoring\`: writing overlay components.
  - \`explainer-authoring\`: writing and placing explainer scenes.
  - One folder per product (e.g. \`wso2-integrator\`, the integrator) with page objects in \`pages/\`,
    verified flows in \`components/\` and reusable script portions in \`scripts/\`.
- Build scripts from the product's published script portions (\`list_script_portions\`) and its page
  objects. Code other tutorials would need too goes into the library as its own portion, not into
  the script; publish portions once a passing run verified them. Research the live UI only when a
  dry run fails, then fix the skill so the next tutorial doesn't need research.
- Dry-run before every recording. Never record a script that hasn't passed a dry run.
- When you learn something about a product, update its skill. Put lessons that apply to every
  tutorial in the sections below. Keep entries short and deduplicated.

## Conventions
- Video look: the demo-video identity. One ground (Mist or Blackout), Sora, Cobalt for what
  matters, signal orange only as a small dot or rule, nothing under 24 px, 7% margins, the
  bottom 15% left to captions, one pointer per target. The checks enforce it.
- Explainers: good motion graphics, relevant and relatable. Show the idea happening with the
  tutorial's own names and a picture the viewer already knows; never a slide of text.
- Narration: sentence case, second person ("you"), about 150 words per minute.
- Hold about 0.6–1 s after each click before the next action; 1–1.5 s after big screen changes.
- Step ids \`s1\`, \`s2\`, … in order; step titles are short imperative sentences.
- Workspace commits: \`skills(<product>): <what changed> [<product version>]\`,
  \`overlays: …\`, \`lessons: …\`. Never push.

## Learned lessons
<!-- The agent appends short, general lessons here after each tutorial. -->

## Gotchas
<!-- Product-agnostic pitfalls (timing, flaky UI patterns, recording issues). -->
`;

/** Tools a headless session may use without asking. Tightened as later steps add tools. */
export const WORKSPACE_SETTINGS = {
  permissions: {
    allow: [
      'Read',
      'Glob',
      'Grep',
      'Edit(./**)',
      'Write(./**)',
      'Bash(git status:*)',
      'Bash(git diff:*)',
      'Bash(git log:*)',
      'Bash(git add:*)',
      'Bash(git commit:*)',
      'mcp__studio',
    ],
    deny: ['Read(./**/.env)', 'Read(./**/.env.*)', 'Bash(git push:*)', 'WebFetch'],
  },
};

export const WORKSPACE_GITIGNORE = `# Large or generated media stays out of the knowledge base history.
projects/*/recordings/
projects/*/audio/
projects/*/output/
projects/*/.studio/
series/*/states/
.studio/
.DS_Store
`;

export const PRODUCTS = {
  products: [
    {
      id: 'wso2-integrator',
      name: 'WSO2 Integrator',
      type: 'vscode-app',
      app: '/Applications/WSO2 Integrator.app',
      skill: 'wso2-integrator',
      projectStructure: 'BI: root Ballerina.toml with [workspace] + one [package] folder per integration',
    },
  ],
};

/** How product terms are spoken in voice-overs (edited in Settings). */
export const PRONUNCIATIONS = {
  pronunciations: [{ term: 'WSO2', say: 'W S O two' }],
};

export const README_KEEP = (what: string) => `# ${what}\n\nManaged by Tutorial Studio.\n`;

export function projectClaudeMd(p: Project): string {
  return `# ${p.title}

Product: ${p.product}

## Goal
What the viewer should be able to do after watching.

## Audience
Who this tutorial is for and what they already know.

## Outline
The steps, once planned (one line each). Proposed explainers go here too.

## Constraints
Anything the agent must do or avoid (names, ports, things to blur, features to skip).

## Notes
Decisions made while producing this tutorial.
`;
}
