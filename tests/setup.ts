(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// No test reaches the network by accident; a test that needs an answer stubs fetch itself.
globalThis.fetch = (async () => { throw new Error('no network in tests'); }) as typeof fetch;
if (typeof window !== 'undefined') window.scrollTo = () => {};
