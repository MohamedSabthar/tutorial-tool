import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { RpcError } from '@studio/core';
import {
  PRODUCTS,
  PRONUNCIATIONS,
  README_KEEP,
  WORKSPACE_CLAUDE_MD,
  WORKSPACE_GITIGNORE,
  WORKSPACE_SETTINGS,
} from './templates';
import { THEME_TS } from './identityTokens';

const run = promisify(execFile);

/** Seed knowledge (skills, reference projects) shipped with the app, copied into new workspaces. */
export const SEED_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed/workspace');

/** Written once a workspace has been started from an older one; holds the old folder's path. */
const IMPORT_MARKER = '.studio/imported-from';
/** What `importFrom` copies: the projects and everything the agent and the user built up. */
const IMPORTED = [
  'CLAUDE.md',
  'products.json',
  'pronunciations.json',
  'projects',
  'series',
  'overlays',
  'scenes',
  '.studio',
];
/** Skills that teach the old video look; the new workspace takes these from the seed instead. */
const REPLACED_SKILLS = ['overlay-authoring', 'explainer-authoring'];
/**
 * Seed files the app keeps current: the design skills and the identity's tokens. A newer seed
 * replaces the workspace's copy while only the app has ever committed it; once the agent or the
 * user edits one, theirs wins.
 */
const MANAGED_SKILLS = [...REPLACED_SKILLS, 'choreo-labs-demo-video-identity'];
const MANAGED_FILES = ['theme/brand.ts'];
/**
 * Skills that are the same for everyone and never edited in a workspace: the app's copy is put
 * back whenever the workspace is checked (the agent's file tools are refused them too).
 */
export const LOCKED_SKILLS = ['choreo-labs-demo-video-identity'];
/** Commits the app makes to seed files (anything else is someone's edit). */
const SEED_COMMITS = new Set([
  'workspace: initialize knowledge base',
  'workspace: add seed knowledge',
  'workspace: update seed knowledge',
]);
/**
 * Marks a workspace made for the demo-video identity (a new one; one imported from the old
 * workspace has the import marker). Only these get managed files refreshed: the old workspace,
 * if this engine is ever pointed at it, keeps the skills the old look needs.
 */
const IDENTITY_MARKER = '.studio/video-identity';

export interface WorkspaceStatus {
  path: string;
  initialized: boolean;
  head: string | null;
  commits: number;
}

export interface CommitInfo {
  hash: string;
  date: string;
  subject: string;
}

/**
 * The workspace is its own git repository, so Claude Code's CLAUDE.md and skill lookup
 * (which walks up to the repository root) stops at the workspace, and every knowledge
 * change the agent makes is a reviewable commit.
 */
export class Workspace {
  constructor(readonly root: string) {}

  async status(): Promise<WorkspaceStatus> {
    const initialized = await exists(path.join(this.root, '.git'));
    if (!initialized) return { path: this.root, initialized, head: null, commits: 0 };
    const head = await this.git(['rev-parse', '--short', 'HEAD']).catch(() => null);
    const count = await this.git(['rev-list', '--count', 'HEAD']).catch(() => '0');
    return { path: this.root, initialized, head, commits: Number(count) };
  }

  /** Creates the folder layout and the initial commit. Safe to call again: existing files are kept. */
  async init(): Promise<WorkspaceStatus> {
    await mkdir(this.root, { recursive: true });
    const files: [string, string][] = [
      ['CLAUDE.md', WORKSPACE_CLAUDE_MD],
      ['.claude/settings.json', JSON.stringify(WORKSPACE_SETTINGS, null, 2) + '\n'],
      ['.claude/skills/README.md', README_KEEP('Skills: one folder per product and per authoring topic')],
      ['overlays/README.md', README_KEEP('Shared overlay components')],
      ['scenes/README.md', README_KEEP('Shared explainer scenes')],
      ['theme/brand.ts', THEME_TS()],
      ['products.json', JSON.stringify(PRODUCTS, null, 2) + '\n'],
      ['pronunciations.json', JSON.stringify(PRONUNCIATIONS, null, 2) + '\n'],
      ['projects/README.md', README_KEEP('Tutorial projects')],
      ['.gitignore', WORKSPACE_GITIGNORE],
    ];
    for (const [rel, content] of files) {
      const file = path.join(this.root, rel);
      if (await exists(file)) continue;
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, content);
    }
    await this.copySeed();
    if (!(await exists(path.join(this.root, '.git')))) {
      await this.git(['init', '-q', '-b', 'main']);
      await mkdir(path.join(this.root, path.dirname(IDENTITY_MARKER)), { recursive: true });
      await writeFile(path.join(this.root, IDENTITY_MARKER), '1\n');
    }
    await this.commit('workspace: initialize knowledge base');
    return this.status();
  }

  /**
   * Starts this workspace as a copy of an older one (the pre-video-identity workspace), once.
   * The old folder is only read: files are cloned (copy-on-write on APFS, so a 40 GB
   * workspace costs no disk space), and edits here never reach it. The design skills are not
   * copied, so this workspace gets the current ones from the seed; everything else the agent
   * learned (product skills, lessons in CLAUDE.md) comes along. Returns whether it copied.
   */
  async importFrom(oldRoot: string): Promise<boolean> {
    const from = path.resolve(oldRoot);
    if (from === path.resolve(this.root)) return false;
    if (await exists(path.join(this.root, IMPORT_MARKER))) return false;
    if ((await this.status()).initialized) return false;
    if (!(await exists(path.join(from, '.git')))) return false;
    await mkdir(this.root, { recursive: true });
    const clone = async (rel: string) => {
      const src = path.join(from, rel);
      const dst = path.join(this.root, rel);
      await mkdir(path.dirname(dst), { recursive: true });
      // Node's fs.cp ignores the clone flag for folders and copies every byte; macOS cp -c
      // clones (clonefile), which is instant and takes no space. A trailing slash copies a
      // folder's contents into dst whether or not dst exists yet.
      if (process.platform === 'darwin') {
        const dir = (await stat(src)).isDirectory();
        const ok = await run('/bin/cp', ['-c', '-p', ...(dir ? ['-R', `${src}/`] : [src]), dst]).then(
          () => true,
          () => false,
        );
        if (ok) return;
      }
      await cp(src, dst, {
        recursive: true,
        force: true,
        preserveTimestamps: true,
        mode: constants.COPYFILE_FICLONE,
      });
    };
    for (const rel of IMPORTED) if (await exists(path.join(from, rel))) await clone(rel);
    const skills = path.join(from, '.claude/skills');
    if (await exists(skills))
      for (const e of await readdir(skills, { withFileTypes: true }))
        if (!REPLACED_SKILLS.includes(e.name)) await clone(`.claude/skills/${e.name}`);
    await mkdir(path.join(this.root, path.dirname(IMPORT_MARKER)), { recursive: true });
    await writeFile(path.join(this.root, IMPORT_MARKER), `${from}\n`);
    await this.init();
    return true;
  }

  /** Initializes if needed and adds any seed files the workspace doesn't have yet. */
  async ensure(): Promise<void> {
    if (!(await this.status()).initialized) {
      await this.init();
      return;
    }
    // Commit only what this added: anything else in the workspace (the agent's own skill
    // edits, scripts) is committed by whoever made it, with its own message.
    const added = await this.copySeed();
    if (await this.ensureIgnored()) added.push('.gitignore');
    if (await this.upgradeClaudeMd()) added.push('CLAUDE.md');
    if (added.length) await this.commit('workspace: add seed knowledge', added);
    const restored = await this.restoreLocked();
    if (restored.length) await this.commit('workspace: restore the identity guide', restored);
    const updated = await this.refreshManaged();
    if (await this.addSkillsToClaudeMd()) updated.push('CLAUDE.md');
    if (updated.length) await this.commit('workspace: update seed knowledge', updated);
  }

  /** Whether this workspace follows the demo-video identity (see IDENTITY_MARKER). */
  private async identityEra(): Promise<boolean> {
    return (
      (await exists(path.join(this.root, IDENTITY_MARKER))) ||
      (await exists(path.join(this.root, IMPORT_MARKER)))
    );
  }

  /**
   * Puts the locked skills back to the app's copy: changed or missing files rewritten, extra
   * files removed. Returns the paths it touched.
   */
  private async restoreLocked(): Promise<string[]> {
    if (!(await this.identityEra())) return [];
    const out: string[] = [];
    for (const skill of LOCKED_SKILLS) {
      const dir = `.claude/skills/${skill}`;
      if (!(await exists(path.join(SEED_DIR, dir)))) continue;
      const files = async (root: string, rel: string): Promise<string[]> => {
        const entries = await readdir(path.join(root, rel), { withFileTypes: true }).catch(() => []);
        const found: string[] = [];
        for (const e of entries) {
          const child = `${rel}/${e.name}`;
          if (e.isDirectory()) found.push(...(await files(root, child)));
          else found.push(child);
        }
        return found;
      };
      const wanted = await files(SEED_DIR, dir);
      for (const rel of wanted) {
        const content = await readFile(path.join(SEED_DIR, rel));
        const file = path.join(this.root, rel);
        const have = await readFile(file).catch(() => null);
        if (have?.equals(content)) continue;
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, content);
        out.push(rel);
      }
      const keep = new Set(wanted);
      let removed = false;
      for (const rel of await files(this.root, dir))
        if (!keep.has(rel)) {
          await rm(path.join(this.root, rel), { force: true });
          removed = true;
        }
      // The folder, not the removed files: one that was never committed matches no pathspec.
      if (removed) out.push(dir);
    }
    return out;
  }

  /**
   * Brings managed seed files up to date where only the app has committed them and nothing is
   * pending in them. Returns the paths it rewrote.
   */
  private async refreshManaged(): Promise<string[]> {
    if (!(await this.identityEra())) return [];
    const wanted = new Map<string, Buffer | string>();
    for (const skill of MANAGED_SKILLS) {
      const dir = `.claude/skills/${skill}`;
      if (!(await exists(path.join(SEED_DIR, dir)))) continue;
      const walk = async (rel: string): Promise<void> => {
        for (const e of await readdir(path.join(SEED_DIR, rel), { withFileTypes: true })) {
          const child = `${rel}/${e.name}`;
          if (e.isDirectory()) await walk(child);
          else wanted.set(child, await readFile(path.join(SEED_DIR, child)));
        }
      };
      await walk(dir);
    }
    for (const rel of MANAGED_FILES) if (rel === 'theme/brand.ts') wanted.set(rel, THEME_TS());
    const out: string[] = [];
    for (const [rel, content] of wanted) {
      const file = path.join(this.root, rel);
      const have = await readFile(file).catch(() => null);
      if (!have || have.equals(Buffer.from(content))) continue;
      if (await this.git(['status', '--porcelain', '--', rel])) continue;
      const subjects = (await this.git(['log', '--format=%s', '--', rel])).split('\n').filter(Boolean);
      if (!subjects.length || subjects.some((x) => !SEED_COMMITS.has(x))) continue;
      await writeFile(file, content);
      out.push(rel);
    }
    return out;
  }

  /** Adds the identity and explainer skills to an older CLAUDE.md's skills list. */
  private async addSkillsToClaudeMd(): Promise<boolean> {
    if (!(await this.identityEra())) return false;
    const file = path.join(this.root, 'CLAUDE.md');
    const text = await readFile(file, 'utf8').catch(() => null);
    if (!text || text.includes('choreo-labs-demo-video-identity')) return false;
    const anchor = '  - `overlay-authoring`: writing overlay components.\n';
    if (!text.includes(anchor)) return false;
    const lines = WORKSPACE_CLAUDE_MD.split('\n');
    const start = lines.findIndex((l) => l.includes('`choreo-labs-demo-video-identity`'));
    let end = start + 1;
    while (lines[end]?.startsWith('    ')) end++;
    const identity = `${lines.slice(start, end).join('\n')}\n`;
    const explainer = text.includes('`explainer-authoring`')
      ? ''
      : '  - `explainer-authoring`: writing and placing explainer scenes.\n';
    await writeFile(file, text.replace(anchor, `${identity}${anchor}${explainer}`));
    return true;
  }

  /**
   * Replaces a workspace CLAUDE.md still identical in substance to an older template (no lessons
   * or gotchas added, no skills map yet). Anything the agent or the user wrote is kept.
   */
  private async upgradeClaudeMd(): Promise<boolean> {
    const file = path.join(this.root, 'CLAUDE.md');
    const text = await readFile(file, 'utf8').catch(() => null);
    if (!text || text.includes('skill-maintenance')) return false;
    const after = (heading: string) =>
      text
        .split(heading)[1]
        ?.split('\n## ')[0]
        ?.replace(/<!--[\s\S]*?-->/g, '')
        .trim();
    if (after('## Learned lessons') || after('## Gotchas')) return false;
    if (!text.startsWith('# Tutorial Studio workspace')) return false;
    await writeFile(file, WORKSPACE_CLAUDE_MD);
    return true;
  }

  /** Adds ignore rules introduced after this workspace was created. */
  private async ensureIgnored(): Promise<boolean> {
    const file = path.join(this.root, '.gitignore');
    const text = await readFile(file, 'utf8').catch(() => '');
    const have = new Set(text.split('\n').map((l) => l.trim()));
    const missing = WORKSPACE_GITIGNORE.split('\n').filter((l) => l && !l.startsWith('#') && !have.has(l));
    if (!missing.length) return false;
    await writeFile(file, `${text.replace(/\n?$/, '\n')}${missing.join('\n')}\n`);
    return true;
  }

  /** Copies seed files without overwriting anything (agent-updated skills win). Returns the added paths. */
  private async copySeed(): Promise<string[]> {
    if (!(await exists(SEED_DIR))) return [];
    const added: string[] = [];
    const walk = async (rel: string): Promise<void> => {
      for (const e of await readdir(path.join(SEED_DIR, rel), { withFileTypes: true })) {
        const child = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) await walk(child);
        else if (!(await exists(path.join(this.root, child)))) {
          await mkdir(path.dirname(path.join(this.root, child)), { recursive: true });
          await cp(path.join(SEED_DIR, child), path.join(this.root, child));
          added.push(child);
        }
      }
    };
    await walk('');
    return added;
  }

  /** Stages everything (or only `paths`) and commits if anything changed. Returns the new short hash, or null. */
  async commit(message: string, paths?: string[]): Promise<string | null> {
    const spec = paths?.length ? ['--', ...paths] : [];
    await this.git(['add', '-A', ...spec]);
    const staged = await this.git(['diff', '--cached', '--name-only', ...spec]);
    if (!staged.trim()) return null;
    // Commit exactly the staged files: a given path may match nothing git knows (an emptied,
    // never-tracked folder), which a pathspec on `git commit` rejects.
    const files = paths?.length ? ['--', ...staged.split('\n').filter(Boolean)] : [];
    await this.git([...(await this.identity()), 'commit', '-q', '-m', message, ...files]);
    return this.git(['rev-parse', '--short', 'HEAD']);
  }

  async log(limit = 20): Promise<CommitInfo[]> {
    if (!(await this.status()).initialized) return [];
    const out = await this.git(['log', `-${limit}`, '--format=%h%x09%cI%x09%s']).catch(() => '');
    return out
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [hash = '', date = '', subject = ''] = line.split('\t');
        return { hash, date, subject };
      });
  }

  /** Relative file paths, depth-limited, without .git and ignored media folders. */
  async tree(maxDepth = 4): Promise<string[]> {
    const out: string[] = [];
    const walk = async (dir: string, depth: number) => {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const e of entries) {
        if (e.name === '.git' || e.name === 'node_modules' || e.name === '.DS_Store') continue;
        const abs = path.join(dir, e.name);
        const rel = path.relative(this.root, abs);
        if (e.isDirectory()) {
          out.push(rel + '/');
          if (depth < maxDepth && !/(^|\/)(recordings|audio|output)$/.test(rel)) await walk(abs, depth + 1);
        } else out.push(rel);
      }
    };
    await walk(this.root, 1);
    return out;
  }

  /** Reads a small text file inside the workspace. */
  async read(rel: string): Promise<string> {
    const file = path.resolve(this.root, rel);
    if (!file.startsWith(this.root + path.sep))
      throw new RpcError('path is outside the workspace', 'bad_request');
    if (!/\.(md|json|ts|tsx|txt|ya?ml|jsonl)$/.test(file) && path.basename(file) !== '.gitignore')
      throw new RpcError('only text files can be read', 'bad_request');
    try {
      const text = await readFile(file, 'utf8');
      return text.length > 200_000 ? text.slice(0, 200_000) + '\n… (truncated)' : text;
    } catch {
      throw new RpcError(`no file "${rel}"`, 'not_found');
    }
  }

  private async git(args: string[]): Promise<string> {
    const { stdout } = await run('git', args, { cwd: this.root });
    return stdout.trim();
  }

  /** Uses the user's git identity, or a local one if none is configured. */
  private async identity(): Promise<string[]> {
    const name = await this.git(['config', 'user.name']).catch(() => '');
    const email = await this.git(['config', 'user.email']).catch(() => '');
    const args: string[] = [];
    if (!name) args.push('-c', 'user.name=Tutorial Studio');
    if (!email) args.push('-c', 'user.email=tutorial-studio@localhost');
    return args;
  }
}

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}
