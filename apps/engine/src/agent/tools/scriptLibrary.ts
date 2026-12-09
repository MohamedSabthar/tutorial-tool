import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { PortionKind, productSkill, ScriptLibrary, type PortionView } from '../../scriptLibrary';
import { fail, json, type ToolContext } from './context';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const product = z
  .string()
  .optional()
  .describe("Product id (products.json); defaults to this project's product");

/**
 * The product's script library: reusable portions of recording scripts (one exported function
 * or constant each) that the agent catalogues, publishes when a passing run has proved them,
 * retires and deletes, so later tutorials import them instead of writing them again.
 */
export function scriptLibraryTools(ctx: ToolContext) {
  const library = async (id?: string) => {
    const p = id ?? (await ctx.store.open(ctx.slug)).project.product;
    return new ScriptLibrary(ctx.store.workspace, await productSkill(ctx.store.workspace, p));
  };
  const brief = (p: PortionView) => ({
    name: p.name,
    module: p.module,
    kind: p.kind,
    summary: p.summary,
    signature: p.signature,
    state: p.state,
    ...(p.note ? { note: p.note } : {}),
    ...(p.missing ? { missing: 'catalogued but not in its module any more' } : {}),
    usedBy: p.usedBy,
    import: p.importLine,
  });
  return [
    tool(
      'list_script_portions',
      "List the product's script library: reusable portions of recording scripts (setup off camera, on-camera steps, checks, helpers), each one exported function or constant, with its signature, what it does, its state (published, verified and ready to publish, draft, changed since published, retired), the projects that import it and the import line to use. Read it before writing a script: import published portions instead of writing the same code again. Read a portion's code in .claude/skills/<skill>/scripts/<module>.ts.",
      { product, all: z.boolean().optional().describe('Include retired portions') },
      async ({ product: id, all }) => {
        try {
          const lib = await library(id);
          const list = (await lib.list(ctx.store.root)).filter((p) => all || p.status !== 'retired');
          return json({
            skill: lib.skill,
            folder: `.claude/skills/${lib.skill}/scripts`,
            portions: list.map(brief),
          });
        } catch (e) {
          return fail(message(e));
        }
      },
    ),
    tool(
      'save_script_portion',
      "Add or replace one reusable portion in the product's script library: `code` is exactly one exported declaration named `name` (a function, or a constant), with a doc comment, parameters for what varies between tutorials (labels, names, cue words; never secrets: read keys from the environment or ~/.config at run time) and no project-specific values. `imports` lists the import lines it needs (page objects by relative path from the scripts folder, e.g. \"import { agentTree } from '../pages/agent'\"). Kinds: setup (off camera, in `setup`), step (on camera, a step's actions through tut), check (is something ready), helper. A new portion is a draft; it is verified when a full dry run or recording of a script importing it passes, and then you can publish it. Changing published code keeps it in use (every importing script runs the new code) but it needs a passing run to publish again, so keep changes compatible.",
      {
        product,
        module: z
          .string()
          .describe('kebab-case module name grouping related portions, e.g. "agent-chat", "services"'),
        name: z.string(),
        kind: PortionKind,
        summary: z.string().min(5).describe('One line: what it does and when to use it'),
        code: z.string(),
        imports: z.array(z.string()).optional(),
      },
      async ({ product: id, ...input }) => {
        try {
          const p = await (await library(id)).save(input);
          return json({
            saved: brief(p),
            next: 'Import it in the script (import line above); a passing full run verifies it.',
          });
        } catch (e) {
          return fail(message(e));
        }
      },
    ),
    tool(
      'publish_script_portion',
      'Publish a library portion so later tutorials reuse it. Only code a passing full run verified can be published (list_script_portions shows "verified, ready to publish").',
      { product, name: z.string(), module: z.string().optional() },
      async ({ product: id, name, module }) => {
        try {
          return json({ published: brief(await (await library(id)).publish(name, module)) });
        } catch (e) {
          return fail(message(e));
        }
      },
    ),
    tool(
      'retire_script_portion',
      "Retire a library portion that is wrong for the product now (changed UI, a better portion): it stays in its module so the scripts that import it still run, but it is listed as retired, with your note, and isn't used again.",
      { product, name: z.string(), module: z.string().optional(), note: z.string().min(5) },
      async ({ product: id, name, module, note }) => {
        try {
          await (await library(id)).retire(name, note, module);
          return json({ retired: name });
        } catch (e) {
          return fail(message(e));
        }
      },
    ),
    tool(
      'delete_script_portion',
      'Delete a library portion and its code. Refused while any project script imports it: retire it instead, or change those scripts first.',
      { product, name: z.string(), module: z.string().optional() },
      async ({ product: id, name, module }) => {
        try {
          await (await library(id)).remove(name, ctx.store.root, module);
          return json({ deleted: name });
        } catch (e) {
          return fail(message(e));
        }
      },
    ),
  ];
}
