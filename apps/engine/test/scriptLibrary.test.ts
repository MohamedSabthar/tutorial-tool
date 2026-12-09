import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { libraryImports, productSkill, ScriptLibrary } from '../src/scriptLibrary';

const OPEN_CHAT = `/** Opens the agent's chat panel. */
export async function openChat(page: Page) {
  await page.getByRole('button', { name: 'Chat' }).click();
}`;
const MCP_UP = `export async function mcpIsUp(url: string): Promise<boolean> {
  return fetch(url).then((r) => r.ok).catch(() => false);
}`;

const script = (names: string[], module = 'agent') =>
  `import { ${names.join(', ')} } from '../../.claude/skills/agent-builder/scripts/${module}';\nexport const steps = [];\n`;

describe('ScriptLibrary', () => {
  let ws: string;
  let lib: ScriptLibrary;
  const projects = () => path.join(ws, 'projects');
  const project = async (slug: string, src: string) => {
    await mkdir(path.join(projects(), slug), { recursive: true });
    await writeFile(path.join(projects(), slug, 'script.spec.ts'), src);
  };
  beforeEach(async () => {
    ws = await mkdtemp(path.join(os.tmpdir(), 'lib-'));
    lib = new ScriptLibrary(ws, 'agent-builder');
  });
  afterEach(() => rm(ws, { recursive: true, force: true }));

  it('saves portions into a module, one exported declaration each, with their imports', async () => {
    await lib.save({
      module: 'agent',
      name: 'openChat',
      code: OPEN_CHAT,
      kind: 'step',
      summary: 'Opens the chat panel',
      imports: ["import type { Page } from 'playwright'"],
    });
    const v = await lib.save({
      module: 'agent',
      name: 'mcpIsUp',
      code: MCP_UP,
      kind: 'check',
      summary: 'MCP server up?',
    });
    expect(v).toMatchObject({ status: 'draft', state: 'draft, not verified yet', missing: false });
    expect(v.importLine).toBe("import { mcpIsUp } from '../../.claude/skills/agent-builder/scripts/agent';");
    const src = await readFile(path.join(lib.dir, 'agent.ts'), 'utf8');
    expect(src).toContain("import type { Page } from 'playwright';");
    expect(src.indexOf('openChat')).toBeLessThan(src.indexOf('mcpIsUp'));
    // Replacing one portion leaves the other alone.
    await lib.save({
      module: 'agent',
      name: 'openChat',
      code: OPEN_CHAT.replace("'Chat'", "'Open chat'"),
      kind: 'step',
      summary: 'Opens the chat panel',
    });
    const again = await readFile(path.join(lib.dir, 'agent.ts'), 'utf8');
    expect(again).toContain("'Open chat'");
    expect(again.match(/export async function openChat/g)).toHaveLength(1);
    expect(again).toContain('export async function mcpIsUp');
  });

  it('refuses code that is not one exported declaration of that name, or does not parse', async () => {
    await expect(
      lib.save({ module: 'agent', name: 'openChat', code: MCP_UP, kind: 'step', summary: 'x' }),
    ).rejects.toThrow(/exactly one exported declaration named openChat/);
    await expect(
      lib.save({
        module: 'agent',
        name: 'openChat',
        code: `${OPEN_CHAT}\n${MCP_UP}`,
        kind: 'step',
        summary: 'x',
      }),
    ).rejects.toThrow(/found: openChat, mcpIsUp/);
    await expect(
      lib.save({ module: 'Agent', name: 'openChat', code: OPEN_CHAT, kind: 'step', summary: 'x' }),
    ).rejects.toThrow(/kebab-case/);
  });

  it('publishes only code a passing run verified; a change needs a new run', async () => {
    await lib.save({
      module: 'agent',
      name: 'openChat',
      code: OPEN_CHAT,
      kind: 'step',
      summary: 'Opens the chat panel',
    });
    await expect(lib.publish('openChat')).rejects.toThrow(/no passing run/);
    expect(await lib.verify(script(['openChat']), { slug: 'part-1', mode: 'dry' })).toEqual(['openChat']);
    expect((await lib.list())[0]!.state).toBe('verified, ready to publish');
    expect((await lib.publish('openChat')).state).toBe('published');
    // Edited: still published (scripts import the live code), but it needs a run to publish again.
    await lib.save({
      module: 'agent',
      name: 'openChat',
      code: OPEN_CHAT.replace('click()', 'click({ force: true })'),
      kind: 'step',
      summary: 'Opens the chat panel',
    });
    expect((await lib.list())[0]!.state).toMatch(/^published, changed since: needs a passing run/);
    await expect(lib.publish('openChat')).rejects.toThrow(/no passing run/);
  });

  it("counts a change to the module's private helpers as a change to its portions", async () => {
    await lib.save({ module: 'agent', name: 'openChat', code: OPEN_CHAT, kind: 'step', summary: 's' });
    await lib.verify(script(['openChat']), { slug: 'p', mode: 'record' });
    const file = path.join(lib.dir, 'agent.ts');
    await writeFile(file, (await readFile(file, 'utf8')) + '\nconst TIMEOUT = 5000;\n');
    expect((await lib.list())[0]!.state).toBe('draft, not verified yet');
  });

  it('lists who uses a portion; delete is refused while used, retire keeps it', async () => {
    await lib.save({ module: 'agent', name: 'openChat', code: OPEN_CHAT, kind: 'step', summary: 's' });
    await lib.save({ module: 'agent', name: 'mcpIsUp', code: MCP_UP, kind: 'check', summary: 's' });
    await project('part-2', script(['openChat']));
    await project('part-1', script(['openChat']));
    const list = await lib.list(projects());
    expect(list.find((p) => p.name === 'openChat')!.usedBy).toEqual(['part-1', 'part-2']);
    await expect(lib.remove('openChat', projects())).rejects.toThrow(
      /imported by part-1, part-2: retire it instead/,
    );
    await lib.retire('openChat', 'The chat opens by itself since 1.2');
    expect((await lib.list())[0]).toMatchObject({ name: 'mcpIsUp' });
    expect((await lib.list()).find((p) => p.name === 'openChat')).toMatchObject({
      state: 'retired',
      note: 'The chat opens by itself since 1.2',
    });
    // Unused: deleted with its code.
    await lib.remove('mcpIsUp', projects());
    const src = await readFile(path.join(lib.dir, 'agent.ts'), 'utf8');
    expect(src).not.toContain('mcpIsUp');
    expect(src).toContain('openChat');
  });

  it('shows exported code nobody catalogued, and catalogues it when a run uses it', async () => {
    await mkdir(lib.dir, { recursive: true });
    await writeFile(path.join(lib.dir, 'services.ts'), `/** Is the MCP server up? */\n${MCP_UP}\n`);
    expect(await lib.list()).toEqual([
      expect.objectContaining({
        name: 'mcpIsUp',
        module: 'services',
        summary: 'Is the MCP server up?',
        updated: '',
      }),
    ]);
    await lib.verify(script(['mcpIsUp'], 'services'), { slug: 'p', mode: 'dry' });
    expect((await lib.list())[0]).toMatchObject({ state: 'verified, ready to publish', kind: 'helper' });
  });
});

describe('ScriptLibrary verification', () => {
  it('also verifies the library code an imported portion calls, in its module or a sibling', async () => {
    const ws = await mkdtemp(path.join(os.tmpdir(), 'lib-'));
    const lib = new ScriptLibrary(ws, 'agent-builder');
    await lib.save({
      module: 'runtime',
      name: 'findUp',
      code: 'export function findUp(a: string) {\n  return a;\n}',
      kind: 'helper',
      summary: 'finds',
    });
    await lib.save({
      module: 'runtime',
      name: 'unused',
      code: 'export const unused = 1;',
      kind: 'helper',
      summary: 'not called',
    });
    await lib.save({
      module: 'mocks',
      name: 'URL',
      code: "export const URL = 'x';",
      kind: 'helper',
      summary: 'url',
    });
    await lib.save({
      module: 'mocks',
      name: 'ensure',
      code: '/** Uses findUp. */\nexport function ensure() {\n  return findUp(URL);\n}',
      kind: 'setup',
      summary: 'ensures',
      imports: ["import { findUp } from './runtime'"],
    });
    const done = await lib.verify(script(['ensure'], 'mocks'), { slug: 'p', mode: 'dry' });
    expect(done.sort()).toEqual(['URL', 'ensure', 'findUp']);
    expect((await lib.list()).find((p) => p.name === 'unused')!.state).toBe('draft, not verified yet');
    await rm(ws, { recursive: true, force: true });
  });
});

describe('libraryImports and productSkill', () => {
  it("reads a script's imports from the product's library only", () => {
    const src = [
      "import { a, b as c } from '../../.claude/skills/agent-builder/scripts/agent';",
      "import { d } from '../../.claude/skills/agent-builder/scripts/services.ts';",
      "import { e } from '../../.claude/skills/agent-builder/pages/agent';",
      "import { f } from '../../.claude/skills/other/scripts/agent';",
    ].join('\n');
    expect(libraryImports(src, 'agent-builder')).toEqual([
      { module: 'agent', names: ['a', 'b'] },
      { module: 'services', names: ['d'] },
    ]);
  });

  it('maps a product to its skill folder', async () => {
    const ws = await mkdtemp(path.join(os.tmpdir(), 'prod-'));
    await writeFile(
      path.join(ws, 'products.json'),
      JSON.stringify({ products: [{ id: 'x', skill: 'x-skill' }] }),
    );
    expect(await productSkill(ws, 'x')).toBe('x-skill');
    expect(await productSkill(ws, 'y')).toBe('y');
    await rm(ws, { recursive: true, force: true });
  });
});
