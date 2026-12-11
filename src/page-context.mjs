import { AsyncLocalStorage } from 'node:async_hooks';

// The Next bundle and the unbundled HTTP entry point share this request context.
const key = Symbol.for('the-builder.page-context');
const pages = globalThis[key] ??= new AsyncLocalStorage();

export const withPage = (page, render) => pages.run(page, render);
export const currentPage = () => pages.getStore();
