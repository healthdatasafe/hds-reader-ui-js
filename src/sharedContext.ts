import { createContext, type Context } from 'react';

/**
 * A React context made once per page, whatever number of times its module is loaded: kept on `globalThis` under
 * `Symbol.for('hds-reader-ui.<name>')`. A host whose dev server serves the library's source can load one module twice (Vite:
 * a URL with and without `?v=`), which would split a context in two (the workspace's picture then never sees the task's
 * focus); both copies now read the same one. The build is unaffected.
 */
export function sharedContext<T> (name: string, defaultValue: T): Context<T> {
  const key = Symbol.for(`hds-reader-ui.${name}`);
  const g = globalThis as unknown as Record<symbol, Context<T> | undefined>;
  g[key] ??= createContext<T>(defaultValue);
  return g[key];
}
