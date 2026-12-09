import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import { z } from 'zod';

/**
 * The reusable script library of each product: portions of recording scripts (one exported
 * function or constant each) that tutorials import instead of writing again. They live next to
 * the product's page objects, in `.claude/skills/<skill>/scripts/<module>.ts`, with a catalogue
 * (`library.json`) the agent keeps: what each portion does, its kind, and whether it is a draft,
 * published or retired. A portion is verified by any passing full run (dry or recorded) of a
 * script that imports it, at the code it had then; only verified code can be published, and a
 * change makes it need a passing run again. Changes are committed with the product skill.
 */

export const PortionKind = z.enum(['setup', 'step', 'check', 'helper']);
export type PortionKind = z.infer<typeof PortionKind>;

const Verified = z.object({
  hash: z.string(),
  /** The project whose run passed, and how it ran. */
  slug: z.string(),
  mode: z.string(),
  at: z.string(),
});

export const PortionEntry = z.object({
  name: z.string(),
  module: z.string(),
  kind: PortionKind,
  summary: z.string(),
  status: z.enum(['draft', 'published', 'retired']).default('draft'),
  /** The code that was published (hash), and when. */
  published: z.object({ hash: z.string(), at: z.string() }).nullable().default(null),
  verified: Verified.nullable().default(null),
  /** Why it was retired. */
  note: z.string().optional(),
  updated: z.string(),
});
export type PortionEntry = z.infer<typeof PortionEntry>;

const Catalogue = z.object({ version: z.literal(1).default(1), portions: z.array(PortionEntry).default([]) });
type Catalogue = z.infer<typeof Catalogue>;

const NAME = /^[A-Za-z_$][\w$]*$/;
const MODULE = /^[a-z][a-z0-9-]*$/;

/** One exported declaration of a module, as the parser sees it. */
interface Declared {
  name: string;
  /** Its full text, with its doc comment. */
  text: string;
  start: number;
  end: number;
  /** The first line, as a signature. */
  signature: string;
  doc: string;
}

/** A portion as the agent and the app see it: the catalogue entry with its live state. */
export interface PortionView extends PortionEntry {
  signature: string;
  /** In the module file but not catalogued yet, or catalogued but missing from its module. */
  missing: boolean;
  /** The code's hash now. */
  hash: string;
  /** "published" | "published, changed since" | "verified, ready to publish" | "not verified" | "retired". */
  state: string;
  /** Projects whose script imports it. */
  usedBy: string[];
  /** How a script imports it. */
  importLine: string;
}

const now = () => new Date().toISOString();
const sha = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 12);

/** The library of one product skill. */
export class ScriptLibrary {
  constructor(
    private workspace: string,
    readonly skill: string,
  ) {
    if (!MODULE.test(skill.replace(/_/g, '-'))) throw new Error(`not a product skill: ${skill}`);
  }

  get dir(): string {
    return path.join(this.workspace, '.claude', 'skills', this.skill, 'scripts');
  }

  private file(module: string) {
    return path.join(this.dir, `${module}.ts`);
  }

  private async catalogue(): Promise<Catalogue> {
    const raw = await readFile(path.join(this.dir, 'library.json'), 'utf8').catch(() => null);
    return raw === null ? { version: 1, portions: [] } : Catalogue.parse(JSON.parse(raw));
  }

  private async saveCatalogue(c: Catalogue) {
    await mkdir(this.dir, { recursive: true });
    c.portions.sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
    await atomic(path.join(this.dir, 'library.json'), JSON.stringify(c, null, 2) + '\n');
  }

  private async modules(): Promise<string[]> {
    const files = await readdir(this.dir).catch(() => [] as string[]);
    return files.filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3));
  }

  private async source(module: string): Promise<string | null> {
    return readFile(this.file(module), 'utf8').catch(() => null);
  }

  /** Every portion: catalogued ones, and exported code not catalogued yet. */
  async list(projectsDir?: string): Promise<PortionView[]> {
    const cat = await this.catalogue();
    const usage = projectsDir ? await this.usage(projectsDir) : new Map<string, string[]>();
    const out: PortionView[] = [];
    const seen = new Set<string>();
    const parsed = new Map<string, { decls: Map<string, Declared>; context: string }>();
    for (const m of new Set([...(await this.modules()), ...cat.portions.map((p) => p.module)])) {
      const src = await this.source(m);
      parsed.set(m, src === null ? { decls: new Map(), context: '' } : parseModule(src));
    }
    const view = (e: PortionEntry): PortionView => {
      const mod = parsed.get(e.module)!;
      const d = mod.decls.get(e.name);
      const hash = d ? portionHash(d.text, mod.context) : '';
      return {
        ...e,
        signature: d?.signature ?? '',
        missing: !d,
        hash,
        state: stateOf(e, hash),
        usedBy: usage.get(`${e.module}#${e.name}`) ?? [],
        importLine: `import { ${e.name} } from '../../.claude/skills/${this.skill}/scripts/${e.module}';`,
      };
    };
    for (const e of cat.portions) {
      seen.add(`${e.module}#${e.name}`);
      out.push(view(e));
    }
    for (const [m, { decls }] of parsed)
      for (const d of decls.values())
        if (!seen.has(`${m}#${d.name}`))
          out.push(
            view({
              name: d.name,
              module: m,
              kind: 'helper',
              summary: d.doc || '(not catalogued: save it with a summary)',
              status: 'draft',
              published: null,
              verified: null,
              updated: '',
            }),
          );
    return out;
  }

  /**
   * Adds or replaces one portion: `code` is a single exported declaration named `name`. The
   * module gets any `imports` it lacks. A change to published code keeps it published (the
   * projects importing it get the new code) but it needs a passing run before it is published
   * again; a new portion is a draft.
   */
  async save(input: {
    module: string;
    name: string;
    code: string;
    kind: PortionKind;
    summary: string;
    imports?: string[];
  }): Promise<PortionView> {
    const { module, name } = input;
    if (!MODULE.test(module))
      throw new Error(`module must be kebab-case (e.g. "agent-chat"), not "${module}"`);
    if (!NAME.test(name)) throw new Error(`"${name}" is not an identifier`);
    const code = input.code.trim();
    const own = parseModule(code);
    if (own.decls.size !== 1 || !own.decls.has(name))
      throw new Error(
        `code must be exactly one exported declaration named ${name} (found: ${[...own.decls.keys()].join(', ') || 'none'})`,
      );
    for (const line of input.imports ?? [])
      if (!/^import\s[\s\S]+\sfrom\s+['"][^'"]+['"];?$/.test(line.trim()))
        throw new Error(`not an import line: ${line}`);
    let src =
      (await this.source(module)) ?? `// Reusable script portions for ${this.skill}: see library.json.\n`;
    const existing = parseModule(src).decls.get(name);
    src = existing
      ? src.slice(0, existing.start) + code + src.slice(existing.end)
      : `${src.trimEnd()}\n\n${code}\n`;
    src = withImports(src, input.imports ?? []);
    const problems = syntaxErrors(src);
    if (problems.length) throw new Error(`the module would not parse: ${problems.join('; ')}`);
    await mkdir(this.dir, { recursive: true });
    await atomic(this.file(module), src);
    const cat = await this.catalogue();
    const entry = cat.portions.find((p) => p.module === module && p.name === name);
    const fields = { kind: input.kind, summary: input.summary.trim(), updated: now() };
    if (entry) Object.assign(entry, fields);
    else cat.portions.push(PortionEntry.parse({ name, module, ...fields }));
    await this.saveCatalogue(cat);
    return (await this.list()).find((p) => p.module === module && p.name === name)!;
  }

  private async entry(name: string, module?: string) {
    const cat = await this.catalogue();
    const hits = cat.portions.filter((p) => p.name === name && (!module || p.module === module));
    if (!hits.length) throw new Error(`no catalogued portion "${name}"${module ? ` in ${module}` : ''}`);
    if (hits.length > 1) throw new Error(`"${name}" is in several modules: give the module`);
    return { cat, entry: hits[0]! };
  }

  /** Publishes a portion whose current code a passing run verified. */
  async publish(name: string, module?: string): Promise<PortionView> {
    const { cat, entry } = await this.entry(name, module);
    const live = (await this.list()).find((p) => p.module === entry.module && p.name === name)!;
    if (live.missing) throw new Error(`${name} is no longer in scripts/${entry.module}.ts`);
    if (entry.verified?.hash !== live.hash)
      throw new Error(
        `${name} has no passing run at its current code: import it in a project script and let a dry run or recording pass first`,
      );
    entry.status = 'published';
    entry.published = { hash: live.hash, at: now() };
    delete entry.note;
    entry.updated = now();
    await this.saveCatalogue(cat);
    return { ...live, ...entry, state: 'published' };
  }

  /** Retires a portion: kept so the projects importing it still run, but not to be used again. */
  async retire(name: string, note: string, module?: string): Promise<void> {
    const { cat, entry } = await this.entry(name, module);
    entry.status = 'retired';
    entry.note = note;
    entry.updated = now();
    await this.saveCatalogue(cat);
  }

  /** Deletes a portion and its code. Refused while a project imports it (retire it instead). */
  async remove(name: string, projectsDir: string, module?: string): Promise<void> {
    const { cat, entry } = await this.entry(name, module);
    const users = (await this.usage(projectsDir)).get(`${entry.module}#${name}`) ?? [];
    if (users.length)
      throw new Error(
        `${name} is imported by ${users.join(', ')}: retire it instead, or change those scripts first`,
      );
    const src = await this.source(entry.module);
    const d = src === null ? undefined : parseModule(src).decls.get(name);
    if (src !== null && d)
      await atomic(
        this.file(entry.module),
        (src.slice(0, d.start).trimEnd() + '\n' + src.slice(d.end).replace(/^\n+/, '\n')).replace(
          /\n{3,}/g,
          '\n\n',
        ),
      );
    cat.portions = cat.portions.filter((p) => p !== entry);
    await this.saveCatalogue(cat);
  }

  /** Which projects' scripts import which portions ("module#name" → slugs). */
  async usage(projectsDir: string): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    const slugs = await readdir(projectsDir).catch(() => [] as string[]);
    for (const slug of slugs.sort()) {
      const src = await readFile(path.join(projectsDir, slug, 'script.spec.ts'), 'utf8').catch(() => null);
      if (src === null) continue;
      for (const { module, names } of libraryImports(src, this.skill))
        for (const n of names) out.set(`${module}#${n}`, [...(out.get(`${module}#${n}`) ?? []), slug]);
    }
    return out;
  }

  /**
   * A full run of `script` passed: the portions it imports are verified at their code now, and
   * so are the library portions those call (same module, or imported from a sibling module),
   * which ran with them. Returns the names it verified.
   */
  async verify(script: string, run: { slug: string; mode: string }): Promise<string[]> {
    const used = libraryImports(script, this.skill);
    if (!used.length) return [];
    const cat = await this.catalogue();
    const live = await this.list();
    const parsed = new Map<string, ReturnType<typeof parseModule> & { siblings: Map<string, string> }>();
    const mod = async (m: string) => {
      if (!parsed.has(m)) {
        const src = (await this.source(m)) ?? '';
        parsed.set(m, { ...parseModule(src), siblings: siblingImports(src) });
      }
      return parsed.get(m)!;
    };
    // The imported portions and, transitively, the library code they call.
    const queue = used.flatMap(({ module, names }) => names.map((name) => ({ module, name })));
    const seen = new Set<string>();
    const done: string[] = [];
    while (queue.length) {
      const { module, name } = queue.shift()!;
      const key = `${module}#${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const p = live.find((x) => x.module === module && x.name === name);
      if (!p || p.missing) continue;
      let entry = cat.portions.find((x) => x.module === module && x.name === name);
      if (!entry) {
        entry = PortionEntry.parse({ name, module, kind: 'helper', summary: p.summary, updated: now() });
        cat.portions.push(entry);
      }
      entry.verified = { hash: p.hash, slug: run.slug, mode: run.mode, at: now() };
      done.push(name);
      const m = await mod(module);
      const text = m.decls.get(name)?.text.replace(/\/\*[\s\S]*?\*\//g, '') ?? '';
      const ids = new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? []);
      for (const id of ids) {
        if (id === name) continue;
        if (m.decls.has(id)) queue.push({ module, name: id });
        const from = m.siblings.get(id);
        if (from) queue.push({ module: from, name: id });
      }
    }
    if (done.length) await this.saveCatalogue(cat);
    return done;
  }
}

function stateOf(e: PortionEntry, hash: string): string {
  if (e.status === 'retired') return 'retired';
  const verified = !!hash && e.verified?.hash === hash;
  if (e.status === 'published')
    return e.published?.hash === hash
      ? 'published'
      : verified
        ? 'published, changed since and verified: publish again'
        : 'published, changed since: needs a passing run, then publish again';
  return verified ? 'verified, ready to publish' : 'draft, not verified yet';
}

/**
 * A portion's hash: its own code, with the module's imports and private (non-exported)
 * declarations, which it may rely on.
 */
function portionHash(text: string, context: string): string {
  return sha(`${text.trim()}\n--\n${context}`);
}

/** The exported declarations of a module, and the rest it shares (imports, private code). */
export function parseModule(src: string): { decls: Map<string, Declared>; context: string } {
  const sf = ts.createSourceFile('m.ts', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const decls = new Map<string, Declared>();
  const context: string[] = [];
  for (const st of sf.statements) {
    const exported =
      ts.canHaveModifiers(st) && ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    const start = st.getStart(sf);
    // Keep a leading doc comment with its declaration.
    const full = st.getFullStart();
    const lead = src.slice(full, start);
    const docAt = lead.lastIndexOf('/**');
    const from = docAt >= 0 ? full + docAt : start;
    const text = src.slice(from, st.end);
    const names: string[] = [];
    if (exported) {
      if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) {
        if (st.name) names.push(st.name.text);
      } else if (ts.isVariableStatement(st)) {
        for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) names.push(d.name.text);
      }
    }
    if (names.length === 1) {
      const doc =
        docAt >= 0
          ? lead
              .slice(docAt)
              .replace(/^\/\*\*|\*\/\s*$/g, '')
              .replace(/^\s*\* ?/gm, '')
              .trim()
          : '';
      decls.set(names[0]!, {
        name: names[0]!,
        text,
        start: from,
        end: st.end,
        signature: src
          .slice(start, st.end)
          .split('\n')[0]!
          .replace(/\s*\{\s*$/, '')
          .slice(0, 200),
        doc: doc.split('\n')[0] ?? '',
      });
    } else context.push(text.trim());
  }
  return { decls, context: context.join('\n') };
}

/** The library imports of a script: per module, the names it imports. */
export function libraryImports(src: string, skill: string): { module: string; names: string[] }[] {
  const sf = ts.createSourceFile('s.ts', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const re = new RegExp(
    `(?:^|/)\\.claude/skills/${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/scripts/([a-z][a-z0-9-]*)(?:\\.ts)?$`,
  );
  const out: { module: string; names: string[] }[] = [];
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const m = re.exec(st.moduleSpecifier.text);
    const bindings = st.importClause?.namedBindings;
    if (!m || !bindings || !ts.isNamedImports(bindings)) continue;
    out.push({ module: m[1]!, names: bindings.elements.map((e) => (e.propertyName ?? e.name).text) });
  }
  return out;
}

/** Names a library module imports from its sibling modules ("./runtime"): name → module. */
function siblingImports(src: string): Map<string, string> {
  const sf = ts.createSourceFile('m.ts', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out = new Map<string, string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const m = /^\.\/([a-z][a-z0-9-]*)(?:\.ts)?$/.exec(st.moduleSpecifier.text);
    const b = st.importClause?.namedBindings;
    if (!m || !b || !ts.isNamedImports(b)) continue;
    for (const e of b.elements) out.set(e.name.text, m[1]!);
  }
  return out;
}

/** The module with each import line it lacks added after its last import. */
function withImports(src: string, lines: string[]): string {
  const missing = lines.map((l) => l.trim().replace(/;?$/, ';')).filter((l) => !src.includes(l));
  if (!missing.length) return src;
  const sf = ts.createSourceFile('m.ts', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const last = [...sf.statements].filter(ts.isImportDeclaration).at(-1);
  if (!last) {
    const header = /^(\/\/[^\n]*\n)*/.exec(src)![0];
    return `${header}${missing.join('\n')}\n${src.slice(header.length)}`;
  }
  return `${src.slice(0, last.end)}\n${missing.join('\n')}${src.slice(last.end)}`;
}

function syntaxErrors(src: string): string[] {
  const r = ts.transpileModule(src, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  });
  return (r.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '));
}

async function atomic(file: string, text: string) {
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, text);
  await rename(tmp, file);
}

/** The skill folder of a product (products.json), or the product id itself. */
export async function productSkill(workspace: string, product: string): Promise<string> {
  const raw = await readFile(path.join(workspace, 'products.json'), 'utf8').catch(() => null);
  if (raw) {
    const list = (JSON.parse(raw) as { products?: { id: string; skill?: string }[] }).products ?? [];
    const hit = list.find((p) => p.id === product);
    if (hit?.skill) return hit.skill;
  }
  return product;
}
