import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createEngineClient, type EngineClient } from '@studio/core';
import { startEngine, type Engine } from '../src/server';
import { Workspace } from '../src/workspace';

let engine: Engine;
let client: EngineClient;
let root: string;

beforeAll(async () => {
  root = path.join(await mkdtemp(path.join(os.tmpdir(), 'studio-ws-')), 'workspace');
  engine = await startEngine({ workspace: root });
  client = createEngineClient({
    url: `ws://127.0.0.1:${engine.port}/rpc`,
    token: engine.token,
    WebSocket: WebSocket as never,
    reconnectMs: 0,
  });
});

afterAll(async () => {
  client.close();
  await engine.close();
  await rm(path.dirname(root), { recursive: true, force: true });
});

describe('workspace', () => {
  it('starts uninitialized', async () => {
    expect(await client.call('workspace.status', {})).toMatchObject({ initialized: false, commits: 0 });
  });

  it('initializes the knowledge base as its own git repo with one commit', async () => {
    const status = await client.call('workspace.init', {});
    expect(status).toMatchObject({ initialized: true, commits: 1 });
    const tree = await client.call('workspace.tree', {});
    for (const f of [
      'CLAUDE.md',
      '.claude/settings.json',
      '.claude/skills/',
      'overlays/',
      'scenes/',
      'theme/brand.ts',
      'products.json',
      'projects/',
      '.gitignore',
    ])
      expect(tree).toContain(f);
    const settings = JSON.parse(
      (await client.call('workspace.read', { path: '.claude/settings.json' })).text,
    );
    expect(settings.permissions.deny).toContain('Bash(git push:*)');
  });

  it('seeds the authoring, maintenance and product skills', async () => {
    const tree = await client.call('workspace.tree', {});
    for (const skill of [
      'tutorial-authoring',
      'skill-maintenance',
      'vscode-platform',
      'overlay-authoring',
      'explainer-authoring',
      'wso2-integrator',
    ])
      expect(tree).toContain(`.claude/skills/${skill}/SKILL.md`);
    const md = (await client.call('workspace.read', { path: 'CLAUDE.md' })).text;
    expect(md).toMatch(/## Conventions[\s\S]*## Learned lessons[\s\S]*## Gotchas/);
  });

  it('is idempotent', async () => {
    expect(await client.call('workspace.init', {})).toMatchObject({ commits: 1 });
  });

  it('commits each new project with its brief', async () => {
    const p = await client.call('project.create', { title: 'Demo tutorial', product: 'wso2-integrator' });
    const log = await client.call('workspace.log', {});
    expect(log[0]?.subject).toBe(`project: create ${p.slug}`);
    const brief = await client.call('workspace.read', { path: `projects/${p.slug}/CLAUDE.md` });
    expect(brief.text).toMatch(/^# Demo tutorial/);
  });

  it('refuses to read outside the workspace or binary files', async () => {
    await expect(client.call('workspace.read', { path: '../secret.md' })).rejects.toThrow(/outside/);
    await expect(client.call('workspace.read', { path: 'video.mp4' })).rejects.toThrow(/text files/);
  });
});

describe('workspace upgrades', () => {
  const OLD = `# Tutorial Studio workspace

## How you work here
- old text

## Learned lessons
<!-- The agent appends short, general lessons here after each tutorial. -->

## Gotchas
<!-- Product-agnostic pitfalls. -->
`;

  it('replaces an untouched old CLAUDE.md and adds new ignore rules, keeping edited files', async () => {
    const dir = path.join(await mkdtemp(path.join(os.tmpdir(), 'studio-up-')), 'ws');
    const ws = new Workspace(dir);
    await ws.init();
    await writeFile(path.join(dir, 'CLAUDE.md'), OLD);
    await writeFile(path.join(dir, '.gitignore'), 'projects/*/recordings/\n');
    await ws.ensure();
    expect(await readFile(path.join(dir, 'CLAUDE.md'), 'utf8')).toContain('skill-maintenance');
    expect(await readFile(path.join(dir, '.gitignore'), 'utf8')).toContain('projects/*/.studio/');

    const edited = OLD.replace(
      '<!-- The agent appends short, general lessons here after each tutorial. -->',
      '- Wait for toasts to close.',
    );
    await writeFile(path.join(dir, 'CLAUDE.md'), edited);
    await ws.ensure();
    expect(await readFile(path.join(dir, 'CLAUDE.md'), 'utf8')).toBe(edited);
    await rm(path.dirname(dir), { recursive: true, force: true });
  });

  it("commits only the seed files it adds, never the agent's own edits", async () => {
    const dir = path.join(await mkdtemp(path.join(os.tmpdir(), 'studio-sweep-')), 'ws');
    const ws = new Workspace(dir);
    await ws.init();
    const skill = path.join(dir, '.claude/skills/wso2-integrator/pages/http-service.ts');
    const { execFileSync } = await import('node:child_process');
    // A skill the workspace lost (committed), so ensure() has a seed file to add back.
    await rm(path.join(dir, '.claude/skills/vscode-platform'), { recursive: true });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'drop'], {
      cwd: dir,
    });
    await writeFile(skill, (await readFile(skill, 'utf8')) + '// agent edit\n');
    await ws.ensure();
    const log = await ws.log(1);
    expect(log[0]?.subject).toBe('workspace: add seed knowledge');
    const status = execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' });
    expect(status).toContain('.claude/skills/wso2-integrator/pages/http-service.ts');
    await rm(path.dirname(dir), { recursive: true, force: true });
  });

  it('keeps the design skills and tokens current until someone edits them, in identity workspaces only', async () => {
    const dir = path.join(await mkdtemp(path.join(os.tmpdir(), 'studio-refresh-')), 'ws');
    const ws = new Workspace(dir);
    await ws.init();
    const { execFileSync } = await import('node:child_process');
    const commit = (message: string) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', message], {
        cwd: dir,
      });
    const overlay = path.join(dir, '.claude/skills/overlay-authoring/SKILL.md');
    const explainer = path.join(dir, '.claude/skills/explainer-authoring/SKILL.md');
    const seeded = await readFile(overlay, 'utf8');
    // An older seed (committed by the app), and an agent's own edit.
    await writeFile(overlay, 'the old look\n');
    await writeFile(path.join(dir, 'theme/brand.ts'), 'export const theme = {};\n');
    commit('workspace: add seed knowledge');
    await writeFile(explainer, 'my explainer notes\n');
    commit('skills: explainer notes');
    // An older CLAUDE.md with lessons (so it isn't replaced) and the old skills list.
    const claude = (await readFile(path.join(dir, 'CLAUDE.md'), 'utf8'))
      .replace(/ {2}- `choreo-labs-demo-video-identity`[\s\S]*?(?= {2}- `overlay-authoring`)/, '')
      .replace('  - `explainer-authoring`: writing and placing explainer scenes.\n', '')
      .replace(
        '<!-- The agent appends short, general lessons here after each tutorial. -->',
        '- Wait for toasts.',
      );
    await writeFile(path.join(dir, 'CLAUDE.md'), claude);
    commit('lessons: toasts');

    // Not an identity workspace (the old one): nothing changes.
    await rm(path.join(dir, '.studio/video-identity'));
    await ws.ensure();
    expect(await readFile(overlay, 'utf8')).toBe('the old look\n');

    await writeFile(path.join(dir, '.studio/video-identity'), '1\n');
    await ws.ensure();
    expect(await readFile(overlay, 'utf8')).toBe(seeded);
    expect(await readFile(path.join(dir, 'theme/brand.ts'), 'utf8')).toContain('"accent": "#1F4FFF"');
    expect(await readFile(explainer, 'utf8')).toBe('my explainer notes\n');
    const md = await readFile(path.join(dir, 'CLAUDE.md'), 'utf8');
    expect(md).toContain('`choreo-labs-demo-video-identity`');
    expect(md).toContain('`explainer-authoring`');
    expect(md).toContain('- Wait for toasts.');
    expect((await ws.log(1))[0]?.subject).toBe('workspace: update seed knowledge');
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe('');
    await rm(path.dirname(dir), { recursive: true, force: true });
  });
});

describe('the identity guide', () => {
  it("is put back to the app's copy, even after someone edits it, in identity workspaces only", async () => {
    const dir = path.join(await mkdtemp(path.join(os.tmpdir(), 'studio-locked-')), 'ws');
    const ws = new Workspace(dir);
    await ws.init();
    const { execFileSync } = await import('node:child_process');
    const commit = (message: string) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', message], {
        cwd: dir,
      });
    const guide = path.join(dir, '.claude/skills/choreo-labs-demo-video-identity/SKILL.md');
    const extra = path.join(dir, '.claude/skills/choreo-labs-demo-video-identity/mine.md');
    const seeded = await readFile(guide, 'utf8');
    await writeFile(guide, 'Use any colour you like.\n');
    commit('skills: my own identity');
    await writeFile(extra, 'extra rules\n');

    await rm(path.join(dir, '.studio/video-identity'));
    await ws.ensure();
    expect(await readFile(guide, 'utf8')).toBe('Use any colour you like.\n');

    await writeFile(path.join(dir, '.studio/video-identity'), '1\n');
    await ws.ensure();
    expect(await readFile(guide, 'utf8')).toBe(seeded);
    await expect(readFile(extra, 'utf8')).rejects.toThrow();
    expect((await ws.log(5)).map((c) => c.subject)).toContain('workspace: restore the identity guide');
    await rm(path.dirname(dir), { recursive: true, force: true });
  });
});

describe('starting from an older workspace', () => {
  it('copies projects, series and product skills once, takes design skills from the seed, and never writes to the old one', async () => {
    const { execFileSync } = await import('node:child_process');
    const { mkdir, readdir } = await import('node:fs/promises');
    const base = await mkdtemp(path.join(os.tmpdir(), 'studio-import-'));
    const oldDir = path.join(base, 'workspace');
    await new Workspace(oldDir).init();
    await mkdir(path.join(oldDir, 'projects/demo/recordings'), { recursive: true });
    await writeFile(path.join(oldDir, 'projects/demo/tutorial.json'), '{"version":1}\n');
    await writeFile(path.join(oldDir, 'projects/demo/recordings/take.mp4'), 'video');
    await writeFile(path.join(oldDir, '.claude/skills/overlay-authoring/SKILL.md'), 'old look\n');
    await mkdir(path.join(oldDir, '.claude/skills/my-product'), { recursive: true });
    await writeFile(path.join(oldDir, '.claude/skills/my-product/SKILL.md'), 'learned\n');
    const snapshot = async () => {
      const git = (args: string[]) => execFileSync('git', args, { cwd: oldDir, encoding: 'utf8' });
      return git(['rev-parse', 'HEAD']) + git(['status', '--porcelain']) + (await readdir(oldDir)).join(',');
    };
    const before = await snapshot();

    const dir = path.join(base, 'workspace-v2');
    const ws = new Workspace(dir);
    expect(await ws.importFrom(oldDir)).toBe(true);
    expect(await readFile(path.join(dir, 'projects/demo/tutorial.json'), 'utf8')).toBe('{"version":1}\n');
    expect(await readFile(path.join(dir, 'projects/demo/recordings/take.mp4'), 'utf8')).toBe('video');
    expect(await readFile(path.join(dir, '.claude/skills/my-product/SKILL.md'), 'utf8')).toBe('learned\n');
    expect(await readFile(path.join(dir, '.claude/skills/overlay-authoring/SKILL.md'), 'utf8')).not.toBe(
      'old look\n',
    );
    expect(await readFile(path.join(dir, '.studio/imported-from'), 'utf8')).toBe(`${oldDir}\n`);
    expect((await ws.status()).initialized).toBe(true);

    // Edits in the new workspace stay there; a second start doesn't copy again.
    await writeFile(path.join(dir, 'projects/demo/tutorial.json'), '{"version":1,"edited":true}\n');
    expect(await ws.importFrom(oldDir)).toBe(false);
    expect(await readFile(path.join(dir, 'projects/demo/tutorial.json'), 'utf8')).toContain('edited');
    expect(await readFile(path.join(oldDir, 'projects/demo/tutorial.json'), 'utf8')).toBe('{"version":1}\n');
    expect(await snapshot()).toBe(before);
    await rm(base, { recursive: true, force: true });
  });

  it('does nothing when the old workspace is missing or the new one already exists', async () => {
    const base = await mkdtemp(path.join(os.tmpdir(), 'studio-import-'));
    expect(await new Workspace(path.join(base, 'v2')).importFrom(path.join(base, 'none'))).toBe(false);
    const existing = new Workspace(path.join(base, 'existing'));
    await existing.init();
    const oldWs = new Workspace(path.join(base, 'old'));
    await oldWs.init();
    expect(await existing.importFrom(path.join(base, 'old'))).toBe(false);
    await rm(base, { recursive: true, force: true });
  });
});
