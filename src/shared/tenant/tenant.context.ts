import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantStore {
  companyId: string;
}

export class TenantContext {
  private static readonly storage = new AsyncLocalStorage<TenantStore>();

  static run<T>(store: Readonly<TenantStore>, callback: () => T): T {
    return this.storage.run(store, callback);
  }

  static get store(): TenantStore | undefined {
    return this.storage.getStore();
  }
}
