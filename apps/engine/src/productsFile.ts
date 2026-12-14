import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { formatIssues, ProductConfig, ProductsFile, RpcError, type ProductInfo } from '@studio/core';
import { appDisplayName, configureProducts, listProducts, PRODUCTS } from '@studio/recorder/node';

/**
 * The workspace's `products.json`: which products tutorials can be made for, how the recorder
 * launches each and which skill holds its page objects. Read at start and after every save.
 */
export class ProductsRegistry {
  private entries: ProductConfig[] = [];
  private removed = new Set<string>();

  constructor(private workspace: string) {}

  private get file() {
    return path.join(this.workspace, 'products.json');
  }

  /** Loads products.json into the recorder (a missing or invalid file leaves the built-ins). */
  async load(): Promise<void> {
    const text = await readFile(this.file, 'utf8').catch(() => null);
    const r = text === null ? null : ProductsFile.safeParse(JSON.parse(text));
    this.entries = r?.success ? r.data.products : [];
    this.removed = new Set(r?.success ? r.data.removed : []);
    configureProducts(this.entries);
  }

  /** The products to choose from; `all` adds the removed built-ins (projects that use one keep it). */
  list(opts: { all?: boolean } = {}): ProductInfo[] {
    const out = listProducts().map((p): ProductInfo => {
      const entry = this.entries.find((e) => e.id === p.id);
      return {
        id: p.id,
        name: p.name,
        launch: p.type === 'vscode-app' ? 'app' : 'vscode',
        app: p.type === 'vscode-app' ? p.appPath : null,
        extensions: p.type === 'vscode' ? p.extensions : [],
        skill: entry?.skill ?? p.skill ?? p.id,
        builtIn: p.id in PRODUCTS,
        removed: this.removed.has(p.id),
        available: p.type === 'vscode-app' ? existsSync(p.appPath) : true,
      };
    });
    return opts.all ? out : out.filter((p) => !p.removed);
  }

  /**
   * Replaces the entries (keeping fields the editor doesn't know, like projectStructure). An app
   * product is named as the app names itself; the typed name is only a fallback. `removed` lists
   * the built-ins to leave out of the lists (a product saved in `input` is never removed); left
   * out, the removed list stays as it is.
   */
  async save(input: ProductConfig[], removed?: string[]): Promise<ProductInfo[]> {
    const products = input.map((p) => {
      const own = p.app ? appDisplayName(p.app) : null;
      return own ? { ...p, name: own } : p;
    });
    const ids = new Set<string>();
    for (const p of products) {
      const r = ProductConfig.safeParse(p);
      if (!r.success)
        throw new RpcError(
          p.app && !p.name
            ? `${p.id || 'a product'}: can't read the app's name from ${p.app}; type a name`
            : `${p.id || 'a product'}: ${formatIssues(r.error)}`,
          'bad_request',
        );
      if (ids.has(p.id)) throw new RpcError(`two products have the id "${p.id}"`, 'bad_request');
      ids.add(p.id);
      if (!(p.id in PRODUCTS) && !p.app && !p.extensions?.length)
        throw new RpcError(`${p.name}: give an app path or at least one extension`, 'bad_request');
    }
    const text = await readFile(this.file, 'utf8').catch(() => null);
    const current = text === null ? null : ProductsFile.safeParse(JSON.parse(text));
    const rest = current?.success ? current.data : { products: [], removed: [] as string[] };
    const merged = products.map((p) => {
      const old = rest.products.find((e) => e.id === p.id) ?? {};
      const next: Record<string, unknown> = { ...old, ...p };
      // A cleared field is removed, so the built-in launch applies again.
      if (!p.app) delete next.app;
      if (!p.extensions?.length) delete next.extensions;
      return next;
    });
    const gone = (removed ?? rest.removed).filter((id) => id in PRODUCTS && !ids.has(id));
    await writeFile(
      this.file,
      JSON.stringify({ ...rest, products: merged, removed: [...new Set(gone)] }, null, 2) + '\n',
    );
    await this.load();
    return this.list();
  }
}
